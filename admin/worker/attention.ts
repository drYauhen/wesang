import { Hono } from 'hono'
import {
  ATTENTION_PLATFORMS,
  attentionNotices,
  pageReading,
  parseComments,
  settingsFromRows,
  youtubeVideoId,
  type AttentionNotice,
  type AttentionResponse,
  type AttentionSettings,
  type AttentionSong,
  type ErrorResponse,
  type KnownAttention,
  type ReleaseCheck,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { currentPlaylistGaps } from './playlists.ts'

// Attention (docs/admin.md → Attention): the rules live in @wesang/shared (attention.ts); this gathers what they read,
// keeps what Eugene marked known, and serves the admin's bar. songs.json and song_status use currentAttention too.

/** The keys marked known (settings key, internal: not a SiteSettings field): key → when. */
const KNOWN = 'attentionKnown'

export async function attentionSongs(db: D1Database): Promise<AttentionSong[]> {
  const marks = ATTENTION_PLATFORMS.map(() => '?').join(', ')
  const [{ results: songs }, { results: posts }, { results: videos }, { results: outs }] = (await db.batch([
    db.prepare(
      `SELECT id, title, description, isrc, upc, release_check, release_submitted_on, youtube_track, comments FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`,
    ),
    db.prepare(`SELECT item_id, platform, label, remote_url, visibility, visibility_checked_at, options FROM posts WHERE status = 'published' AND platform IN (${marks})`).bind(...ATTENTION_PLATFORMS),
    db.prepare(`SELECT item_id, remote_id, remote_url, visibility, clip_kind FROM posts WHERE status = 'published' AND platform = 'youtube'`),
    db.prepare(
      `SELECT id, item_id, platform, label, visibility, published_at, options, comment_at FROM posts WHERE status = 'published' AND platform IN ('youtube', 'tiktok', 'instagram', 'facebook')`,
    ),
  ])) as [
    D1Result<{
      id: string
      title: string
      description: string | null
      isrc: string | null
      upc: string | null
      release_check: string | null
      release_submitted_on: string | null
      youtube_track: string | null
      comments: string | null
    }>,
    D1Result<{ item_id: string; platform: string; label: string; remote_url: string | null; visibility: string | null; visibility_checked_at: string | null; options: string }>,
    D1Result<{ item_id: string; remote_id: string | null; remote_url: string | null; visibility: string | null; clip_kind: string | null }>,
    D1Result<{ id: string; item_id: string; platform: string; label: string; visibility: string | null; published_at: string | null; options: string; comment_at: string | null }>,
  ]
  // Videos missing from their YouTube playlists, as of the last sync.
  const { gaps } = await currentPlaylistGaps(db)
  return songs.map((song) => ({
    id: song.id,
    title: song.title,
    isrc: song.isrc,
    upc: song.upc,
    submittedOn: song.release_submitted_on,
    releaseCheck: song.release_check ? (JSON.parse(song.release_check) as ReleaseCheck) : null,
    youtubeTrack: song.youtube_track,
    links: posts
      .filter((post) => post.item_id === song.id)
      .map((post) => ({ platform: post.platform, label: post.label, url: post.remote_url, visibility: post.visibility, checkedAt: post.visibility_checked_at, reading: pageReading(JSON.parse(post.options) as Record<string, unknown>) })),
    hasDescription: Boolean(song.description?.trim()),
    youtube: videos.flatMap((video) => {
      const videoId = video.item_id === song.id ? (video.remote_id ?? (video.remote_url ? youtubeVideoId(video.remote_url) : null)) : null
      return videoId ? [{ videoId, visibility: video.visibility, wholeSong: video.clip_kind === null }] : []
    }),
    playlistGaps: gaps.filter((gap) => gap.songId === song.id),
    comments: parseComments(song.comments).length,
    posts: outs
      .filter((post) => post.item_id === song.id)
      .map((post) => {
        const options = JSON.parse(post.options) as Record<string, unknown>
        // Comments off: a YouTube video made for kids, an Instagram post with comments turned off.
        const commentsOff = options.madeForKids === true || options.commentsEnabled === false
        return { id: post.id, platform: post.platform, label: post.label, visibility: post.visibility, publishedAt: post.published_at, commentsOff, commented: post.comment_at !== null }
      }),
  }))
}

async function known(db: D1Database): Promise<Record<string, string>> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(KNOWN).first<{ value: string }>()
  return row ? (JSON.parse(row.value) as Record<string, string>) : {}
}

export async function attentionSettings(db: D1Database): Promise<AttentionSettings> {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return settingsFromRows(results).attention
}

/** Every notice as of now, the known ones left out. */
export async function currentAttention(db: D1Database): Promise<AttentionNotice[]> {
  const [songs, settings, marked] = await Promise.all([attentionSongs(db), attentionSettings(db), known(db)])
  return attentionNotices(songs, settings, new Set(Object.keys(marked)), new Date())
}

export const attention = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

attention.get('/', async (c) => {
  const db = c.env.DB
  const [notices, settings] = await Promise.all([currentAttention(db), attentionSettings(db)])
  return c.json<AttentionResponse>({ notices, graceDays: settings.graceDays })
})

const keysOf = async (c: { req: { json: () => Promise<unknown> } }) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { keys?: unknown }
  return Array.isArray(body.keys) ? body.keys.filter((key): key is string => typeof key === 'string' && /^[a-z-]+:[^:]+:[^:]+$/.test(key)) : []
}

async function storeKnown(db: D1Database, marked: Record<string, string>) {
  await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(KNOWN, JSON.stringify(marked)).run()
}

const answer = async (db: D1Database): Promise<AttentionResponse> => ({ notices: await currentAttention(db), graceDays: (await attentionSettings(db)).graceDays })

/** Body: { keys: [...] } — marked known: their notices are not shown until Show again (Settings → Attention). */
attention.post('/known', async (c) => {
  const keys = await keysOf(c)
  if (keys.length === 0) return c.json<ErrorResponse>({ error: 'No keys.' }, 422)
  const db = c.env.DB
  const marked = await known(db)
  const at = new Date().toISOString()
  for (const key of keys) marked[key] = at
  await storeKnown(db, marked)
  console.log(JSON.stringify({ message: 'Attention marked known', keys, by: c.get('email') }))
  return c.json<AttentionResponse>(await answer(db))
})

/** The keys marked known, newest first, with their songs' titles. */
attention.get('/known', async (c) => {
  const db = c.env.DB
  const [marked, { results: songs }] = await Promise.all([known(db), db.prepare(`SELECT id, title FROM items WHERE kind = 'song'`).all<{ id: string; title: string }>()])
  const list: KnownAttention[] = Object.entries(marked).map(([key, at]) => {
    const [kind, songId, part] = key.split(':') as [KnownAttention['kind'], string, string]
    return { key, kind, songId, part, at, title: songs.find((song) => song.id === songId)?.title ?? '' }
  })
  return c.json<{ known: KnownAttention[] }>({ known: list.sort((a, b) => b.at.localeCompare(a.at)) })
})

/** Body: { keys: [...] } — Show again: the keys are no longer known; their notices come back while still true. */
attention.post('/unknown', async (c) => {
  const keys = await keysOf(c)
  if (keys.length === 0) return c.json<ErrorResponse>({ error: 'No keys.' }, 422)
  const db = c.env.DB
  const marked = await known(db)
  for (const key of keys) delete marked[key]
  await storeKnown(db, marked)
  console.log(JSON.stringify({ message: 'Attention shown again', keys, by: c.get('email') }))
  return c.json<AttentionResponse>(await answer(db))
})
