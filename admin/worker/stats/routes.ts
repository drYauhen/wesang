import { Hono } from 'hono'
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
