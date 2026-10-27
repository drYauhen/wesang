import { Hono, type Context } from 'hono'
import { PREVIEW_VIDEO_MAX_BYTES, youtubeVideoId, type AdminItemResponse, type ErrorResponse } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { detectImage, detectVideo } from './images.ts'
import { loadItem } from './items.ts'

// Preview (hover on the wall): still frames (default) or an own short video (overrides the frames).

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

const fail = (c: Context<AdminEnv>, status: 404 | 413 | 415 | 422 | 502, error: string) =>
  c.json<ErrorResponse>({ error }, status)

interface MediaRow {
  frame_keys: string
  preview_video_key: string | null
}

async function current(db: D1Database, id: string) {
  return db.prepare('SELECT frame_keys, preview_video_key FROM items WHERE id = ?').bind(id).first<MediaRow>()
}

/** The video's thumbnail (its start picture: own or chosen on YouTube), then the three stills YouTube keeps from inside it. */
const YOUTUBE_FRAMES = ['default', '1', '2', '3'] as const

/** Name of the thumbnail's file among the frames (`<batch>-thumbnail.jpg`): the admin labels it. */
const THUMBNAIL_FRAME = 'thumbnail'

/** One of YOUTUBE_FRAMES at the best quality that exists. */
async function fetchYoutubeFrame(videoId: string, frame: (typeof YOUTUBE_FRAMES)[number]): Promise<Uint8Array | null> {
  for (const quality of ['maxres', 'sd', 'hq']) {
    const res = await fetch(`https://i.ytimg.com/vi/${videoId}/${quality}${frame}.jpg`)
    if (!res.ok) continue
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (detectImage(bytes)) return bytes
  }
  return null
}

export const hover = new Hono<AdminEnv>()

function videoIdOf(url: unknown): string | null {
  return typeof url === 'string' ? youtubeVideoId(url) : null
}

/**
 * Copies a YouTube video's thumbnail and three stills to R2 as the item's frames,
 * replacing old ones. Returns the number of frames stored (0 = YouTube had none).
 */
export async function importYoutubeFrames(env: Env, id: string, videoId: string, oldKeys: string[]): Promise<number> {
  const fetched = await Promise.all(YOUTUBE_FRAMES.map(async (frame) => ({ frame, bytes: await fetchYoutubeFrame(videoId, frame) })))
  const frames = fetched.flatMap(({ frame, bytes }) => (bytes ? [{ name: frame === 'default' ? THUMBNAIL_FRAME : frame, bytes }] : []))
  if (frames.length === 0) return 0

  const batch = crypto.randomUUID()
  const keys = frames.map(({ name }) => `items/${id}/frames/${batch}-${name}.jpg`)
  await Promise.all(keys.map((key, index) => env.MEDIA.put(key, frames[index].bytes, { httpMetadata: { contentType: 'image/jpeg' } })))
  await env.DB.prepare(`UPDATE items SET frame_keys = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(keys), id).run()
  if (oldKeys.length > 0) await env.MEDIA.delete(oldKeys)
  return keys.length
}

/** Body: { url } — a YouTube link. Replaces the item's frames. */
hover.post('/:id/frames/import', async (c) => {
  const id = c.req.param('id')
  const videoId = videoIdOf(((await c.req.json().catch(() => null)) ?? {}).url)
  if (!videoId) return fail(c, 422, 'Frames can be taken from YouTube links only.')

  const row = await current(c.env.DB, id)
  if (!row) return fail(c, 404, 'Item not found')

  const count = await importYoutubeFrames(c.env, id, videoId, JSON.parse(row.frame_keys) as string[])
  if (count === 0) return fail(c, 502, 'YouTube has no frames for this video.')

  console.log(JSON.stringify({ message: 'Frames imported', id, videoId, frames: count, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(c.env.DB, id))! })
})

hover.delete('/:id/frames', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const row = await current(db, id)
  if (!row) return fail(c, 404, 'Item not found')

  await db.prepare(`UPDATE items SET frame_keys = '[]', updated_at = ${NOW} WHERE id = ?`).bind(id).run()
  const old = JSON.parse(row.frame_keys) as string[]
  if (old.length > 0) await c.env.MEDIA.delete(old)
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

/** Body: the video file (MP4 or WebM). */
hover.put('/:id/preview-video', async (c) => {
  const id = c.req.param('id')
  if (Number(c.req.header('content-length') ?? 0) > PREVIEW_VIDEO_MAX_BYTES) return fail(c, 413, 'Video is larger than 20 MB.')

  const bytes = new Uint8Array(await c.req.arrayBuffer())
  if (bytes.byteLength > PREVIEW_VIDEO_MAX_BYTES) return fail(c, 413, 'Video is larger than 20 MB.')
  const video = detectVideo(bytes)
  if (!video) return fail(c, 415, 'Use an MP4 or WebM video.')
  if ('error' in video) return fail(c, 415, video.error)

  const db = c.env.DB
  const row = await current(db, id)
  if (!row) return fail(c, 404, 'Item not found')

  const key = `items/${id}/video/${crypto.randomUUID()}.${video.ext}`
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: video.type } })
  await db.prepare(`UPDATE items SET preview_video_key = ?, updated_at = ${NOW} WHERE id = ?`).bind(key, id).run()
  if (row.preview_video_key) await c.env.MEDIA.delete(row.preview_video_key)

  console.log(JSON.stringify({ message: 'Preview video set', id, key, bytes: bytes.byteLength, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

hover.delete('/:id/preview-video', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const row = await current(db, id)
  if (!row) return fail(c, 404, 'Item not found')

  await db.prepare(`UPDATE items SET preview_video_key = NULL, updated_at = ${NOW} WHERE id = ?`).bind(id).run()
  if (row.preview_video_key) await c.env.MEDIA.delete(row.preview_video_key)
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

/**
 * Fills frames for every item with a YouTube link and no frames yet
 * (e.g. items created before frames existed). Body: none.
 */
export const frames = new Hono<AdminEnv>()

frames.post('/backfill', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT i.id, l.url FROM items i JOIN item_links l ON l.item_id = i.id
     WHERE i.frame_keys = '[]' AND l.platform IN ('youtube', 'youtube-shorts', 'youtube-music')
     GROUP BY i.id`,
  ).all<{ id: string; url: string }>()

  // Only links to a video count (a channel link has no stills).
  const candidates = results.flatMap(({ id, url }) => {
    const videoId = videoIdOf(url)
    return videoId ? [{ id, videoId }] : []
  })
  let filled = 0
  for (const { id, videoId } of candidates) {
    if ((await importYoutubeFrames(c.env, id, videoId, [])) > 0) filled++
  }

  console.log(JSON.stringify({ message: 'Frames backfilled', candidates: candidates.length, filled, by: c.get('email') }))
  return c.json({ candidates: candidates.length, filled })
})
