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

/** Stores bytes as the item's cover (with its pixel size) and removes the previous one. */
export async function storeCover(env: Env, id: string, bytes: Uint8Array): Promise<CoverResult> {
  if (bytes.byteLength > COVER_MAX_BYTES) return { ok: false, status: 413, error: 'Image is larger than 5 MB.' }
  const image = detectImage(bytes)
  if (!image) return { ok: false, status: 415, error: 'Use a JPEG, PNG, WebP, GIF or AVIF image.' }

  const current = await env.DB.prepare('SELECT thumbnail_key FROM items WHERE id = ?').bind(id).first<{ thumbnail_key: string | null }>()
  if (!current) return { ok: false, status: 404, error: 'Item not found' }

  const key = `items/${id}/${crypto.randomUUID()}.${image.ext}`
  const size = imageSize(bytes, image.type)
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: image.type } })
  await env.DB.prepare(`UPDATE items SET thumbnail_key = ?, cover_width = ?, cover_height = ?, updated_at = ${NOW} WHERE id = ?`)
    .bind(key, size?.width ?? null, size?.height ?? null, id)
    .run()
  if (current.thumbnail_key) await env.MEDIA.delete(current.thumbnail_key)
  return { ok: true, key }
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
