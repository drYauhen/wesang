import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AccessVariables } from '../access.ts'
import { normalizeYoutubeChannel, settingsFromRows } from '@wesang/shared'
import { decryptJson, encryptJson } from './tokens.ts'

// Google OAuth 2.0 (web server flow) for the YouTube channel. The refresh token
// is stored encrypted in `connections`; the browser only ever gets short-lived
// access tokens.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  // To show which channel is connected.
  'https://www.googleapis.com/auth/youtube.readonly',
  // To edit published videos (videos.update): title, description, tags, visibility.
  'https://www.googleapis.com/auth/youtube.force-ssl',
  // Statistics per day (YouTube Analytics API).
  'https://www.googleapis.com/auth/yt-analytics.readonly',
]

interface GoogleTokens {
  refreshToken: string
  accessToken: string
  /** Epoch ms. */
  expiresAt: number
}

function client(env: Env) {
  const vars = env as { GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string }
  if (!vars.GOOGLE_CLIENT_ID || !vars.GOOGLE_CLIENT_SECRET) return null
  return { id: vars.GOOGLE_CLIENT_ID, secret: vars.GOOGLE_CLIENT_SECRET }
}

/** No hardcoded host: the callback lives on whatever origin the admin runs on. */
const redirectUri = (requestUrl: string) => `${new URL(requestUrl).origin}/api/oauth/google/callback`

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string; error?: string }
  if (!res.ok || !data.access_token) throw new Error(data.error_description ?? data.error ?? `Google token endpoint: HTTP ${res.status}`)
  return data
}

export class NotConnectedError extends Error {}

/** A valid access token for the connected YouTube channel, refreshed when needed. */
export async function youtubeAccessToken(env: Env): Promise<{ accessToken: string; expiresAt: number }> {
  const row = await env.DB.prepare(`SELECT token_data FROM connections WHERE platform = 'youtube'`).first<{ token_data: string }>()
  if (!row) throw new NotConnectedError('Connect YouTube in Settings first.')
  const tokens = await decryptJson<GoogleTokens>(env, row.token_data)
  if (tokens.expiresAt - Date.now() > 5 * 60_000) return tokens

  const app = client(env)
  if (!app) throw new NotConnectedError('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET secrets are missing.')
  const fresh = await tokenRequest({
    client_id: app.id,
    client_secret: app.secret,
    refresh_token: tokens.refreshToken,
    grant_type: 'refresh_token',
  })
  const next: GoogleTokens = { ...tokens, accessToken: fresh.access_token!, expiresAt: Date.now() + (fresh.expires_in ?? 3600) * 1000 }
  await env.DB.prepare(`UPDATE connections SET token_data = ? WHERE platform = 'youtube'`).bind(await encryptJson(env, next)).run()
  return next
}

export const google = new Hono<AdminEnv>()

google.get('/start', (c) => {
  const app = client(c.env)
  if (!app) return c.text('Add the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets to the admin Worker first (see README).', 412)
  const state = crypto.randomUUID()
  setCookie(c, 'oauth_state', state, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/api/oauth', maxAge: 600 })
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: app.id,
    redirect_uri: redirectUri(c.req.url),
    response_type: 'code',
    scope: SCOPES.join(' '),
    // A refresh token, every time (consent), so reconnecting always works; always the account / channel chooser
    // (select_account): one Google login can own several YouTube channels.
    access_type: 'offline',
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
    state,
  }).toString()
  return c.redirect(url.toString())
})

google.get('/callback', async (c) => {
  const back = (result: string) => c.redirect(`/settings?connect=${encodeURIComponent(result)}`)
  const app = client(c.env)
  const state = getCookie(c, 'oauth_state')
  deleteCookie(c, 'oauth_state', { path: '/api/oauth' })
  if (!app) return back('error:missing-client')
  if (c.req.query('error')) return back(`error:${c.req.query('error')}`)
  if (!state || state !== c.req.query('state')) return back('error:state')

  try {
    const tokens = await tokenRequest({
      client_id: app.id,
      client_secret: app.secret,
      code: c.req.query('code') ?? '',
      redirect_uri: redirectUri(c.req.url),
      grant_type: 'authorization_code',
    })
    if (!tokens.refresh_token) return back('error:no-refresh-token')

    const me = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    const channel = ((await me.json().catch(() => null)) as { items?: Array<{ id: string; snippet: { title: string; customUrl?: string } }> } | null)
      ?.items?.[0]
    const revoke = () =>
      fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: tokens.refresh_token! }),
      }).catch(() => undefined)
    if (!channel) {
      await revoke()
      return back('error:no-channel')
    }

    // The project's channel (Settings → Platforms → YouTube ⚙) is the only one we accept.
    const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
    const expected = settingsFromRows(results).youtubeChannel
    const handle = channel.snippet.customUrl ? normalizeYoutubeChannel(channel.snippet.customUrl) : null
    const matches = !expected || expected === channel.id || (handle !== null && handle.toLowerCase() === expected.toLowerCase())
    if (!matches) {
      await revoke()
      console.warn(JSON.stringify({ message: 'YouTube connect refused: other channel', got: channel.snippet.title, handle, expected, by: c.get('email') }))
      return back(`error:wrong-channel:${channel.snippet.title}${handle ? ` (${handle})` : ''}`)
    }

    const stored: GoogleTokens = {
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token!,
      expiresAt: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    }
    await c.env.DB.prepare(
      `INSERT INTO connections (platform, account_name, account_id, token_data) VALUES ('youtube', ?, ?, ?)
       ON CONFLICT (platform) DO UPDATE SET account_name = excluded.account_name, account_id = excluded.account_id, token_data = excluded.token_data,
         connected_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
      .bind(handle ? `${channel.snippet.title} (${handle})` : channel.snippet.title, channel.id, await encryptJson(c.env, stored))
      .run()
    console.log(JSON.stringify({ message: 'YouTube connected', channel: channel.snippet.title, handle, id: channel.id, by: c.get('email') }))
    return back('youtube')
  } catch (error) {
    console.error(JSON.stringify({ message: 'YouTube connect failed', error: String(error) }))
    return back('error:token')
  }
})
