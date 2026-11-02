import { Hono } from 'hono'
import type { CadenceFacts } from '@wesang/shared'
import type { AccessVariables } from './access.ts'

// The publishing reminder's facts: per platform, across all songs, its last publication and the ones of the last two
// days (enough to cover the browser's "today" in any time zone). The browser applies the rules (`cadenceNotices`).
// A YouTube upload scheduled ahead counts from its own time: until then it is not today's, and it closes the gap.

export const cadence = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

cadence.get('/', async (c) => {
  const db = c.env.DB
  const [{ results: last }, { results: recent }] = (await db.batch([
    db.prepare(`SELECT platform, MAX(published_at) AS last_at FROM posts WHERE status = 'published' AND published_at IS NOT NULL GROUP BY platform`),
    // A link found by the daily search or taken from a package came in then, not went out then: not today's work.
    db.prepare(
      `SELECT platform, published_at FROM posts
       WHERE status = 'published' AND source NOT IN ('search', 'package') AND published_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days')`,
    ),
  ])) as [D1Result<{ platform: string; last_at: string }>, D1Result<{ platform: string; published_at: string }>]
  return c.json<CadenceFacts>({
    platforms: last.map((row) => ({
      platform: row.platform,
      lastAt: row.last_at,
      recent: recent.filter((post) => post.platform === row.platform).map((post) => post.published_at),
    })),
  })
})
