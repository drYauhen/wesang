import type { Context } from 'hono'

// Same handler in worker/media.ts (public Worker) — keep them in sync.

/** `/media/<key>` URL for an R2 key (each path segment encoded). */
export function mediaUrl(key: string): string {
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

/**
 * Serves an R2 object. Keys are unique per upload, so responses are immutable.
 * Supports conditional requests (ETag) and byte ranges (needed by <video>, Safari above all).
 */
export async function serveMedia(c: Context<{ Bindings: { MEDIA: R2Bucket } }>) {
  const key = c.req.path.slice('/media/'.length).split('/').map(decodeURIComponent).join('/')
  if (!key) return c.notFound()

  const requestHeaders = c.req.raw.headers
  const object = await c.env.MEDIA.get(key, { onlyIf: requestHeaders, range: requestHeaders })
  if (!object) return c.notFound()

  const headers = new Headers()
  object.writeHttpMetadata(headers)
  headers.set('etag', object.httpEtag)
  headers.set('cache-control', 'public, max-age=31536000, immutable')
  headers.set('x-content-type-options', 'nosniff')
  headers.set('accept-ranges', 'bytes')

  // Precondition matched (e.g. If-None-Match): metadata only.
  if (!('body' in object)) return new Response(null, { status: 304, headers })

  const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined
  if (requestHeaders.has('range') && range) {
    // R2 returns either { offset, length? } or { suffix } ("the last N bytes").
    const start = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0)
    const length = range.suffix ?? range.length ?? object.size - start
    headers.set('content-range', `bytes ${start}-${start + length - 1}/${object.size}`)
    headers.set('content-length', String(length))
    return new Response(object.body, { status: 206, headers })
  }
  headers.set('content-length', String(object.size))
  return new Response(object.body, { headers })
}
