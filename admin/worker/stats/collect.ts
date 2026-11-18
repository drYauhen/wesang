import { youtubeVideoId } from '@wesang/shared'
import { NotConnectedError } from '../distribute/google.ts'
import { instagramMedia, instagramMediaStats } from '../distribute/instagram.ts'
import { tiktokVideoStats } from '../distribute/tiktok.ts'
import { youtubeDailyStats, youtubeVideoTotals } from '../distribute/youtube-upload.ts'
import { queuePlaylists, queueSongsRegistry } from '../jobs.ts'
import { checkAndRecord, followYoutube, linkPosts, sayVisibility, sentPosts, youtubeVisibility } from '../posts.ts'

// Statistics collection (Cron twice a day, or "Collect now"): a snapshot of each
// published post's cumulative totals — never overwritten, so a platform's late
// recount lands in the next snapshot — plus YouTube's real per-day numbers for
// the last 7 days (they settle within ~72 h; older days are kept). It also notes each
// post's visibility as the platform says it (YouTube's status, TikTok's public list). Bounded per
// run for the Workers subrequest limit (50 on the free plan).

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
/** Calls to the platforms per run (the rest of the 50: token refreshes, D1). */
const BUDGET = 38
const YOUTUBE_SETTLING_DAYS = 7

interface PostRow {
  id: string
  platform: string
  remote_id: string | null
  remote_url: string | null
  published_at: string | null
  visibility: string | null
  options: string
  last_snapshot: string | null
  last_day: string | null
}

export interface PlatformResult {
  posts: number
  collected: number
  /** Posts with no video id or link to ask about (e.g. a TikTok draft not attached yet). */
  withoutId: number
  error: string | null
}

export type StatsSummary = Record<string, PlatformResult>

/** D1 refuses an empty batch. */
const batch = (db: D1Database, statements: D1PreparedStatement[]) => (statements.length > 0 ? db.batch(statements) : Promise.resolve([]))

const day = (date: Date) => date.toISOString().slice(0, 10)
const tiktokId = (post: PostRow) => /\/video\/(\d+)/.exec(post.remote_url ?? '')?.[1] ?? (post.remote_id && /^\d+$/.test(post.remote_id) ? post.remote_id : null)
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

export async function collectStats(env: Env, trigger: 'cron' | 'manual'): Promise<StatsSummary> {
  const db = env.DB
  const runId = crypto.randomUUID()
  await db.prepare('INSERT INTO stats_runs (id, trigger) VALUES (?, ?)').bind(runId, trigger).run()

  // Least recently collected first, so a cut run is continued by the next one.
  const { results: posts } = await db
    .prepare(
      `SELECT p.id, p.platform, p.remote_id, p.remote_url, p.published_at, p.visibility, p.options,
              (SELECT max(taken_at) FROM post_snapshots s WHERE s.post_id = p.id) AS last_snapshot,
              (SELECT max(day) FROM youtube_daily d WHERE d.post_id = p.id) AS last_day
       FROM posts p JOIN items i ON i.id = p.item_id
       WHERE p.status = 'published' AND p.platform IN ('youtube', 'tiktok', 'instagram')
       ORDER BY last_snapshot IS NOT NULL, last_snapshot`,
    )
    .all<PostRow>()

  let budget = BUDGET
  // Posts whose visibility the platform now says differently: songs.json is written again after the run.
  let visibilityMoved = 0
  const summary: StatsSummary = {}
  const result = (platform: string) => (summary[platform] ??= { posts: 0, collected: 0, withoutId: 0, error: null })
  const snapshot = (postId: string, values: { views?: number | null; likes?: number | null; comments?: number | null; shares?: number | null; saves?: number | null; reach?: number | null }) =>
    db
      .prepare('INSERT INTO post_snapshots (id, post_id, views, likes, comments, shares, saves, reach) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), postId, values.views ?? null, values.likes ?? null, values.comments ?? null, values.shares ?? null, values.saves ?? null, values.reach ?? null)

  // TikTok: 20 videos per call, totals only.
  const tiktok = posts.filter((post) => post.platform === 'tiktok')
  result('tiktok').posts = tiktok.length
  const byTiktokId = new Map(tiktok.flatMap((post) => (tiktokId(post) ? [[tiktokId(post)!, post] as const] : [])))
  result('tiktok').withoutId = tiktok.length - byTiktokId.size
  for (let i = 0; i < byTiktokId.size && budget > 0; i += 20) {
    const ids = [...byTiktokId.keys()].slice(i, i + 20)
    budget--
    try {
      const videos = await tiktokVideoStats(env, ids)
      await batch(db, 
        videos.flatMap((video) => {
          const post = byTiktokId.get(video.id)
          return post ? [snapshot(post.id, { views: video.view_count, likes: video.like_count, comments: video.comment_count, shares: video.share_count })] : []
        }).concat(
          // TikTok lists public videos only: one asked about and not given is not public (any more).
          ids.map((id) => {
            const post = byTiktokId.get(id)!
            const visibility = videos.some((video) => video.id === id) ? 'public' : 'restricted'
            if (visibility !== post.visibility) visibilityMoved++
            return sayVisibility(db, post.id, visibility)
          }),
        ),
      )
      result('tiktok').collected += videos.length
    } catch (error) {
      result('tiktok').error = message(error)
      break
    }
  }

  // YouTube: totals for 50 videos per call; per-day numbers per video.
  const youtube = posts.filter((post) => post.platform === 'youtube')
  result('youtube').posts = youtube.length
  const byYoutubeId = new Map(youtube.flatMap((post) => {
    const id = post.remote_id ?? (post.remote_url ? youtubeVideoId(post.remote_url) : null)
    return id ? [[id, post] as const] : []
  }))
  result('youtube').withoutId = youtube.length - byYoutubeId.size
  if (byYoutubeId.size > 0 && budget > 0) {
    budget--
    try {
      const totals = await youtubeVideoTotals(env, [...byYoutubeId.keys()])
      await batch(db, [
        ...totals.flatMap((video) => (byYoutubeId.get(video.id) ? [snapshot(byYoutubeId.get(video.id)!.id, video)] : [])),
        // The visibility from the same answer; a video YouTube no longer gives is gone.
        ...[...byYoutubeId].flatMap(([videoId, post]) => {
          const video = totals.find((candidate) => candidate.id === videoId)
          const visibility = video ? youtubeVisibility(video) : 'gone'
          if (visibility !== post.visibility) visibilityMoved++
          // Made public (or private) on YouTube by hand: the post's settings and publish time follow.
          const followed = video ? followYoutube(db, { id: post.id, options: JSON.parse(post.options) as Record<string, unknown>, publishedAt: post.published_at }, video).statements : []
          return [sayVisibility(db, post.id, visibility), ...followed]
        }),
      ])
      result('youtube').collected = totals.length
    } catch (error) {
      result('youtube').error = message(error)
    }
  }
  const today = new Date()
  for (const [videoId, post] of byYoutubeId) {
    if (budget <= 0 || result('youtube').error) break
    // The whole history once, then the last days that may still change.
    const from = post.last_day
      ? new Date(Math.min(Date.parse(post.last_day), today.getTime() - YOUTUBE_SETTLING_DAYS * 86_400_000))
      : new Date(post.published_at ? Date.parse(post.published_at) : today.getTime() - 365 * 86_400_000)
    budget--
    try {
      const rows = await youtubeDailyStats(env, videoId, day(from), day(today))
      await batch(db, 
        rows.map((row) =>
          db
            .prepare(
              `INSERT INTO youtube_daily (post_id, day, views, likes, comments, shares, minutes_watched) VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT (post_id, day) DO UPDATE SET views = excluded.views, likes = excluded.likes, comments = excluded.comments,
                 shares = excluded.shares, minutes_watched = excluded.minutes_watched, fetched_at = ${NOW}`,
            )
            .bind(post.id, row.day, row.views, row.likes, row.comments, row.shares, Math.round(row.minutesWatched)),
        ),
      )
    } catch (error) {
      // Totals still work without the Analytics permission: say what is missing.
      result('youtube').error = `per-day numbers: ${message(error)}`
      break
    }
  }

  // Instagram: one call per Reel. Numbers back: the Reel is there (public: the API reads only the account's published
  // media). Refused: asked as the post's own check asks (one more call) — gone when Instagram no longer has it, else an error.
  const allInstagram = posts.filter((post) => post.platform === 'instagram')
  const instagram = allInstagram.filter((post) => post.remote_id)
  result('instagram').posts = allInstagram.length
  result('instagram').withoutId = allInstagram.length - instagram.length
  for (const post of instagram) {
    if (budget <= 0) break
    budget--
    try {
      await db.batch([snapshot(post.id, await instagramMediaStats(env, post.remote_id!)), sayVisibility(db, post.id, 'public')])
      result('instagram').collected++
    } catch (error) {
      let there: unknown
      if (!(error instanceof NotConnectedError) && budget > 0) {
        budget--
        there = await instagramMedia(env, post.remote_id!).catch(() => undefined)
      }
      if (there === null) {
        await sayVisibility(db, post.id, 'gone').run()
        continue
      }
      result('instagram').error = message(error)
      break
    }
  }

  // Sent drafts (TikTok inbox, Facebook draft or schedule): checked like the post's own check — one posted in the
  // app meanwhile becomes published with its link; the rest keep their visibility (processing, inbox, draft…).
  let followed = 0
  for (const post of await sentPosts(db)) {
    if (budget < 2) break
    budget -= 2
    try {
      await checkAndRecord(env, post)
      followed++
    } catch (error) {
      console.log(JSON.stringify({ message: 'Sent post not followed up', post: post.id, error: message(error) }))
    }
  }

  // Link platforms whose page is only asked (SoundCloud): is it still there? No numbers: there is no API to ask.
  // A read page (HyperFollow) has a pass of its own (checkUnfinishedPages).
  for (const post of await linkPosts(db, false)) {
    if (budget <= 0) break
    budget--
    await checkAndRecord(env, post).catch((error: unknown) => console.log(JSON.stringify({ message: 'Link not checked', post: post.id, error: message(error) })))
  }

  for (const [platform, entry] of Object.entries(summary)) if (entry.posts === 0) delete summary[platform]
  await db.prepare(`UPDATE stats_runs SET finished_at = ${NOW}, summary = ? WHERE id = ?`).bind(JSON.stringify(summary), runId).run()
  console.log(JSON.stringify({ message: 'Stats collected', trigger, summary, sentFollowedUp: followed }))
  // A video may have turned public (YouTube's word above): its playlist, and songs.json for the agents, in the queue's own invocations.
  await queuePlaylists(env, `stats-${trigger}`).catch((error: unknown) => console.log(JSON.stringify({ message: 'Playlists not queued', error: message(error) })))
  if (visibilityMoved > 0) await queueSongsRegistry(env, `stats-${trigger}`).catch((error: unknown) => console.log(JSON.stringify({ message: 'Songs registry not queued', error: message(error) })))
  return summary
}
