import type { Context } from 'hono'

// Same handler in worker/media.ts (public Worker) — keep them in sync.

/** `/media/<key>` URL for an R2 key (each path segment encoded). */
export function mediaUrl(key: string): string {
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

/**
 * Serves an R2 object. Keys are unique per upload, so responses are immutable.
 * Supports conditional requests (ETag).
 */
export async function serveMedia(c: Context<{ Bindings: { MEDIA: R2Bucket } }>) {
  const key = c.req.path.slice('/media/'.length).split('/').map(decodeURIComponent).join('/')
  if (!key) return c.notFound()

  const object = await c.env.MEDIA.get(key, { onlyIf: c.req.raw.headers })
  if (!object) return c.notFound()

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('x-content-type-options', 'nosniff')

  // Precondition matched (e.g. If-None-Match): metadata only.
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  return new Response(object.body, { headers })
}
