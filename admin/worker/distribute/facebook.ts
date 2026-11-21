import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AccessVariables } from '../access.ts'
import { NotConnectedError } from './google.ts'
import { settingsFromRows } from '@wesang/shared'
import { decryptJson, encryptJson } from './tokens.ts'

// Facebook Page: Facebook Login for Business (a configuration of the Meta app
// "We Sang Publisher", Development mode) → a long-lived user token → the Page's
// token (from a long-lived user token it does not expire). Reels go out through
// the Page's video_reels: start → bytes to rupload.facebook.com → finish as a
// DRAFT (published in Meta Business Suite), SCHEDULED or PUBLISHED.
// Delivery: temporary-url, as for Instagram: the file goes into R2 (from the
// browser or from Drive), Facebook fetches it from the public Worker's /media
// (file_url), the file is deleted once Facebook has it. The Page token stays here.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const VERSION = 'v26.0'
const GRAPH = `https://graph.facebook.com/${VERSION}`
const RUPLOAD = `https://rupload.facebook.com/video-upload/${VERSION}`

interface FacebookTokens {
  /** Long-lived user token (60 days): revoking on disconnect. */
  userToken: string
  pageId: string
  /** Page token derived from the long-lived user token (no expiry). */
  pageToken: string
}

function client(env: Env) {
  const vars = env as { FACEBOOK_APP_ID?: string; FACEBOOK_APP_SECRET?: string; FACEBOOK_CONFIG_ID?: string }
  if (!vars.FACEBOOK_APP_ID || !vars.FACEBOOK_APP_SECRET || !vars.FACEBOOK_CONFIG_ID) return null
  return { id: vars.FACEBOOK_APP_ID, secret: vars.FACEBOOK_APP_SECRET, configId: vars.FACEBOOK_CONFIG_ID }
}

const redirectUri = (requestUrl: string) => `${new URL(requestUrl).origin}/api/oauth/facebook/callback`

interface GraphError {
  error?: { message?: string; error_user_msg?: string; code?: number }
}

async function graph<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = (await res.json().catch(() => ({}))) as T & GraphError
  if (!res.ok || data.error) {
    // 190: the token expired or was revoked.
    if (data.error?.code === 190) throw new NotConnectedError('The Facebook connection expired or was revoked. Connect Facebook again in Settings.')
    throw Object.assign(new Error(`Facebook: ${data.error?.error_user_msg ?? data.error?.message ?? `HTTP ${res.status}`}`), { code: data.error?.code })
  }
  return data
}

const query = (params: Record<string, string>) => new URLSearchParams(params).toString()

async function facebookTokens(env: Env): Promise<FacebookTokens> {
  const row = await env.DB.prepare(`SELECT token_data FROM connections WHERE platform = 'facebook'`).first<{ token_data: string }>()
  if (!row) throw new NotConnectedError('Connect Facebook in Settings first.')
  return decryptJson<FacebookTokens>(env, row.token_data)
}

/** Revokes the app's permissions (best effort, on disconnect): every token of it stops working. */
export async function revokeFacebook(env: Env, tokenData: string) {
  const tokens = await decryptJson<FacebookTokens>(env, tokenData).catch(() => null)
  if (!tokens) return
  await fetch(`${GRAPH}/me/permissions`, { method: 'DELETE', headers: { authorization: `Bearer ${tokens.userToken}` } }).catch(() => undefined)
}

/** Opens a Reel upload on the Page. Returns its video id. */
export async function startFacebookUpload(env: Env): Promise<string> {
  const { pageId, pageToken } = await facebookTokens(env)
  const { video_id: videoId } = await graph<{ video_id: string }>(`${GRAPH}/${pageId}/video_reels`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ upload_phase: 'start', access_token: pageToken }),
  })
  return videoId
}

/**
 * Tells Facebook to fetch the video from a public URL (the temporary R2 file).
 * Sending the bytes ourselves hung: rupload never answered a streamed body, whole
 * or in chunks (Oct 2026).
 */
export async function facebookFetchFile(env: Env, videoId: string, fileUrl: string) {
  const { pageToken } = await facebookTokens(env)
  const res = await fetch(`${RUPLOAD}/${videoId}`, { method: 'POST', headers: { authorization: `OAuth ${pageToken}`, file_url: fileUrl } })
  const text = await res.text()
  if (!res.ok) throw new Error(`Facebook could not take the file (HTTP ${res.status}): ${text.slice(0, 200)}`)
}

/** The upload phase is over (Facebook has every byte), or failed. */
export const uploadPhase = (video: FacebookVideo) => video.status?.uploading_phase?.status

export interface ReelFinish {
  description: string
  state: 'draft' | 'scheduled' | 'published'
  /** ISO time, with state 'scheduled'. */
  publishAt: string | null
  aiGenerated: boolean
}

const VIDEO_STATE = { draft: 'DRAFT', scheduled: 'SCHEDULED', published: 'PUBLISHED' } as const

/** Ends the upload: Facebook processes the video, then keeps it as a draft, schedules or publishes it. */
export async function finishFacebookUpload(env: Env, videoId: string, input: ReelFinish) {
  const { pageId, pageToken } = await facebookTokens(env)
  const params: Record<string, string> = {
    upload_phase: 'finish',
    video_id: videoId,
    video_state: VIDEO_STATE[input.state],
    description: input.description,
    is_ai_generated: String(input.aiGenerated),
    access_token: pageToken,
  }
  if (input.state === 'scheduled' && input.publishAt) params.scheduled_publish_time = String(Math.floor(Date.parse(input.publishAt) / 1000))
  await graph(`${GRAPH}/${pageId}/video_reels`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
}

interface PhaseStatus {
  status?: string
  error?: { message?: string } | string
}

export interface FacebookVideo {
  id: string
  description?: string
  permalink_url?: string
  from?: { id: string; name?: string }
  status?: {
    video_status?: string
    uploading_phase?: PhaseStatus
    processing_phase?: PhaseStatus
    publishing_phase?: PhaseStatus & { publish_status?: string; publish_time?: number }
  }
}

/** A Page video as Facebook has it now; null when it is gone. */
export async function facebookVideo(env: Env, videoId: string): Promise<FacebookVideo | null> {
  const { pageToken } = await facebookTokens(env)
  return graph<FacebookVideo>(`${GRAPH}/${videoId}?${query({ fields: 'id,description,permalink_url,from,status', access_token: pageToken })}`).catch((error: unknown) => {
    if (error instanceof NotConnectedError) throw error
    // 100: no such object (deleted), or not visible to this Page.
    if ((error as { code?: number }).code === 100) return null
    throw error
  })
}

/** The public link of a Page video (Facebook may answer a path). */
export const facebookUrl = (video: FacebookVideo) =>
  video.permalink_url ? new URL(video.permalink_url, 'https://www.facebook.com').toString() : `https://www.facebook.com/reel/${video.id}`

/** Graph errors meaning a permission the connection lacks (3, 10, 200–299). */
const isPermissionError = (error: unknown) => {
  const code = (error as { code?: number }).code
  return code === 3 || code === 10 || (code !== undefined && code >= 200 && code < 300)
}

const withCommentPermission = <T>(call: Promise<T>) =>
  call.catch((error: unknown) => {
    if (isPermissionError(error))
      throw new NotConnectedError('Facebook has not allowed the app to comment yet: add pages_manage_engagement and pages_read_user_content to the Login configuration, then connect Facebook again in Settings.')
    throw error
  })

/** Posts a comment under a Page video as the Page. Returns its id. */
export async function postFacebookComment(env: Env, videoId: string, message: string) {
  const { pageToken } = await facebookTokens(env)
  const { id } = await withCommentPermission(
    graph<{ id: string }>(`${GRAPH}/${videoId}/comments`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ message, access_token: pageToken }) }),
  )
  return id
}

/** The Page's own top-level comment under a video, the newest; null = none. */
export async function facebookOwnComment(env: Env, videoId: string) {
  const { pageToken, pageId } = await facebookTokens(env)
  const data = await withCommentPermission(
    graph<{ data?: Array<{ id: string; message?: string; created_time?: string; from?: { id?: string } }> }>(
      `${GRAPH}/${videoId}/comments?${query({ fields: 'id,message,created_time,from', filter: 'toplevel', order: 'reverse_chronological', limit: '50', access_token: pageToken })}`,
    ),
  )
  const own = (data.data ?? []).find((comment) => comment.from?.id === pageId)
  return own ? { id: own.id, text: own.message ?? '', at: own.created_time ?? new Date().toISOString() } : null
}

const DONE = new Set(['complete', 'completed'])
const phaseError = (phase?: PhaseStatus) => (phase?.status === 'error' ? (typeof phase.error === 'string' ? phase.error : (phase.error?.message ?? 'error')) : null)

/**
 * Where an upload stands: 'processing', 'failed' (with the reason), or where it
 * landed — 'draft', 'scheduled', 'published'.
 */
export function reelState(video: FacebookVideo): { state: 'processing' | 'failed' | 'draft' | 'scheduled' | 'published'; reason?: string } {
  const status = video.status ?? {}
  const failed = phaseError(status.uploading_phase) ?? phaseError(status.processing_phase) ?? phaseError(status.publishing_phase)
  if (failed || ['error', 'expired', 'upload_failed'].includes(status.video_status ?? '')) return { state: 'failed', reason: failed ?? status.video_status }
  const published = status.publishing_phase?.publish_status
  if (!DONE.has(status.processing_phase?.status ?? '') && status.video_status !== 'ready') return { state: 'processing' }
  if (published === 'draft' || published === 'scheduled' || published === 'published') return { state: published }
  return { state: 'processing' }
}

export const facebook = new Hono<AdminEnv>()

facebook.get('/start', (c) => {
  const app = client(c.env)
  if (!app) return c.text('Add FACEBOOK_APP_SECRET (secret) and FACEBOOK_APP_ID / FACEBOOK_CONFIG_ID (vars) to the admin Worker first.', 412)
  const state = crypto.randomUUID()
  setCookie(c, 'oauth_state', state, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/api/oauth', maxAge: 600 })
  const url = new URL(`https://www.facebook.com/${VERSION}/dialog/oauth`)
  // The permissions come from the configuration (Facebook Login for Business).
  url.search = query({ client_id: app.id, config_id: app.configId, redirect_uri: redirectUri(c.req.url), response_type: 'code', state })
  return c.redirect(url.toString())
})

interface PageRow {
  id: string
  name?: string
  username?: string
  access_token?: string
}

facebook.get('/callback', async (c) => {
  const back = (result: string) => c.redirect(`/settings?connect=${encodeURIComponent(result)}`)
  const app = client(c.env)
  const state = getCookie(c, 'oauth_state')
  deleteCookie(c, 'oauth_state', { path: '/api/oauth' })
  if (!app) return back('error:facebook:missing-client')
  if (c.req.query('error')) return back(`error:facebook:${c.req.query('error_reason') ?? c.req.query('error')}`)
  if (!state || state !== c.req.query('state')) return back('error:facebook:state')

  try {
    const short = await graph<{ access_token: string }>(
      `${GRAPH}/oauth/access_token?${query({ client_id: app.id, client_secret: app.secret, redirect_uri: redirectUri(c.req.url), code: c.req.query('code') ?? '' })}`,
    )
    const long = await graph<{ access_token: string }>(
      `${GRAPH}/oauth/access_token?${query({ grant_type: 'fb_exchange_token', client_id: app.id, client_secret: app.secret, fb_exchange_token: short.access_token })}`,
    )
    const userToken = long.access_token
    const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
    const expected = settingsFromRows(results).facebookPage

    // The Pages chosen in the login dialog; the project's Page (Settings → Platforms → Facebook ⚙) is the only one we accept.
    const fields = 'id,name,username,access_token'
    const listed = await graph<{ data?: PageRow[] }>(`${GRAPH}/me/accounts?${query({ fields, limit: '100', access_token: userToken })}`)
    let pages = listed.data ?? []
    // With Facebook Login for Business me/accounts can come back empty: the Pages ticked in the dialog are in the token's granular scopes.
    if (pages.length === 0) {
      const debug = await graph<{ data?: { granular_scopes?: Array<{ scope: string; target_ids?: string[] }> } }>(
        `${GRAPH}/debug_token?${query({ input_token: userToken, access_token: `${app.id}|${app.secret}` })}`,
      )
      const ids = new Set((debug.data?.granular_scopes ?? []).filter((grant) => grant.scope.startsWith('pages_')).flatMap((grant) => grant.target_ids ?? []))
      const found = await Promise.all([...ids].map((pageId) => graph<PageRow>(`${GRAPH}/${pageId}?${query({ fields, access_token: userToken })}`).catch(() => null)))
      pages = found.filter((candidate): candidate is PageRow => candidate !== null)
    }
    let page = expected ? pages.find((candidate) => candidate.id === expected || candidate.username?.toLowerCase() === expected) : pages.length === 1 ? pages[0] : undefined
    // Not among them, but the user may manage it: ask for it directly.
    if (!page && expected) page = await graph<PageRow>(`${GRAPH}/${expected}?${query({ fields, access_token: userToken })}`).catch(() => undefined)
    if (!page?.access_token) {
      console.warn(JSON.stringify({ message: 'Facebook connect refused: no Page', expected, pages: pages.map((candidate) => candidate.username ?? candidate.id), by: c.get('email') }))
      return back(expected ? `error:facebook:no-page:${expected}` : pages.length > 1 ? 'error:facebook:choose-page' : 'error:facebook:no-pages')
    }

    const tokens: FacebookTokens = { userToken, pageId: page.id, pageToken: page.access_token }
    await c.env.DB.prepare(
      `INSERT INTO connections (platform, account_name, account_id, token_data) VALUES ('facebook', ?, ?, ?)
       ON CONFLICT (platform) DO UPDATE SET account_name = excluded.account_name, account_id = excluded.account_id, token_data = excluded.token_data,
         connected_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
      .bind(page.name ?? page.username ?? page.id, page.id, await encryptJson(c.env, tokens))
      .run()
    console.log(JSON.stringify({ message: 'Facebook connected', page: page.username ?? page.id, by: c.get('email') }))
    return back('facebook')
  } catch (error) {
    console.error(JSON.stringify({ message: 'Facebook connect failed', error: String(error) }))
    return back('error:facebook:token')
  }
})
