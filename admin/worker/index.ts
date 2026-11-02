import { Hono } from 'hono'
import type { ErrorResponse } from '@wesang/shared'
import { requireAdmin, type AccessVariables } from './access.ts'
import { covers, previews, smallCovers } from './covers.ts'
import { connections } from './distribute/connections.ts'
import { facebook } from './distribute/facebook.ts'
import { google } from './distribute/google.ts'
import { instagram } from './distribute/instagram.ts'
import { driveRelay } from './distribute/drive-relay.ts'
import { releases } from './distribute/releases.ts'
import { tiktok } from './distribute/tiktok.ts'
import { accessToken } from './drive/google-drive.ts'
import { drive } from './drive/routes.ts'
import { driveSongs } from './drive/songs.ts'
import { frames, hover } from './hover.ts'
import { items } from './items.ts'
import { settings } from './settings.ts'
import { collectStats } from './stats/collect.ts'
import { stats } from './stats/routes.ts'
import { serveMedia } from './media.ts'
import { platforms } from './platforms.ts'
import { release } from './release.ts'
import { postReach, posts } from './posts.ts'
import { sources } from './sources.ts'

const app = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

app.use('/api/*', requireAdmin)
app.use('/media/*', requireAdmin)
app.get('/media/*', serveMedia)

app.get('/api/me', (c) => c.json({ email: c.get('email') }))
// TEMP probe, not to be committed.
app.get('/api/_probe/links-json', async (c) => {
  const id = '1g_fn_naEyTGZC66I-ekhHQm3y8LDZHFs'
  const token = await accessToken(c.env, 'https://www.googleapis.com/auth/drive')
  const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true&fields=name,size,modifiedTime,owners(emailAddress),capabilities(canEdit,canModifyContent)`, { headers: { authorization: `Bearer ${token}` } })
  const metaBody = (await meta.json()) as { name?: string }
  const out: Record<string, unknown> = { meta: { status: meta.status, body: metaBody } }
  if (metaBody.name !== 'links.json') return c.json({ ...out, write: 'refused: not links.json' })
  if (c.req.query('write') === '1') {
    const body = `${JSON.stringify({ note: 'Write check from the We Sang admin Worker; the app will replace this.', at: new Date().toISOString() }, null, 2)}\n`
    const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true&fields=size,modifiedTime,lastModifyingUser(emailAddress)`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body,
    })
    out.write = { status: res.status, body: await res.json().catch(() => null) }
  }
  return c.json(out)
})
app.route('/api/items', items)
app.route('/api/items', covers)
app.route('/api/items', hover)
app.route('/api/items', posts)
app.route('/api/post-reach', postReach)
app.route('/api/items', release)
app.route('/api/frames', frames)
app.route('/api/small-covers', smallCovers)
app.route('/api/link-preview', previews)
app.route('/api/platforms', platforms)
app.route('/api/settings', settings)
app.route('/api/sources', sources)
app.route('/api/drive', drive)
app.route('/api/stats', stats)
app.route('/api', driveSongs)
app.route('/api/connections', connections)
app.route('/api/oauth/google', google)
app.route('/api/oauth/tiktok', tiktok)
app.route('/api/oauth/instagram', instagram)
app.route('/api/oauth/facebook', facebook)
app.route('/api/releases', releases)
app.route('/api/releases', driveRelay)

app.notFound((c) => c.json<ErrorResponse>({ error: 'Not found' }, 404))

app.onError((error, c) => {
  console.error(JSON.stringify({ message: 'Unhandled error', path: c.req.path, error: String(error) }))
  return c.json<ErrorResponse>({ error: 'Internal error' }, 500)
})

export default {
  fetch: app.fetch,
  /** Statistics twice a day (wrangler.jsonc triggers.crons). */
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(collectStats(env, 'cron'))
  },
} satisfies ExportedHandler<Env>
