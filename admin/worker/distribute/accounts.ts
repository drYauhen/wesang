import { youtubeAccessToken } from './google.ts'
import { decryptJson } from './tokens.ts'

// The platform account behind a connection (YouTube channel id, Instagram user
// id, TikTok open_id, Facebook Page id). Stored on connect; older connections fill it in here.

export interface ConnectedAccount {
  id: string | null
  name: string | null
}

export async function connectedAccount(env: Env, platform: string): Promise<ConnectedAccount | null> {
  const row = await env.DB.prepare('SELECT account_id, account_name, token_data FROM connections WHERE platform = ?')
    .bind(platform)
    .first<{ account_id: string | null; account_name: string | null; token_data: string }>()
  if (!row) return null
  if (row.account_id) return { id: row.account_id, name: row.account_name }

  let id: string | null = null
  if (platform === 'youtube') {
    const { accessToken } = await youtubeAccessToken(env)
    const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', { headers: { authorization: `Bearer ${accessToken}` } })
    id = ((await res.json().catch(() => null)) as { items?: Array<{ id: string }> } | null)?.items?.[0]?.id ?? null
  } else {
    const tokens = await decryptJson<{ userId?: string; openId?: string; pageId?: string }>(env, row.token_data).catch(() => null)
    id = tokens?.userId || tokens?.openId || tokens?.pageId || null
  }
  if (id) await env.DB.prepare('UPDATE connections SET account_id = ? WHERE platform = ?').bind(id, platform).run()
  return { id, name: row.account_name }
}
