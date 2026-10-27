import { Hono } from 'hono'
import type { Connection, ErrorResponse } from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { revokeFacebook } from './facebook.ts'
import { revokeTiktok } from './tiktok.ts'
import { decryptJson } from './tokens.ts'
import { NotConnectedError } from './google.ts'
import { youtubePlaylists } from './youtube-upload.ts'

export const connections = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

connections.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT platform, account_name, connected_at FROM connections ORDER BY platform',
  ).all<{ platform: string; account_name: string | null; connected_at: string }>()
  return c.json<{ connections: Connection[] }>({
    connections: results.map((row) => ({ platform: row.platform, accountName: row.account_name, connectedAt: row.connected_at })),
  })
})

/** The connected channel's playlists: the options of a YouTube tab's "Add to playlist". */
connections.get('/youtube/playlists', async (c) => {
  try {
    return c.json<{ options: Array<{ id: string; label: string }> }>({ options: await youtubePlaylists(c.env) })
  } catch (error) {
    return c.json<ErrorResponse>({ error: error instanceof Error ? error.message : String(error) }, error instanceof NotConnectedError ? 412 : 502)
  }
})

/** Forgets the account here and revokes the token at the platform too. */
connections.delete('/:platform', async (c) => {
  const platform = c.req.param('platform')
  const row = await c.env.DB.prepare('SELECT token_data FROM connections WHERE platform = ?').bind(platform).first<{ token_data: string }>()
  if (!row) return c.json<ErrorResponse>({ error: 'Not connected' }, 404)

  if (platform === 'youtube') {
    const tokens = await decryptJson<{ refreshToken: string }>(c.env, row.token_data).catch(() => null)
    if (tokens) {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: tokens.refreshToken }),
      }).catch(() => undefined)
    }
  }
  if (platform === 'tiktok') await revokeTiktok(c.env, row.token_data)
  if (platform === 'facebook') await revokeFacebook(c.env, row.token_data)
  await c.env.DB.prepare('DELETE FROM connections WHERE platform = ?').bind(platform).run()
  console.log(JSON.stringify({ message: 'Platform disconnected', platform, by: c.get('email') }))
  return c.body(null, 204)
})
