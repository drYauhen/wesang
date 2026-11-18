import { Hono } from 'hono'
import type { ErrorResponse } from '@wesang/shared'
import { requireAdmin, type AccessVariables } from './access.ts'
import { attention } from './attention.ts'
import { cadence } from './cadence.ts'
import { postComments } from './comments.ts'
import { covers, previews, smallCovers } from './covers.ts'
import { connections } from './distribute/connections.ts'
import { facebook } from './distribute/facebook.ts'
import { google } from './distribute/google.ts'
import { instagram } from './distribute/instagram.ts'
import { driveRelay } from './distribute/drive-relay.ts'
import { releases } from './distribute/releases.ts'
import { tiktok } from './distribute/tiktok.ts'
import { drive } from './drive/routes.ts'
import { driveSongs, readSubmissionDays } from './drive/songs.ts'
import { frames, hover } from './hover.ts'
import { items } from './items.ts'
import { queueComments, queueFindCodes, queueFindTracks, queuePlaylists, queueSongsRegistry, runJobs, type Job } from './jobs.ts'
import { mcp } from './mcp.ts'
import { settings } from './settings.ts'
import { collectStats } from './stats/collect.ts'
import { stats } from './stats/routes.ts'
import { tags } from './tags.ts'
import { serveMedia } from './media.ts'
import { platforms } from './platforms.ts'
import { playlists } from './playlists.ts'
import { checkReleases, release } from './release.ts'
import { checkUnfinishedPages, linkPages, postReach, posts, searchMissingLinks } from './posts.ts'
import { sources } from './sources.ts'

const app = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

app.use('/api/*', requireAdmin)
app.use('/media/*', requireAdmin)
app.get('/media/*', serveMedia)

app.get('/api/me', (c) => c.json({ email: c.get('email') }))
app.route('/api/items', items)
app.route('/api/items', covers)
app.route('/api/items', hover)
app.route('/api/items', posts)
app.route('/api/items', postComments)
app.route('/api/post-reach', postReach)
app.route('/api/link-pages', linkPages)
app.route('/api/cadence', cadence)
app.route('/api/attention', attention)
app.route('/api/items', release)
app.route('/api/frames', frames)
app.route('/api/small-covers', smallCovers)
app.route('/api/link-preview', previews)
app.route('/api/platforms', platforms)
app.route('/api/settings', settings)
app.route('/api/tags', tags)
app.route('/api/playlists', playlists)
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
// The agents' endpoint (an Access service token or the admin): docs/briefs/2026-11-02-agents-talk-to-the-app.md.
app.route('/mcp', mcp)

app.notFound((c) => c.json<ErrorResponse>({ error: 'Not found' }, 404))

app.onError((error, c) => {
  console.error(JSON.stringify({ message: 'Unhandled error', path: c.req.path, error: String(error) }))
  return c.json<ErrorResponse>({ error: 'Internal error' }, 500)
})

async function linksDaily(env: Env) {
  await checkUnfinishedPages(env)
  await readSubmissionDays(env).catch((error: unknown) => console.log(JSON.stringify({ message: 'Submission days not read', error: String(error) })))
  await checkReleases(env).catch((error: unknown) => console.log(JSON.stringify({ message: 'Releases not checked', error: String(error) })))
  await searchMissingLinks(env).catch((error: unknown) => console.log(JSON.stringify({ message: 'Missing links not searched', error: String(error) })))
  // In invocations of their own: the checks above may have spent most of this one's subrequests.
  await queueFindCodes(env, 'daily')
  await queueFindTracks(env, 'daily')
  await queuePlaylists(env, 'daily')
  await queueComments(env, 'daily')
  await queueSongsRegistry(env, 'daily')
}

/** Must match its entry in wrangler.jsonc. */
const LINK_PAGES_CRON = '40 6 * * *'

export default {
  fetch: app.fetch,
  /** Statistics twice a day; once a day the due HyperFollow pages, the releases in the stores, the songs' missing pages, then (queued) the codes of songs out without them and the library's songs.json (wrangler.jsonc triggers.crons). */
  scheduled(controller, env, ctx) {
    ctx.waitUntil(controller.cron === LINK_PAGES_CRON ? linksDaily(env) : collectStats(env, 'cron'))
  },
  queue: runJobs,
} satisfies ExportedHandler<Env, Job>
