import { Hono, type Context } from 'hono'
import type { ErrorResponse } from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { DriveError, DriveNotConfiguredError, driveRange } from '../drive/google-drive.ts'
import { isTiktokUploadUrl } from './tiktok.ts'
import { tempPrefix } from './instagram.ts'

// Publishing from Google Drive: the browser only says "next chunk"; the Worker
// reads that byte range from Drive and passes it straight on (YouTube resumable
// session, TikTok upload URL, an R2 part of the temporary file Instagram and
// Facebook fetch). No video passes through
// the computer. Only a file bound to the release's song can be read this way.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const fail = (c: Context<AdminEnv>, status: 404 | 409 | 412 | 422 | 502, error: string) => c.json<ErrorResponse>({ error }, status)

interface ChunkBody {
  fileId?: unknown
  start?: unknown
  end?: unknown
  total?: unknown
  uploadUrl?: unknown
  key?: unknown
  uploadId?: unknown
  part?: unknown
}

/** The chunk asked for, if the file is one of the release's song videos and the range lies inside it. */
async function chunkOf(c: Context<AdminEnv>, body: ChunkBody) {
  const { fileId, start, end } = body
  if (typeof fileId !== 'string' || typeof start !== 'number' || typeof end !== 'number' || start < 0 || end <= start) return null
  const video = await c.env.DB.prepare(
    `SELECT v.mime_type, v.size_bytes FROM song_videos v JOIN releases r ON r.item_id = v.item_id WHERE r.id = ? AND v.file_id = ?`,
  )
    .bind(c.req.param('id'), fileId)
    .first<{ mime_type: string; size_bytes: number | null }>()
  if (!video) return null
  if (video.size_bytes !== null && end > video.size_bytes) return null
  return { fileId, start, end, mimeType: video.mime_type }
}

const driveFail = (c: Context<AdminEnv>, error: unknown) =>
  error instanceof DriveError || error instanceof DriveNotConfiguredError
    ? fail(c, error instanceof DriveNotConfiguredError ? 412 : 502, error.message)
    : fail(c, 502, error instanceof Error ? error.message : String(error))

/** YouTube's resumable session URLs only. */
function isYoutubeSession(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'www.googleapis.com' && url.pathname.startsWith('/upload/youtube/')
  } catch {
    return false
  }
}

export const driveRelay = new Hono<AdminEnv>()

/** YouTube: one chunk into the resumable session. Body: { uploadUrl, fileId, start, end, total }. → { next } or { done, id }. */
driveRelay.post('/:id/youtube/drive-chunk', async (c) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as ChunkBody
  const chunk = await chunkOf(c, body)
  if (!chunk || !isYoutubeSession(body.uploadUrl) || typeof body.total !== 'number') return fail(c, 422, 'Not a chunk of a video of this song.')
  try {
    const res = await fetch(body.uploadUrl, {
      method: 'PUT',
      headers: { 'content-length': String(chunk.end - chunk.start), 'content-range': `bytes ${chunk.start}-${chunk.end - 1}/${body.total}` },
      body: await driveRange(c.env, chunk.fileId, chunk.start, chunk.end),
    })
    // 308: more to come; the Range header says how far YouTube got.
    if (res.status === 308) {
      const last = Number(res.headers.get('range')?.split('-')[1] ?? chunk.end - 1)
      return c.json({ next: last + 1 })
    }
    if (res.ok) return c.json({ done: true, id: ((await res.json()) as { id?: string }).id ?? null })
    return fail(c, 502, `YouTube refused the chunk (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`)
  } catch (error) {
    return driveFail(c, error)
  }
})

/** TikTok: one chunk to the upload URL. Body: { uploadUrl, fileId, start, end, total }. → { status }. */
driveRelay.post('/:id/tiktok/drive-chunk', async (c) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as ChunkBody
  const chunk = await chunkOf(c, body)
  if (!chunk || typeof body.uploadUrl !== 'string' || !isTiktokUploadUrl(body.uploadUrl) || typeof body.total !== 'number') {
    return fail(c, 422, 'Not a chunk of a video of this song.')
  }
  try {
    const res = await fetch(body.uploadUrl, {
      method: 'PUT',
      headers: {
        'content-type': chunk.mimeType || 'video/mp4',
        'content-length': String(chunk.end - chunk.start),
        'content-range': `bytes ${chunk.start}-${chunk.end - 1}/${body.total}`,
      },
      body: await driveRange(c.env, chunk.fileId, chunk.start, chunk.end),
    })
    if (res.ok) return c.json({ status: res.status })
    return fail(c, 502, `TikTok refused the chunk (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`)
  } catch (error) {
    return driveFail(c, error)
  }
})

/** Instagram, Facebook: one part of the temporary R2 file. Body: { key, uploadId, part, fileId, start, end }. → the uploaded part. */
async function drivePart(c: Context<AdminEnv>) {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as ChunkBody
  const chunk = await chunkOf(c, body)
  const { key, uploadId, part } = body
  if (!chunk || typeof key !== 'string' || !key.startsWith(tempPrefix(c.req.param('id') ?? '')) || typeof uploadId !== 'string' || typeof part !== 'number') {
    return fail(c, 422, 'Not a part of a video of this song.')
  }
  try {
    const uploaded = await c.env.MEDIA.resumeMultipartUpload(key, uploadId).uploadPart(part, await driveRange(c.env, chunk.fileId, chunk.start, chunk.end))
    return c.json(uploaded)
  } catch (error) {
    return driveFail(c, error)
  }
}

driveRelay.post('/:id/instagram/drive-part', drivePart)
driveRelay.post('/:id/facebook/drive-part', drivePart)
