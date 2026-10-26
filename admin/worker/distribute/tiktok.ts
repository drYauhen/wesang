import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AccessVariables } from '../access.ts'
import { NotConnectedError } from './google.ts'
import { settingsFromRows } from '@wesang/shared'
import { decryptJson, encryptJson } from './tokens.ts'

// TikTok: Login Kit (OAuth v2) + Content Posting API "Upload" (inbox drafts).
// Delivery: server-stream. TikTok's upload URL is not known to allow CORS, so the
// browser sends the file in chunks to the admin Worker, which streams each chunk
// on to TikTok. The draft lands in the account's TikTok inbox; caption, sound and
// privacy are set in the TikTok app when posting (the inbox API takes no metadata).

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const API = 'https://open.tiktokapis.com/v2'
// video.list (Display API): the account's own videos, for "New song from TikTok".
const SCOPES = ['user.info.basic', 'video.upload', 'video.list']

/** TikTok: chunks of 5–64 MB, the last one may be bigger; files under 5 MB go whole. */
const CHUNK_BYTES = 10 * 1024 * 1024

interface TiktokTokens {
  refreshToken: string
  accessToken: string
  /** Epoch ms. */
  expiresAt: number
  openId: string
}

interface TokenResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  open_id?: string
  error?: string
  error_description?: string
}

function client(env: Env) {
  const vars = env as { TIKTOK_CLIENT_KEY?: string; TIKTOK_CLIENT_SECRET?: string }
  if (!vars.TIKTOK_CLIENT_KEY || !vars.TIKTOK_CLIENT_SECRET) return null
  return { key: vars.TIKTOK_CLIENT_KEY, secret: vars.TIKTOK_CLIENT_SECRET }
}

const redirectUri = (requestUrl: string) => `${new URL(requestUrl).origin}/api/oauth/tiktok/callback`

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(`${API}/oauth/token/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'cache-control': 'no-cache' },
    body: new URLSearchParams(params),
  })
  const data = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok || !data.access_token || !data.refresh_token) {
    throw new Error(data.error_description || data.error || `TikTok token endpoint: HTTP ${res.status}`)
  }
  return data
}

const toStored = (data: TokenResponse, openId?: string): TiktokTokens => ({
  refreshToken: data.refresh_token!,
  accessToken: data.access_token!,
  expiresAt: Date.now() + (data.expires_in ?? 86_400) * 1000,
  openId: data.open_id ?? openId ?? '',
})

/** A valid access token for the connected TikTok account, refreshed when needed. */
export async function tiktokAccessToken(env: Env): Promise<string> {
  const row = await env.DB.prepare(`SELECT token_data FROM connections WHERE platform = 'tiktok'`).first<{ token_data: string }>()
  if (!row) throw new NotConnectedError('Connect TikTok in Settings first.')
  const tokens = await decryptJson<TiktokTokens>(env, row.token_data)
  if (tokens.expiresAt - Date.now() > 5 * 60_000) return tokens.accessToken

  const app = client(env)
  if (!app) throw new NotConnectedError('TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET secrets are missing.')
  // TikTok may rotate the refresh token: always store the new pair.
  const next = toStored(
    await tokenRequest({ client_key: app.key, client_secret: app.secret, grant_type: 'refresh_token', refresh_token: tokens.refreshToken }),
    tokens.openId,
  )
  await env.DB.prepare(`UPDATE connections SET token_data = ? WHERE platform = 'tiktok'`).bind(await encryptJson(env, next)).run()
  return next.accessToken
}

/** Revokes the stored token at TikTok (best effort, on disconnect). */
export async function revokeTiktok(env: Env, tokenData: string) {
  const app = client(env)
  const tokens = await decryptJson<TiktokTokens>(env, tokenData).catch(() => null)
  if (!app || !tokens) return
  await fetch(`${API}/oauth/revoke/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: app.key, client_secret: app.secret, token: tokens.accessToken }),
  }).catch(() => undefined)
}

interface ApiResponse<T> {
  data?: T
  error?: { code: string; message: string; log_id?: string }
}

async function call<T>(env: Env, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await tiktokAccessToken(env)}`, 'content-type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body),
  })
  const result = (await res.json().catch(() => ({}))) as ApiResponse<T>
  if (!res.ok || (result.error && result.error.code !== 'ok') || !result.data) {
    throw new Error(`TikTok: ${result.error?.message || result.error?.code || `HTTP ${res.status}`}`)
  }
  return result.data
}

export interface TiktokUpload {
  publishId: string
  uploadUrl: string
  chunkSize: number
  chunkCount: number
}

/** Opens an inbox (draft) upload for a file of `size` bytes. */
export async function startTiktokUpload(env: Env, size: number): Promise<TiktokUpload> {
  // Under two chunks: one piece (TikTok allows up to 64 MB in one).
  const chunkSize = size < 2 * CHUNK_BYTES ? size : CHUNK_BYTES
  // The remainder rides with the last chunk.
  const chunkCount = Math.floor(size / chunkSize)
  const data = await call<{ publish_id: string; upload_url: string }>(env, '/post/publish/inbox/video/init/', {
    source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunkSize, total_chunk_count: chunkCount },
  })
  return { publishId: data.publish_id, uploadUrl: data.upload_url, chunkSize, chunkCount }
}

/** Only TikTok's own upload hosts may be targeted through the chunk relay. */
export function isTiktokUploadUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (url.hostname === 'tiktokapis.com' || url.hostname.endsWith('.tiktokapis.com'))
  } catch {
    return false
  }
}

/** Streams one chunk of the request body to TikTok's upload URL. */
export async function relayTiktokChunk(uploadUrl: string, request: Request): Promise<Response> {
  const length = Number(request.headers.get('content-length'))
  const range = request.headers.get('content-range')
  if (!request.body || !length || !range) return new Response('Expected a body, Content-Length and Content-Range.', { status: 422 })
  // A fixed length so TikTok gets Content-Length instead of a chunked body.
  const { readable, writable } = new FixedLengthStream(length)
  const piping = request.body.pipeTo(writable)
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'content-type': request.headers.get('content-type') || 'video/mp4', 'content-range': range, 'content-length': String(length) },
    body: readable,
  })
  await piping.catch(() => undefined)
  return new Response(res.ok ? null : await res.text(), { status: res.status })
}

export interface TiktokVideo {
  id: string
  title?: string
  video_description?: string
  /** Unix seconds. */
  create_time?: number
  cover_image_url?: string
  share_url?: string
  duration?: number
}

/** The connected account's public videos, newest first (20 per call). */
export async function tiktokOwnVideos(env: Env, limit = 100): Promise<TiktokVideo[]> {
  const videos: TiktokVideo[] = []
  let cursor: number | undefined
  for (;;) {
    let page: { videos?: TiktokVideo[]; cursor?: number; has_more?: boolean }
    try {
      page = await call(env, '/video/list/?fields=id,title,video_description,create_time,cover_image_url,share_url,duration', {
        max_count: 20,
        ...(cursor ? { cursor } : {}),
      })
    } catch (error) {
      // A connection made before video.list was requested.
      if (error instanceof Error && /scope/i.test(error.message)) {
        throw new NotConnectedError('Listing TikTok videos needs the video.list permission: reconnect TikTok in Settings.')
      }
      throw error
    }
    videos.push(...(page.videos ?? []))
    if (!page.has_more || !page.cursor || videos.length >= limit) break
    cursor = page.cursor
  }
  return videos.slice(0, limit)
}

/** Current totals of up to 20 of the account's videos (no history: TikTok gives totals only). */
export async function tiktokVideoStats(env: Env, videoIds: string[]) {
  const data = await call<{ videos?: Array<{ id: string; view_count?: number; like_count?: number; comment_count?: number; share_count?: number }> }>(
    env,
    '/video/query/?fields=id,view_count,like_count,comment_count,share_count',
    { filters: { video_ids: videoIds.slice(0, 20) } },
  )
  return data.videos ?? []
}

export type TiktokPublishStatus = 'PROCESSING_UPLOAD' | 'PROCESSING_DOWNLOAD' | 'SEND_TO_USER_INBOX' | 'PUBLISH_COMPLETE' | 'FAILED'

export async function tiktokPublishStatus(env: Env, publishId: string) {
  return call<{ status: TiktokPublishStatus; fail_reason?: string }>(env, '/post/publish/status/fetch/', { publish_id: publishId })
}

/**
 * An inbox draft's fate, with the public post ids once it is posted publicly and
 * moderated. The ids are int64 numbers in the JSON — beyond what a JS number
 * holds exactly — so they are read from the raw text.
 */
export async function tiktokDraftStatus(env: Env, publishId: string): Promise<{ status: TiktokPublishStatus; failReason: string | null; postIds: string[] }> {
  const res = await fetch(`${API}/post/publish/status/fetch/`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await tiktokAccessToken(env)}`, 'content-type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ publish_id: publishId }),
  })
  const text = await res.text()
  const result = (JSON.parse(text || '{}') as ApiResponse<{ status: TiktokPublishStatus; fail_reason?: string }>) ?? {}
  if (!res.ok || (result.error && result.error.code !== 'ok') || !result.data) {
    throw new Error(`TikTok: ${result.error?.message || result.error?.code || `HTTP ${res.status}`}`)
  }
  const ids = /"publicaly_available_post_id"\s*:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? ''
  return { status: result.data.status, failReason: result.data.fail_reason ?? null, postIds: ids.match(/\d+/g) ?? [] }
}

/** Own public videos by id: what TikTok shows now (caption, link). Missing = deleted, private, or not this account's. */
export async function tiktokVideos(env: Env, videoIds: string[]) {
  const data = await call<{ videos?: Array<{ id: string; title?: string; video_description?: string; share_url?: string }> }>(
    env,
    '/video/query/?fields=id,title,video_description,share_url',
    { filters: { video_ids: videoIds.slice(0, 20) } },
  )
  return data.videos ?? []
}

export const tiktok = new Hono<AdminEnv>()

tiktok.get('/start', (c) => {
  const app = client(c.env)
  if (!app) return c.text('Add the TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET secrets to the admin Worker first (see README).', 412)
  const state = crypto.randomUUID()
  setCookie(c, 'oauth_state', state, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/api/oauth', maxAge: 600 })
  const url = new URL('https://www.tiktok.com/v2/auth/authorize/')
  url.search = new URLSearchParams({
    client_key: app.key,
    scope: SCOPES.join(','),
    response_type: 'code',
    redirect_uri: redirectUri(c.req.url),
    state,
  }).toString()
  return c.redirect(url.toString())
})

tiktok.get('/callback', async (c) => {
  const back = (result: string) => c.redirect(`/settings?connect=${encodeURIComponent(result)}`)
  const app = client(c.env)
  const state = getCookie(c, 'oauth_state')
  deleteCookie(c, 'oauth_state', { path: '/api/oauth' })
  if (!app) return back('error:tiktok:missing-client')
  if (c.req.query('error')) return back(`error:tiktok:${c.req.query('error')}`)
  if (!state || state !== c.req.query('state')) return back('error:tiktok:state')

  try {
    const tokens = toStored(
      await tokenRequest({
        client_key: app.key,
        client_secret: app.secret,
        code: c.req.query('code') ?? '',
        grant_type: 'authorization_code',
        redirect_uri: redirectUri(c.req.url),
      }),
    )
    const me = await fetch(`${API}/user/info/?fields=open_id,display_name`, { headers: { authorization: `Bearer ${tokens.accessToken}` } })
    const name = ((await me.json().catch(() => null)) as { data?: { user?: { display_name?: string } } } | null)?.data?.user?.display_name
    // The project's account (Settings → Platforms → TikTok ⚙, by display name) is the only one we accept.
    const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
    const expected = settingsFromRows(results).tiktokAccount
    if (expected && (name ?? '').trim().toLowerCase() !== expected.toLowerCase()) {
      await revokeTiktok(c.env, await encryptJson(c.env, tokens))
      console.warn(JSON.stringify({ message: 'TikTok connect refused: other account', got: name, expected, by: c.get('email') }))
      return back(`error:wrong-account:${name ?? 'an account without a name'}`)
    }

    await c.env.DB.prepare(
      `INSERT INTO connections (platform, account_name, account_id, token_data) VALUES ('tiktok', ?, ?, ?)
       ON CONFLICT (platform) DO UPDATE SET account_name = excluded.account_name, account_id = excluded.account_id, token_data = excluded.token_data,
         connected_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
      .bind(name ?? null, tokens.openId || null, await encryptJson(c.env, tokens))
      .run()
    console.log(JSON.stringify({ message: 'TikTok connected', account: name, by: c.get('email') }))
    return back('tiktok')
  } catch (error) {
    console.error(JSON.stringify({ message: 'TikTok connect failed', error: String(error) }))
    return back('error:tiktok:token')
  }
})
