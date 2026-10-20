import { Hono, type Context } from 'hono'
import { PREVIEW_VIDEO_MAX_BYTES, type AdminItemResponse, type ErrorResponse } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { detectImage, detectVideo } from './images.ts'
import { loadItem } from './items.ts'
import { youtubeVideoId } from './preview.ts'

// Hover preview: still frames (default) or an own short video (overrides the frames).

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

/** YouTube keeps three stills from inside each video; take the best quality that exists. */
async function fetchYoutubeFrame(videoId: string, n: 1 | 2 | 3): Promise<Uint8Array | null> {
  for (const quality of ['maxres', 'sd', 'hq']) {
    const res = await fetch(`https://i.ytimg.com/vi/${videoId}/${quality}${n}.jpg`)
    if (!res.ok) continue
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (detectImage(bytes)) return bytes
  }
  return null
}

export const hover = new Hono<AdminEnv>()

/** Body: { url } — a YouTube link. Replaces the item's frames. */
hover.post('/:id/frames/import', async (c) => {
  const id = c.req.param('id')
  const { url } = ((await c.req.json().catch(() => null)) ?? {}) as { url?: unknown }
  let videoId: string | null = null
  try {
    videoId = typeof url === 'string' ? youtubeVideoId(new URL(url)) : null
  } catch {
    videoId = null
  }
  if (!videoId) return fail(c, 422, 'Frames can be taken from YouTube links only.')

  const db = c.env.DB
  const row = await current(db, id)
  if (!row) return fail(c, 404, 'Item not found')

  const frames = (await Promise.all(([1, 2, 3] as const).map((n) => fetchYoutubeFrame(videoId, n)))).filter(
    (bytes): bytes is Uint8Array => bytes !== null,
  )
  if (frames.length === 0) return fail(c, 502, 'YouTube has no frames for this video.')

  const batch = crypto.randomUUID()
  const keys = frames.map((_, index) => `items/${id}/frames/${batch}-${index + 1}.jpg`)
  await Promise.all(keys.map((key, index) => c.env.MEDIA.put(key, frames[index], { httpMetadata: { contentType: 'image/jpeg' } })))
  await db.prepare(`UPDATE items SET frame_keys = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(keys), id).run()

  const old = JSON.parse(row.frame_keys) as string[]
  if (old.length > 0) await c.env.MEDIA.delete(old)

  console.log(JSON.stringify({ message: 'Frames imported', id, videoId, frames: keys.length, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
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
