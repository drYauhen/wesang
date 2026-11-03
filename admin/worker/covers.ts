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

type CoverResult = { ok: true; key: string } | { ok: false; status: 404 | 413 | 415; error: string }

/** The small copy's side: an avatar beside a title (up to ~40 px on a 3x screen). */
export const SMALL_COVER_SIZE = 128

/**
 * The cover's small copy for lists: square (centred, cropped to fill), WebP. null when the Images binding
 * fails — lists then show the cover itself, and "Make small covers" can try again.
 */
export async function makeSmallCover(env: Env, id: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const result = await env.IMAGES.input(new Blob([bytes]).stream())
      .transform({ width: SMALL_COVER_SIZE, height: SMALL_COVER_SIZE, fit: 'cover' })
      .output({ format: 'image/webp', quality: 80 })
    // R2 wants a known length: the copy is a few KB.
    const small = await new Response(result.image()).arrayBuffer()
    const key = `items/${id}/${crypto.randomUUID()}-small.webp`
    await env.MEDIA.put(key, small, { httpMetadata: { contentType: 'image/webp' } })
    return key
  } catch (error) {
    console.log(JSON.stringify({ message: 'Small cover failed', id, error: error instanceof Error ? error.message : String(error) }))
    return null
  }
}

type CoverKeys = { thumbnail_key: string | null; cover_small_key: string | null }

const deleteCoverFiles = async (env: Env, keys: CoverKeys) => {
  const old = [keys.thumbnail_key, keys.cover_small_key].filter((key): key is string => key !== null)
  if (old.length > 0) await env.MEDIA.delete(old)
}

/** Stores bytes as the item's cover (with its pixel size) and removes the previous one. */
export async function storeCover(env: Env, id: string, bytes: Uint8Array): Promise<CoverResult> {
  if (bytes.byteLength > COVER_MAX_BYTES) return { ok: false, status: 413, error: 'Image is larger than 5 MB.' }
  const image = detectImage(bytes)
  if (!image) return { ok: false, status: 415, error: 'Use a JPEG, PNG, WebP, GIF or AVIF image.' }

  const current = await env.DB.prepare('SELECT thumbnail_key, cover_small_key FROM items WHERE id = ?').bind(id).first<CoverKeys>()
  if (!current) return { ok: false, status: 404, error: 'Item not found' }

  const key = `items/${id}/${crypto.randomUUID()}.${image.ext}`
  const size = imageSize(bytes, image.type)
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: image.type } })
  const smallKey = await makeSmallCover(env, id, bytes)
  await env.DB.prepare(`UPDATE items SET thumbnail_key = ?, cover_small_key = ?, cover_width = ?, cover_height = ?, updated_at = ${NOW} WHERE id = ?`)
    .bind(key, smallKey, size?.width ?? null, size?.height ?? null, id)
    .run()
  await deleteCoverFiles(env, current)
  return { ok: true, key }
}

/** The stored cover's longer side (the browser's shrinkCover in admin/src/coverImage.ts does the same for uploads). */
const COVER_SIZE = 1024

/**
 * Bytes brought to at most COVER_SIZE on the longer side, as JPEG (q86, on white), by the Images binding — what the
 * browser does before an upload, for a cover taken on the server (an agent's New song from a folder). Kept as they
 * are when they already fit and are light, or when they are a GIF; the original when the binding fails.
 */
export async function shrinkCoverBytes(env: Env, bytes: Uint8Array): Promise<Uint8Array> {
  const image = detectImage(bytes)
  if (!image || image.type === 'image/gif') return bytes
  const size = imageSize(bytes, image.type)
  if (size && Math.max(size.width, size.height) <= COVER_SIZE && bytes.byteLength <= 400 * 1024) return bytes
  try {
    const result = await env.IMAGES.input(new Blob([bytes]).stream())
      .transform({ width: COVER_SIZE, height: COVER_SIZE, fit: 'scale-down', background: '#ffffff' })
      .output({ format: 'image/jpeg', quality: 86 })
    const shrunk = new Uint8Array(await new Response(result.image()).arrayBuffer())
    return shrunk.byteLength < bytes.byteLength ? shrunk : bytes
  } catch (error) {
    console.log(JSON.stringify({ message: 'Cover not shrunk', error: error instanceof Error ? error.message : String(error) }))
    return bytes
  }
}

/** Downloads a remote preview image (allowed hosts only) as the item's cover. */
export async function importCover(env: Env, id: string, url: string): Promise<CoverResult | { ok: false; status: 422 | 502; error: string }> {
  if (!isImportableImageUrl(url)) return { ok: false, status: 422, error: 'Covers can be imported only from YouTube, TikTok, Vimeo or Instagram previews, or Deezer / Apple Music covers.' }
  const res = await fetch(url)
  if (!res.ok || !isImportableImageUrl(res.url)) return { ok: false, status: 502, error: `Could not download the preview (HTTP ${res.status}).` }
  return storeCover(env, id, new Uint8Array(await res.arrayBuffer()))
}

async function respond(c: Context<AdminEnv>, id: string, result: Awaited<ReturnType<typeof importCover>>, bytes?: number) {
  if (!result.ok) return fail(c, result.status, result.error)
  console.log(JSON.stringify({ message: 'Cover set', id, key: result.key, bytes, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(c.env.DB, id))! })
}

export const covers = new Hono<AdminEnv>()

/** Upload: the request body is the image file. */
covers.put('/:id/cover', async (c) => {
  const declared = Number(c.req.header('content-length') ?? 0)
  if (declared > COVER_MAX_BYTES) return fail(c, 413, 'Image is larger than 5 MB.')
  const bytes = new Uint8Array(await c.req.arrayBuffer())
  return respond(c, c.req.param('id'), await storeCover(c.env, c.req.param('id'), bytes), bytes.byteLength)
})

/** Import from a remote preview image (allowed hosts only). Body: { url }. */
covers.post('/:id/cover/import', async (c) => {
  const { url } = ((await c.req.json().catch(() => null)) ?? {}) as { url?: unknown }
  const id = c.req.param('id')
  if (typeof url !== 'string') return fail(c, 422, 'Expected { url }.')
  return respond(c, id, await importCover(c.env, id, url))
})

covers.delete('/:id/cover', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const current = await db.prepare('SELECT thumbnail_key, cover_small_key FROM items WHERE id = ?').bind(id).first<CoverKeys>()
  if (!current) return fail(c, 404, 'Item not found')

  await db
    .prepare(`UPDATE items SET thumbnail_key = NULL, cover_small_key = NULL, cover_width = NULL, cover_height = NULL, updated_at = ${NOW} WHERE id = ?`)
    .bind(id)
    .run()
  await deleteCoverFiles(c.env, current)
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

/** Makes the small copy for every cover without one (covers stored before small copies existed). Body: none. */
export const smallCovers = new Hono<AdminEnv>()

smallCovers.post('/backfill', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, thumbnail_key FROM items WHERE thumbnail_key IS NOT NULL AND cover_small_key IS NULL').all<{
    id: string
    thumbnail_key: string
  }>()
  let filled = 0
  for (const { id, thumbnail_key } of results) {
    const object = await c.env.MEDIA.get(thumbnail_key)
    if (!object) continue
    const smallKey = await makeSmallCover(c.env, id, new Uint8Array(await object.arrayBuffer()))
    if (!smallKey) continue
    // Only if the cover is still the same one (a new upload makes its own copy).
    const { meta } = await c.env.DB.prepare('UPDATE items SET cover_small_key = ? WHERE id = ? AND thumbnail_key = ? AND cover_small_key IS NULL')
      .bind(smallKey, id, thumbnail_key)
      .run()
    if (meta.changes > 0) filled++
    else await c.env.MEDIA.delete(smallKey)
  }
  console.log(JSON.stringify({ message: 'Small covers backfilled', candidates: results.length, filled, by: c.get('email') }))
  return c.json({ candidates: results.length, filled })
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
