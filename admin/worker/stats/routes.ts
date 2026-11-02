import { Hono } from 'hono'
import { LINK_PLATFORMS, type PostStats, type SongStatsResponse } from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { collectStats, type StatsSummary } from './collect.ts'

export const stats = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

/** The last run and how much is stored (Settings → Statistics). */
stats.get('/status', async (c) => {
  const db = c.env.DB
  const [runs, counts] = await db.batch<{ started_at: string; finished_at: string | null; trigger: string; summary: string } | { snapshots: number; days: number; first: string | null }>([
    db.prepare('SELECT started_at, finished_at, trigger, summary FROM stats_runs ORDER BY started_at DESC LIMIT 1'),
    db.prepare('SELECT (SELECT count(*) FROM post_snapshots) AS snapshots, (SELECT count(*) FROM youtube_daily) AS days, (SELECT min(taken_at) FROM post_snapshots) AS first'),
  ])
  const run = (runs.results as Array<{ started_at: string; finished_at: string | null; trigger: string; summary: string }>)[0]
  const stored = (counts.results as Array<{ snapshots: number; days: number; first: string | null }>)[0]
  return c.json({
    lastRun: run ? { startedAt: run.started_at, finishedAt: run.finished_at, trigger: run.trigger, summary: JSON.parse(run.summary) as StatsSummary } : null,
    stored,
  })
})

/** "Collect now": the same run as the Cron's. */
stats.post('/collect', async (c) => c.json({ summary: await collectStats(c.env, 'manual') }))

/** A song's published posts with everything collected for them (the song's Statistics). */
stats.get('/items/:id', async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const [posts, snapshots, days] = await db.batch([
    // Link platforms have no numbers.
    db
      .prepare(`SELECT id, platform, label, published_at, remote_url FROM posts WHERE item_id = ? AND status = 'published' AND platform NOT IN (${LINK_PLATFORMS.map(() => '?').join(', ')}) ORDER BY created_at`)
      .bind(id, ...LINK_PLATFORMS.map((spec) => spec.id)),
    db
      .prepare(
        `SELECT s.post_id, s.taken_at, s.views, s.likes, s.comments, s.shares, s.saves, s.reach
         FROM post_snapshots s JOIN posts p ON p.id = s.post_id WHERE p.item_id = ? ORDER BY s.taken_at`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT d.post_id, d.day, d.views, d.likes, d.comments, d.shares
         FROM youtube_daily d JOIN posts p ON p.id = d.post_id WHERE p.item_id = ? ORDER BY d.day`,
      )
      .bind(id),
  ])
  type Row = Record<string, string | number | null>
  const byPost = new Map<string, PostStats>(
    (posts.results as Row[]).map((row) => [
      row.id as string,
      { id: row.id as string, platform: row.platform as string, label: row.label as string, publishedAt: row.published_at as string | null, remoteUrl: row.remote_url as string | null, snapshots: [], days: [] },
    ]),
  )
  const counts = (row: Row) => ({ views: row.views as number | null, likes: row.likes as number | null, comments: row.comments as number | null, shares: row.shares as number | null })
  for (const row of snapshots.results as Row[])
    byPost.get(row.post_id as string)?.snapshots.push({ takenAt: row.taken_at as string, ...counts(row), saves: row.saves as number | null, reach: row.reach as number | null })
  for (const row of days.results as Row[]) byPost.get(row.post_id as string)?.days.push({ day: row.day as string, ...counts(row) })
  return c.json({ posts: [...byPost.values()] } satisfies SongStatsResponse)
})
