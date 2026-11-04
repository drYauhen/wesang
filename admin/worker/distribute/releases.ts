import { Hono, type Context } from 'hono'
import {
  instagramCollaborators,
  validateRelease,
  type ErrorResponse,
  type FieldErrors,
  type Release,
  type ReleaseTarget,
  type TargetStatus,
} from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { recordPost } from '../posts.ts'
import { driveStream } from '../drive/google-drive.ts'
import { mediaUrl } from '../media.ts'
import { facebookFetchFile, facebookUrl, facebookVideo, finishFacebookUpload, reelState, startFacebookUpload, uploadPhase } from './facebook.ts'
import { cleanTemp, containerStatus, createReelsContainer, publishContainer, setInstagramComments, tempPrefix } from './instagram.ts'
import { NotConnectedError } from './google.ts'
import { isTiktokUploadUrl, relayTiktokChunk, startTiktokUpload, tiktokPublishStatus } from './tiktok.ts'
import { addToYoutubePlaylist, startYoutubeUpload, youtubeVideoStatus } from './youtube-upload.ts'

// Releases: one video distributed to several platforms. Each platform is a target
// with its own status, so one can fail and be retried without the others.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

interface ReleaseRow {
  id: string
  title: string
  description: string
  tags: string
  item_id: string | null
  created_at: string
}

interface TargetRow {
  id: string
  release_id: string
  platform: string
  post_id: string | null
  status: TargetStatus
  options: string
  remote_id: string | null
  remote_url: string | null
  error: string | null
  updated_at: string
}

const toTarget = (row: TargetRow): ReleaseTarget => ({
  id: row.id,
  platform: row.platform,
  postId: row.post_id,
  status: row.status,
  options: JSON.parse(row.options) as ReleaseTarget['options'],
  remoteId: row.remote_id,
  remoteUrl: row.remote_url,
  error: row.error,
  updatedAt: row.updated_at,
})

const toRelease = (row: ReleaseRow, targets: TargetRow[]): Release => ({
  id: row.id,
  title: row.title,
  description: row.description,
  tags: JSON.parse(row.tags) as string[],
  itemId: row.item_id,
  createdAt: row.created_at,
  targets: targets.filter((target) => target.release_id === row.id).map(toTarget),
})

async function loadRelease(db: D1Database, id: string): Promise<Release | null> {
  const [releases, targets] = await db.batch<ReleaseRow | TargetRow>([
    db.prepare('SELECT * FROM releases WHERE id = ?').bind(id),
    db.prepare('SELECT * FROM release_targets WHERE release_id = ? ORDER BY platform').bind(id),
  ])
  const row = (releases.results as ReleaseRow[])[0]
  return row ? toRelease(row, targets.results as TargetRow[]) : null
}

async function setTarget(db: D1Database, releaseId: string, platform: string, patch: { status: TargetStatus; remoteId?: string; remoteUrl?: string; error?: string | null }) {
  await db
    .prepare(
      `UPDATE release_targets SET status = ?, remote_id = COALESCE(?, remote_id), remote_url = COALESCE(?, remote_url), error = ?, updated_at = ${NOW}
       WHERE release_id = ? AND platform = ?`,
    )
    .bind(patch.status, patch.remoteId ?? null, patch.remoteUrl ?? null, patch.error ?? null, releaseId, platform)
    .run()
  // The song's post on that platform follows.
  if (patch.status === 'done') await recordPost(db, releaseId, platform)
}

const fail = (c: Context<AdminEnv>, status: 404 | 409 | 412 | 422 | 502, error: string, fields?: FieldErrors) =>
  c.json<ErrorResponse>({ error, fields }, status)

/** Adds the public links of the finished targets to the release's song (a platform it already links to is kept). */
async function linkItem(db: D1Database, release: Release) {
  if (!release.itemId) return
  const links = release.targets.filter((target) => target.status === 'done' && target.remoteUrl)
  if (links.length === 0) return
  await db.batch(
    links.map((target) =>
      db
        .prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), release.itemId, target.platform, target.remoteUrl),
    ),
  )
}

/** A multipart upload into R2 under the release's temporary prefix: Instagram and Facebook fetch the file from there. */
async function startTemp(env: Env, releaseId: string, size: number, type: unknown) {
  const contentType = type === 'video/quicktime' ? 'video/quicktime' : 'video/mp4'
  await cleanTemp(env)
  const key = `${tempPrefix(releaseId)}${crypto.randomUUID()}.${contentType === 'video/quicktime' ? 'mov' : 'mp4'}`
  const upload = await env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType } })
  // R2: every part but the last has the same size, at least 5 MiB.
  const chunkSize = 10 * 1024 * 1024
  return { key, uploadId: upload.uploadId, chunkSize, chunkCount: Math.max(1, Math.ceil(size / chunkSize)) }
}

/** One part of a release's temporary file (request body). Query: key, uploadId, part (1-based). */
async function putTempPart(c: Context<AdminEnv>) {
  const { key = '', uploadId = '', part = '' } = c.req.query()
  if (!key.startsWith(tempPrefix(c.req.param('id') ?? ''))) return fail(c, 422, 'Not a file of this release.')
  const uploaded = await c.env.MEDIA.resumeMultipartUpload(key, uploadId).uploadPart(Number(part), await c.req.arrayBuffer())
  return c.json(uploaded)
}

export const releases = new Hono<AdminEnv>()

/** Latest releases; `?itemId=` → all releases of that song. */
releases.get('/', async (c) => {
  const db = c.env.DB
  const itemId = c.req.query('itemId')
  const pick = itemId
    ? db.prepare('SELECT * FROM releases WHERE item_id = ? ORDER BY created_at DESC').bind(itemId)
    : db.prepare('SELECT * FROM releases ORDER BY created_at DESC LIMIT 20')
  const pickTargets = itemId
    ? db.prepare('SELECT * FROM release_targets WHERE release_id IN (SELECT id FROM releases WHERE item_id = ?)').bind(itemId)
    : db.prepare('SELECT * FROM release_targets WHERE release_id IN (SELECT id FROM releases ORDER BY created_at DESC LIMIT 20)')
  const [rows, targets] = await db.batch<ReleaseRow | TargetRow>([pick, pickTargets])
  return c.json<{ releases: Release[] }>({
    releases: (rows.results as ReleaseRow[]).map((row) => toRelease(row, targets.results as TargetRow[])),
  })
})

/** Body: ReleaseInput. Creates the release and one pending target per platform. */
releases.post('/', async (c) => {
  const result = validateRelease(await c.req.json().catch(() => null))
  if (!result.ok) return fail(c, 422, 'Invalid input', result.errors)
  const input = result.value

  const db = c.env.DB
  const connected = new Set(
    (await db.prepare('SELECT platform FROM connections').all<{ platform: string }>()).results.map((row) => row.platform),
  )
  const missing = Object.keys(input.targets).filter((platform) => !connected.has(platform))
  if (missing.length > 0) return fail(c, 412, `Connect ${missing.join(', ')} in Settings first.`)
  if (!(await db.prepare(`SELECT 1 FROM items WHERE id = ? AND kind = 'song'`).bind(input.itemId).first())) {
    return fail(c, 422, 'This song does not exist (any more).')
  }

  const id = crypto.randomUUID()
  await db.batch([
    db
      .prepare('INSERT INTO releases (id, title, description, tags, item_id) VALUES (?, ?, ?, ?, ?)')
      .bind(id, input.title, input.description, JSON.stringify(input.tags), input.itemId),
    ...Object.entries(input.targets).map(([platform, options]) =>
      db
        .prepare(
          // The post must be the song's, on that platform; otherwise the upload makes a new post.
          `INSERT INTO release_targets (id, release_id, platform, options, post_id)
           VALUES (?, ?, ?, ?, (SELECT id FROM posts WHERE id = ? AND item_id = ? AND platform = ?))`,
        )
        .bind(crypto.randomUUID(), id, platform, JSON.stringify(options), input.posts?.[platform] ?? null, input.itemId, platform),
    ),
  ])
  // The We Sang item (if wanted) is created when the first platform reports the video.
  console.log(JSON.stringify({ message: 'Release created', id, platforms: Object.keys(input.targets), by: c.get('email') }))
  return c.json<{ release: Release }>({ release: (await loadRelease(db, id))! }, 201)
})

/** YouTube: open a resumable upload session. Body: { size, type }. Returns { uploadUrl } for the browser. */
releases.post('/:id/youtube/session', async (c) => {
  const id = c.req.param('id')
  const release = await loadRelease(c.env.DB, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'youtube')
  if (!release || !target) return fail(c, 404, 'No YouTube target in this release.')
  if (target.status === 'done') return fail(c, 409, 'Already uploaded to YouTube.')

  const { size, type } = ((await c.req.json().catch(() => null)) ?? {}) as { size?: unknown; type?: unknown }
  if (typeof size !== 'number' || size <= 0) return fail(c, 422, 'Expected { size, type } of the file.')

  try {
    const uploadUrl = await startYoutubeUpload(c.env, {
      title: release.title,
      description: release.description,
      tags: release.tags,
      options: target.options,
      size,
      type: typeof type === 'string' ? type : 'video/*',
      origin: new URL(c.req.url).origin,
    })
    await setTarget(c.env.DB, id, 'youtube', { status: 'uploading' })
    return c.json({ uploadUrl })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(c.env.DB, id, 'youtube', { status: 'failed', error: message })
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** TikTok: open an inbox upload. Body: { size }. Returns the upload URL and the chunk plan for the browser. */
releases.post('/:id/tiktok/session', async (c) => {
  const id = c.req.param('id')
  const release = await loadRelease(c.env.DB, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'tiktok')
  if (!release || !target) return fail(c, 404, 'No TikTok target in this release.')
  if (target.status === 'done') return fail(c, 409, 'Already sent to TikTok.')

  const { size } = ((await c.req.json().catch(() => null)) ?? {}) as { size?: unknown }
  if (typeof size !== 'number' || size <= 0) return fail(c, 422, 'Expected { size } of the file.')

  try {
    const upload = await startTiktokUpload(c.env, size)
    await setTarget(c.env.DB, id, 'tiktok', { status: 'uploading', remoteId: upload.publishId })
    return c.json(upload)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(c.env.DB, id, 'tiktok', { status: 'failed', error: message })
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** TikTok: relays one chunk (request body) to the upload URL in `x-upload-url`. Answers TikTok's status (206 / 201). */
releases.put('/:id/tiktok/chunk', async (c) => {
  const uploadUrl = c.req.header('x-upload-url') ?? ''
  if (!isTiktokUploadUrl(uploadUrl)) return fail(c, 422, 'Not a TikTok upload URL.')
  return relayTiktokChunk(uploadUrl, c.req.raw)
})

/** TikTok: where the upload is now. Marks the target done once the draft reached the inbox. */
releases.post('/:id/tiktok/status', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const target = (await loadRelease(db, id))?.targets.find((candidate) => candidate.platform === 'tiktok')
  if (!target?.remoteId) return fail(c, 404, 'No TikTok upload in this release.')

  try {
    const { status, fail_reason } = await tiktokPublishStatus(c.env, target.remoteId)
    if (status === 'FAILED') await setTarget(db, id, 'tiktok', { status: 'failed', error: `TikTok: ${fail_reason ?? 'failed'}` })
    else if (status === 'SEND_TO_USER_INBOX' || status === 'PUBLISH_COMPLETE') {
      await setTarget(db, id, 'tiktok', { status: 'done' })
      console.log(JSON.stringify({ message: 'Distributed', id, platform: 'tiktok', remoteId: target.remoteId, upload: status, by: c.get('email') }))
    } else await setTarget(db, id, 'tiktok', { status: 'processing' })
    return c.json({ status, failReason: fail_reason ?? null })
  } catch (error) {
    return fail(c, 502, error instanceof Error ? error.message : String(error))
  }
})

/** Facebook, step 1: open a Reel upload on the Page and an R2 upload for the file. Body: { size, type }. Returns the part plan. */
releases.post('/:id/facebook/session', async (c) => {
  const id = c.req.param('id')
  const release = await loadRelease(c.env.DB, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'facebook')
  if (!release || !target) return fail(c, 404, 'No Facebook target in this release.')
  if (target.status === 'done') return fail(c, 409, 'Already sent to Facebook.')

  const { size, type } = ((await c.req.json().catch(() => null)) ?? {}) as { size?: unknown; type?: unknown }
  if (typeof size !== 'number' || size <= 0) return fail(c, 422, 'Expected { size, type } of the file.')

  try {
    const videoId = await startFacebookUpload(c.env)
    await setTarget(c.env.DB, id, 'facebook', { status: 'uploading', remoteId: videoId })
    return c.json(await startTemp(c.env, id, size, type))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(c.env.DB, id, 'facebook', { status: 'failed', error: message })
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** Facebook, step 2: one part of the temporary file (request body). Query: key, uploadId, part (1-based). */
releases.put('/:id/facebook/part', (c) => putTempPart(c))

/** Facebook, step 3: finish the R2 file and let Facebook fetch it. Body: { key, uploadId, parts }. */
releases.post('/:id/facebook/transfer', async (c) => {
  const id = c.req.param('id')
  const target = (await loadRelease(c.env.DB, id))?.targets.find((candidate) => candidate.platform === 'facebook')
  if (!target?.remoteId) return fail(c, 404, 'No Facebook upload in this release.')
  const { key, uploadId, parts } = ((await c.req.json().catch(() => null)) ?? {}) as { key?: string; uploadId?: string; parts?: R2UploadedPart[] }
  if (!key?.startsWith(tempPrefix(id)) || !uploadId || !Array.isArray(parts)) return fail(c, 422, 'Expected { key, uploadId, parts }.')
  try {
    await c.env.MEDIA.resumeMultipartUpload(key, uploadId).complete(parts)
    await facebookFetchFile(c.env, target.remoteId, `${c.env.PUBLIC_ORIGIN}${mediaUrl(key)}`)
    return c.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(c.env.DB, id, 'facebook', { status: 'failed', error: message })
    await cleanTemp(c.env, id)
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/**
 * Facebook, step 4 (polled): once Facebook has the whole file, finish the upload
 * (draft, schedule or public) and delete the temporary file; done once the Reel is
 * a draft, scheduled or public on the Page.
 */
releases.post('/:id/facebook/status', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const release = await loadRelease(db, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'facebook')
  if (!release || !target?.remoteId) return fail(c, 404, 'No Facebook upload in this release.')
  if (target.status === 'done') return c.json({ state: target.options.state ?? 'draft', url: target.remoteUrl })

  try {
    const video = await facebookVideo(c.env, target.remoteId)
    if (!video) throw new Error('Facebook does not know this video (any more).')
    if (target.status === 'uploading') {
      const phase = uploadPhase(video)
      if (phase === 'error') throw new Error(`Facebook could not fetch the file (${JSON.stringify(video.status?.uploading_phase).slice(0, 200)}).`)
      if (phase !== 'complete' && phase !== 'completed') return c.json({ state: 'uploading' })
      const { options } = target
      await finishFacebookUpload(c.env, target.remoteId, {
        description: release.description,
        state: options.state === 'scheduled' || options.state === 'published' ? options.state : 'draft',
        publishAt: typeof options.publishAt === 'string' ? options.publishAt : null,
        aiGenerated: options.aiGenerated !== false,
      })
      await setTarget(db, id, 'facebook', { status: 'processing' })
      await cleanTemp(c.env, id)
      return c.json({ state: 'processing' })
    }
    const { state, reason } = reelState(video)
    if (state === 'processing') return c.json({ state })
    if (state === 'failed') throw new Error(`Facebook could not process the video (${reason ?? 'error'}).`)
    // Only a public Reel has a link to give the song.
    const url = state === 'published' ? facebookUrl(video) : undefined
    await setTarget(db, id, 'facebook', { status: 'done', remoteUrl: url })
    if (url) await linkItem(db, (await loadRelease(db, id))!)
    console.log(JSON.stringify({ message: 'Distributed', id, platform: 'facebook', remoteId: target.remoteId, state, by: c.get('email') }))
    return c.json({ state, url: url ?? null })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(db, id, 'facebook', { status: 'failed', error: message })
    await cleanTemp(c.env, id)
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** Instagram, step 1: start a multipart upload to R2. Body: { size, type }. Returns the part plan. */
releases.post('/:id/instagram/upload', async (c) => {
  const id = c.req.param('id')
  const release = await loadRelease(c.env.DB, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'instagram')
  if (!release || !target) return fail(c, 404, 'No Instagram target in this release.')
  if (target.status === 'done') return fail(c, 409, 'Already published on Instagram.')

  const { size, type } = ((await c.req.json().catch(() => null)) ?? {}) as { size?: unknown; type?: unknown }
  if (typeof size !== 'number' || size <= 0) return fail(c, 422, 'Expected { size, type } of the file.')
  const plan = await startTemp(c.env, id, size, type)
  await setTarget(c.env.DB, id, 'instagram', { status: 'uploading' })
  return c.json(plan)
})

/** Instagram, step 2: one part (request body). Query: key, uploadId, part (1-based). */
releases.put('/:id/instagram/part', (c) => putTempPart(c))

/** Instagram takes a cover of at most 8 MB, JPEG (the library makes them so: _WeSang/docs/images.md). */
const COVER_MAX_BYTES = 8 * 1024 * 1024

/**
 * The post's video cover, copied from Drive to the release's temporary files (a platform fetches it by URL, as the
 * video); null when the post has none. Thrown when the chosen picture is no longer one of its video's covers, or does
 * not suit (the publish stops: it never goes out silently without the cover asked for).
 */
async function tempCover(env: Env, releaseId: string, postId: string | null): Promise<string | null> {
  if (!postId) return null
  const post = await env.DB.prepare('SELECT item_id, video_file_id, cover_file_id FROM posts WHERE id = ?').bind(postId).first<{ item_id: string; video_file_id: string | null; cover_file_id: string | null }>()
  if (!post?.cover_file_id) return null
  const cover = await env.DB
    .prepare('SELECT file_id, name, mime_type FROM song_video_covers WHERE item_id = ? AND video_file_id = ? AND file_id = ?')
    .bind(post.item_id, post.video_file_id, post.cover_file_id)
    .first<{ file_id: string; name: string; mime_type: string }>()
  if (!cover) throw new Error('The chosen cover is no longer one of the video’s covers: pick another, or none (We Sang tab → Videos → Edit files…).')
  if (cover.mime_type !== 'image/jpeg') throw new Error(`The cover “${cover.name}” is not a JPEG: Instagram takes JPEG only.`)
  const res = await driveStream(env, cover.file_id, null, 'GET')
  if (!res.ok) throw new Error(`Google Drive answered ${res.status} for the cover “${cover.name}”.`)
  const bytes = await res.arrayBuffer()
  if (bytes.byteLength > COVER_MAX_BYTES) throw new Error(`The cover “${cover.name}” is larger than 8 MB: Instagram refuses it.`)
  const key = `${tempPrefix(releaseId)}cover-${crypto.randomUUID()}.jpg`
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: 'image/jpeg' } })
  return `${env.PUBLIC_ORIGIN}${mediaUrl(key)}`
}

/** Instagram, step 3: finish the R2 upload and hand its public URL to Instagram (with the post's cover, if any). Body: { key, uploadId, parts }. */
releases.post('/:id/instagram/container', async (c) => {
  const id = c.req.param('id')
  const release = await loadRelease(c.env.DB, id)
  const target = release?.targets.find((candidate) => candidate.platform === 'instagram')
  if (!release || !target) return fail(c, 404, 'No Instagram target in this release.')
  const { key, uploadId, parts } = ((await c.req.json().catch(() => null)) ?? {}) as { key?: string; uploadId?: string; parts?: R2UploadedPart[] }
  if (!key?.startsWith(tempPrefix(id)) || !uploadId || !Array.isArray(parts)) return fail(c, 422, 'Expected { key, uploadId, parts }.')

  try {
    await c.env.MEDIA.resumeMultipartUpload(key, uploadId).complete(parts)
    const { options } = target
    const song = release.itemId ? await c.env.DB.prepare('SELECT title FROM items WHERE id = ?').bind(release.itemId).first<{ title: string }>() : null
    const audioName = typeof options.audioName === 'string' && options.audioName.trim() ? options.audioName.trim() : (song?.title ?? '')
    const containerId = await createReelsContainer(c.env, {
      videoUrl: `${c.env.PUBLIC_ORIGIN}${mediaUrl(key)}`,
      caption: release.description,
      shareToFeed: options.shareToFeed !== false,
      aiGenerated: options.aiGenerated !== false,
      audioName,
      coverAtSeconds: typeof options.coverAt === 'string' && options.coverAt ? Number(options.coverAt) : null,
      coverUrl: await tempCover(c.env, id, target.postId),
      collaborators: instagramCollaborators(options.collaborators),
      trial: options.trial === 'manual' || options.trial === 'performance' ? options.trial : 'off',
    })
    await setTarget(c.env.DB, id, 'instagram', { status: 'processing', remoteId: containerId })
    return c.json({ containerId })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(c.env.DB, id, 'instagram', { status: 'failed', error: message })
    await cleanTemp(c.env, id)
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** Instagram, step 4 (polled): publish once Instagram has processed the video, then link it from the song. */
releases.post('/:id/instagram/status', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const target = (await loadRelease(db, id))?.targets.find((candidate) => candidate.platform === 'instagram')
  if (!target?.remoteId) return fail(c, 404, 'No Instagram upload in this release.')
  if (target.status === 'done') return c.json({ status: 'PUBLISHED', url: target.remoteUrl })

  try {
    const { status_code: status, status: detail } = await containerStatus(c.env, target.remoteId)
    if (status === 'IN_PROGRESS') return c.json({ status })
    if (status !== 'FINISHED') throw new Error(`Instagram could not process the video (${detail ?? status}).`)

    const { mediaId, permalink } = await publishContainer(c.env, target.remoteId)
    await setTarget(db, id, 'instagram', { status: 'done', remoteId: mediaId, remoteUrl: permalink ?? undefined })
    // Comments can only be switched off once the Reel exists; the Reel is out either way.
    if (target.options.commentsEnabled === false) {
      await setInstagramComments(c.env, mediaId, false).catch((error: unknown) =>
        console.log(JSON.stringify({ message: 'Instagram comments not switched off', id, mediaId, error: error instanceof Error ? error.message : String(error) })),
      )
    }
    await cleanTemp(c.env, id)
    await linkItem(db, (await loadRelease(db, id))!)
    console.log(JSON.stringify({ message: 'Distributed', id, platform: 'instagram', remoteId: mediaId, by: c.get('email') }))
    return c.json({ status: 'PUBLISHED', url: permalink })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await setTarget(db, id, 'instagram', { status: 'failed', error: message })
    await cleanTemp(c.env, id)
    return fail(c, error instanceof NotConnectedError ? 412 : 502, message)
  }
})

/** The browser finished (or failed) a platform upload. Body: { remoteId } or { error }. */
releases.post('/:id/:platform/result', async (c) => {
  const { id, platform } = c.req.param()
  const db = c.env.DB
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { remoteId?: unknown; error?: unknown }

  if (typeof body.error === 'string') {
    await setTarget(db, id, platform, { status: 'failed', error: body.error.slice(0, 500) })
    return c.json<{ release: Release }>({ release: (await loadRelease(db, id))! })
  }
  if (typeof body.remoteId !== 'string' || platform !== 'youtube') return fail(c, 422, 'Expected { remoteId } or { error }.')

  // Trust but verify: the video exists on the connected channel.
  const status = await youtubeVideoStatus(c.env, body.remoteId).catch(() => null)
  if (!status) {
    await setTarget(db, id, platform, { status: 'failed', error: 'YouTube does not know this video.' })
    return fail(c, 502, 'YouTube does not know this video.')
  }
  await setTarget(db, id, platform, {
    status: 'done',
    remoteId: body.remoteId,
    remoteUrl: `https://www.youtube.com/watch?v=${body.remoteId}`,
  })

  await linkItem(db, (await loadRelease(db, id))!)
  const release = (await loadRelease(db, id))!
  console.log(JSON.stringify({ message: 'Distributed', id, platform, remoteId: body.remoteId, upload: status.uploadStatus, by: c.get('email') }))

  // The video is out either way; a playlist that failed is only reported.
  const playlistId = release.targets.find((target) => target.platform === 'youtube')?.options.playlistId
  let warning: string | undefined
  if (typeof playlistId === 'string' && playlistId) {
    warning = await addToYoutubePlaylist(c.env, playlistId, body.remoteId).then(
      () => undefined,
      (error: unknown) => `Uploaded, but not added to the playlist: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  return c.json<{ release: Release; warning?: string }>({ release, warning })
})
