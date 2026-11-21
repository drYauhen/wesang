import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AccessVariables } from '../access.ts'
import { NotConnectedError } from './google.ts'
import { settingsFromRows } from '@wesang/shared'
import { decryptJson, encryptJson } from './tokens.ts'

// Instagram: Instagram API with Instagram Login (professional account, no Facebook
// Page). Delivery: temporary-url. The browser puts the video into R2 under
// `distribute/<release id>/` in parts; Instagram fetches it from the public Worker's
// /media URL; the object is deleted once Instagram is done with it.
// Reels have no drafts: publishing makes the video public right away.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

/** Unversioned: the app's own Graph API version. */
const GRAPH = 'https://graph.instagram.com'
// manage_insights: the Reels' statistics; manage_comments: a post's first comment (posting it, finding our own).
const SCOPES = ['instagram_business_basic', 'instagram_business_content_publish', 'instagram_business_manage_insights', 'instagram_business_manage_comments']

/** Long-lived tokens last 60 days; refresh once less than this is left (allowed after 24 h). */
const REFRESH_BEFORE_MS = 30 * 86_400_000

interface InstagramTokens {
  /** Long-lived token. */
  accessToken: string
  /** Epoch ms. */
  expiresAt: number
  /** Professional account id used in the publishing calls. */
  userId: string
}

function client(env: Env) {
  const vars = env as { INSTAGRAM_APP_ID?: string; INSTAGRAM_APP_SECRET?: string }
  if (!vars.INSTAGRAM_APP_ID || !vars.INSTAGRAM_APP_SECRET) return null
  return { id: vars.INSTAGRAM_APP_ID, secret: vars.INSTAGRAM_APP_SECRET }
}

const redirectUri = (requestUrl: string) => `${new URL(requestUrl).origin}/api/oauth/instagram/callback`

interface GraphError {
  error?: { message?: string; error_user_msg?: string; code?: number } | string
  error_message?: string
  error_description?: string
}

async function graph<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = (await res.json().catch(() => ({}))) as T & GraphError
  if (!res.ok || data.error) {
    const error = typeof data.error === 'object' ? (data.error.error_user_msg ?? data.error.message) : data.error
    const code = typeof data.error === 'object' ? data.error.code : undefined
    throw Object.assign(new Error(`Instagram: ${error ?? data.error_message ?? data.error_description ?? `HTTP ${res.status}`}`), { code })
  }
  return data
}

const form = (params: Record<string, string>) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(params),
})

/** The connected account's tokens, refreshed when needed. */
async function instagramTokens(env: Env): Promise<InstagramTokens> {
  const row = await env.DB.prepare(`SELECT token_data FROM connections WHERE platform = 'instagram'`).first<{ token_data: string }>()
  if (!row) throw new NotConnectedError('Connect Instagram in Settings first.')
  const tokens = await decryptJson<InstagramTokens>(env, row.token_data)
  if (tokens.expiresAt < Date.now()) throw new NotConnectedError('The Instagram connection expired (unused for 60 days). Connect it again in Settings.')
  if (tokens.expiresAt - Date.now() > REFRESH_BEFORE_MS) return tokens

  const fresh = await graph<{ access_token: string; expires_in: number }>(
    `${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: tokens.accessToken })}`,
  ).catch(() => null)
  if (!fresh) return tokens // Too new to refresh (< 24 h) or a hiccup: the old one still works.
  const next = { ...tokens, accessToken: fresh.access_token, expiresAt: Date.now() + fresh.expires_in * 1000 }
  await env.DB.prepare(`UPDATE connections SET token_data = ? WHERE platform = 'instagram'`).bind(await encryptJson(env, next)).run()
  return next
}

/** R2 prefix of a release's temporary files. */
export const tempPrefix = (releaseId: string) => `distribute/${releaseId}/`

/** Deletes a release's temporary files, and leftovers older than a day from any release. */
export async function cleanTemp(env: Env, releaseId?: string) {
  const dayAgo = Date.now() - 86_400_000
  const listed = await env.MEDIA.list({ prefix: 'distribute/', limit: 1000 })
  const keys = listed.objects
    .filter((object) => (releaseId && object.key.startsWith(tempPrefix(releaseId))) || object.uploaded.getTime() < dayAgo)
    .map((object) => object.key)
  if (keys.length > 0) await env.MEDIA.delete(keys)
}

export interface ReelsInput {
  videoUrl: string
  caption: string
  shareToFeed: boolean
  aiGenerated: boolean
  /** Empty: Instagram's "Original audio". */
  audioName: string
  /** The cover frame; null: the first frame. */
  coverAtSeconds: number | null
  /** A picture as the cover (the post's video cover, a public URL); wins over the frame. */
  coverUrl: string | null
  collaborators: string[]
  trial: 'off' | 'manual' | 'performance'
}

const GRADUATION = { manual: 'MANUAL', performance: 'SS_PERFORMANCE' } as const

/** Creates the Reels container from a public video URL. Returns the container id. */
export async function createReelsContainer(env: Env, input: ReelsInput) {
  const { accessToken, userId } = await instagramTokens(env)
  const params: Record<string, string> = {
    media_type: 'REELS',
    video_url: input.videoUrl,
    caption: input.caption,
    share_to_feed: String(input.shareToFeed),
    is_ai_generated: String(input.aiGenerated),
    access_token: accessToken,
  }
  if (input.audioName) params.audio_name = input.audioName
  if (input.coverUrl) params.cover_url = input.coverUrl
  else if (input.coverAtSeconds !== null) params.thumb_offset = String(Math.round(input.coverAtSeconds * 1000))
  if (input.collaborators.length > 0) params.collaborators = JSON.stringify(input.collaborators)
  if (input.trial !== 'off') params.trial_params = JSON.stringify({ graduation_strategy: GRADUATION[input.trial] })
  const { id } = await graph<{ id: string }>(`${GRAPH}/${userId}/media`, form(params))
  return id
}

/** Turns comments on a published media item on or off (not possible at creation). */
export async function setInstagramComments(env: Env, mediaId: string, enabled: boolean) {
  const { accessToken } = await instagramTokens(env)
  await graph(`${GRAPH}/${mediaId}`, form({ comment_enabled: String(enabled), access_token: accessToken }))
}

/** Graph errors meaning a permission the connection lacks (3, 10, 200–299). */
const isPermissionError = (error: unknown) => {
  const code = (error as { code?: number }).code
  return code === 3 || code === 10 || (code !== undefined && code >= 200 && code < 300)
}

const withCommentPermission = <T>(call: Promise<T>) =>
  call.catch((error: unknown) => {
    if (isPermissionError(error)) throw new NotConnectedError('Instagram has not allowed the app to comment yet: connect Instagram again in Settings.')
    throw error
  })

/** Posts a comment under a media item as the account. Returns its id. */
export async function postInstagramComment(env: Env, mediaId: string, message: string) {
  const { accessToken } = await instagramTokens(env)
  const { id } = await withCommentPermission(graph<{ id: string }>(`${GRAPH}/${mediaId}/comments`, form({ message, access_token: accessToken })))
  return id
}

/** The account's own top-level comment under a media item, the newest; null = none. */
export async function instagramOwnComment(env: Env, mediaId: string, username: string | null) {
  const { accessToken, userId } = await instagramTokens(env)
  const data = await withCommentPermission(
    graph<{ data?: Array<{ id: string; text?: string; timestamp?: string; username?: string; from?: { id?: string; username?: string } }> }>(
      `${GRAPH}/${mediaId}/comments?${new URLSearchParams({ fields: 'id,text,timestamp,username,from', limit: '50', access_token: accessToken })}`,
    ),
  )
  const name = username?.replace(/^@/, '').toLowerCase()
  const own = (data.data ?? [])
    .filter((comment) => comment.from?.id === userId || (name && (comment.from?.username ?? comment.username)?.toLowerCase() === name))
    .sort((a, b) => (b.timestamp ?? '').localeCompare(a.timestamp ?? ''))[0]
  return own ? { id: own.id, text: own.text ?? '', at: own.timestamp ?? new Date().toISOString() } : null
}

export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED'

export async function containerStatus(env: Env, containerId: string) {
  const { accessToken } = await instagramTokens(env)
  return graph<{ status_code: ContainerStatus; status?: string }>(
    `${GRAPH}/${containerId}?${new URLSearchParams({ fields: 'status_code,status', access_token: accessToken })}`,
  )
}

/** Publishes a finished container. Returns the media id and its public link. */
export async function publishContainer(env: Env, containerId: string) {
  const { accessToken, userId } = await instagramTokens(env)
  const { id } = await graph<{ id: string }>(`${GRAPH}/${userId}/media_publish`, form({ creation_id: containerId, access_token: accessToken }))
  const media = await graph<{ permalink?: string }>(
    `${GRAPH}/${id}?${new URLSearchParams({ fields: 'permalink', access_token: accessToken })}`,
  ).catch(() => null)
  return { mediaId: id, permalink: media?.permalink ?? null }
}

/** A published media item as Instagram has it now; null when it is gone. */
export async function instagramMedia(env: Env, mediaId: string) {
  const { accessToken } = await instagramTokens(env)
  return graph<{ id: string; caption?: string; permalink?: string; username?: string; timestamp?: string; is_ai_generated?: boolean; is_comment_enabled?: boolean }>(
    `${GRAPH}/${mediaId}?${new URLSearchParams({ fields: 'id,caption,permalink,username,timestamp,is_ai_generated,is_comment_enabled', access_token: accessToken })}`,
  ).catch((error: unknown) => {
    if (error instanceof NotConnectedError) throw error
    return null
  })
}

export interface InstagramMediaItem {
  id: string
  caption?: string
  media_type?: string
  media_product_type?: string
  permalink?: string
  thumbnail_url?: string
  timestamp?: string
}

/** The connected account's own videos (Reels), newest first, up to `limit`. */
export async function instagramOwnVideos(env: Env, limit = 200): Promise<{ username: string | null; media: InstagramMediaItem[] }> {
  const { accessToken } = await instagramTokens(env)
  const media: InstagramMediaItem[] = []
  let next: string | undefined = `${GRAPH}/me/media?${new URLSearchParams({
    fields: 'id,caption,media_type,media_product_type,permalink,thumbnail_url,timestamp',
    limit: '50',
    access_token: accessToken,
  })}`
  while (next && media.length < limit) {
    const page: { data?: InstagramMediaItem[]; paging?: { next?: string } } = await graph(next)
    media.push(...(page.data ?? []).filter((item) => item.media_type === 'VIDEO'))
    next = page.paging?.next
  }
  const me = await graph<{ username?: string }>(`${GRAPH}/me?${new URLSearchParams({ fields: 'username', access_token: accessToken })}`).catch(() => null)
  return { username: me?.username ?? null, media: media.slice(0, limit) }
}

/** A Reel's lifetime totals (insights; up to 48 h late, some metrics estimated). */
export async function instagramMediaStats(env: Env, mediaId: string) {
  const { accessToken } = await instagramTokens(env)
  const data = await graph<{ data?: Array<{ name: string; values?: Array<{ value: number }>; total_value?: { value: number } }> }>(
    `${GRAPH}/${mediaId}/insights?${new URLSearchParams({ metric: 'views,reach,likes,comments,shares,saved', access_token: accessToken })}`,
  )
  const value = (name: string) => {
    const metric = data.data?.find((entry) => entry.name === name)
    return metric?.total_value?.value ?? metric?.values?.[0]?.value ?? null
  }
  return { views: value('views'), reach: value('reach'), likes: value('likes'), comments: value('comments'), shares: value('shares'), saves: value('saved') }
}

export const instagram = new Hono<AdminEnv>()

instagram.get('/start', (c) => {
  const app = client(c.env)
  if (!app) return c.text('Add the INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET secrets to the admin Worker first.', 412)
  const state = crypto.randomUUID()
  setCookie(c, 'oauth_state', state, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/api/oauth', maxAge: 600 })
  const url = new URL('https://www.instagram.com/oauth/authorize')
  url.search = new URLSearchParams({
    client_id: app.id,
    redirect_uri: redirectUri(c.req.url),
    response_type: 'code',
    scope: SCOPES.join(','),
    state,
  }).toString()
  return c.redirect(url.toString())
})

instagram.get('/callback', async (c) => {
  const back = (result: string) => c.redirect(`/settings?connect=${encodeURIComponent(result)}`)
  const app = client(c.env)
  const state = getCookie(c, 'oauth_state')
  deleteCookie(c, 'oauth_state', { path: '/api/oauth' })
  if (!app) return back('error:instagram:missing-client')
  if (c.req.query('error')) return back(`error:instagram:${c.req.query('error_reason') ?? c.req.query('error')}`)
  if (!state || state !== c.req.query('state')) return back('error:instagram:state')

  try {
    // Short-lived token (1 h)…
    const short = await graph<{ access_token?: string; data?: Array<{ access_token: string }> }>(
      'https://api.instagram.com/oauth/access_token',
      form({
        client_id: app.id,
        client_secret: app.secret,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri(c.req.url),
        code: c.req.query('code') ?? '',
      }),
    )
    const shortToken = short.access_token ?? short.data?.[0]?.access_token
    if (!shortToken) throw new Error('No access token in the answer.')
    // …exchanged for a long-lived one (60 days).
    const long = await graph<{ access_token: string; expires_in: number }>(
      `${GRAPH}/access_token?${new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: app.secret, access_token: shortToken })}`,
    )
    const me = await graph<{ user_id: string; username?: string }>(
      `${GRAPH}/me?${new URLSearchParams({ fields: 'user_id,username', access_token: long.access_token })}`,
    )
    // The project's account (Settings → Platforms → Instagram ⚙) is the only one we accept.
    const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
    const expected = settingsFromRows(results).instagramAccount
    if (expected && `@${(me.username ?? '').toLowerCase()}` !== expected) {
      console.warn(JSON.stringify({ message: 'Instagram connect refused: other account', got: me.username, expected, by: c.get('email') }))
      return back(`error:wrong-account:${me.username ? `@${me.username}` : 'an account without a name'}`)
    }

    const tokens: InstagramTokens = { accessToken: long.access_token, expiresAt: Date.now() + long.expires_in * 1000, userId: String(me.user_id) }
    await c.env.DB.prepare(
      `INSERT INTO connections (platform, account_name, account_id, token_data) VALUES ('instagram', ?, ?, ?)
       ON CONFLICT (platform) DO UPDATE SET account_name = excluded.account_name, account_id = excluded.account_id, token_data = excluded.token_data,
         connected_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
      .bind(me.username ? `@${me.username}` : null, tokens.userId, await encryptJson(c.env, tokens))
      .run()
    console.log(JSON.stringify({ message: 'Instagram connected', account: me.username, by: c.get('email') }))
    return back('instagram')
  } catch (error) {
    console.error(JSON.stringify({ message: 'Instagram connect failed', error: String(error) }))
    return back('error:instagram:token')
  }
})
