import { Hono, type Context } from 'hono'
import { COVER_MAX_BYTES, type AdminItemResponse, type ErrorResponse, type LinkPreviewResponse } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { detectImage, imageSize, isImportableImageUrl } from './images.ts'
import { loadItem } from './items.ts'
import { linkPreview, PreviewError } from './preview.ts'

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

const fail = (c: Context<AdminEnv>, status: 400 | 404 | 413 | 415 | 422 | 502, error: string) =>
  c.json<ErrorResponse>({ error }, status)

/** Stores bytes as the item's cover and removes the previous one. */
async function setCover(c: Context<AdminEnv>, id: string, bytes: Uint8Array) {
  if (bytes.byteLength > COVER_MAX_BYTES) return fail(c, 413, 'Image is larger than 5 MB.')
  const image = detectImage(bytes)
  if (!image) return fail(c, 415, 'Use a JPEG, PNG, WebP, GIF or AVIF image.')

  const db = c.env.DB
  const current = await db.prepare('SELECT thumbnail_key FROM items WHERE id = ?').bind(id).first<{ thumbnail_key: string | null }>()
  if (!current) return fail(c, 404, 'Item not found')

  const key = `items/${id}/${crypto.randomUUID()}.${image.ext}`
  const size = imageSize(bytes, image.type)
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: image.type } })
  await db
    .prepare(`UPDATE items SET thumbnail_key = ?, cover_width = ?, cover_height = ?, updated_at = ${NOW} WHERE id = ?`)
    .bind(key, size?.width ?? null, size?.height ?? null, id)
    .run()
  if (current.thumbnail_key) await c.env.MEDIA.delete(current.thumbnail_key)

  console.log(JSON.stringify({ message: 'Cover set', id, key, bytes: bytes.byteLength, size, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
}

export const covers = new Hono<AdminEnv>()

/** Upload: the request body is the image file. */
covers.put('/:id/cover', async (c) => {
  const declared = Number(c.req.header('content-length') ?? 0)
  if (declared > COVER_MAX_BYTES) return fail(c, 413, 'Image is larger than 5 MB.')
  return setCover(c, c.req.param('id'), new Uint8Array(await c.req.arrayBuffer()))
})

/** Import from a remote preview image (allowed hosts only). Body: { url }. */
covers.post('/:id/cover/import', async (c) => {
  const { url } = ((await c.req.json().catch(() => null)) ?? {}) as { url?: unknown }
  if (typeof url !== 'string' || !isImportableImageUrl(url)) {
    return fail(c, 422, 'Covers can be imported only from YouTube, TikTok or Vimeo previews.')
  }

  const res = await fetch(url)
  if (!res.ok || !isImportableImageUrl(res.url)) return fail(c, 502, `Could not download the preview (HTTP ${res.status}).`)
  return setCover(c, c.req.param('id'), new Uint8Array(await res.arrayBuffer()))
})

covers.delete('/:id/cover', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const current = await db.prepare('SELECT thumbnail_key FROM items WHERE id = ?').bind(id).first<{ thumbnail_key: string | null }>()
  if (!current) return fail(c, 404, 'Item not found')

  await db
    .prepare(`UPDATE items SET thumbnail_key = NULL, cover_width = NULL, cover_height = NULL, updated_at = ${NOW} WHERE id = ?`)
    .bind(id)
    .run()
  if (current.thumbnail_key) await c.env.MEDIA.delete(current.thumbnail_key)
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

/** oEmbed preview of a link: title and remote thumbnail. Body: { url }. */
export const previews = new Hono<AdminEnv>()

previews.post('/', async (c) => {
  const { url } = ((await c.req.json().catch(() => null)) ?? {}) as { url?: unknown }
  if (typeof url !== 'string') return fail(c, 422, 'Expected { url }.')
  try {
    // Optional secret: without it YouTube gives no description / date.
    const youtubeApiKey = (c.env as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
    return c.json<LinkPreviewResponse>({ preview: await linkPreview(url, { youtubeApiKey }) })
  } catch (error) {
    if (error instanceof PreviewError) return fail(c, 422, error.message)
    throw error
  }
})
