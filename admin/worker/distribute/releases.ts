import { Hono, type Context } from 'hono'
import {
  validateItemInput,
  validateRelease,
  type ErrorResponse,
  type FieldErrors,
  type Release,
  type ReleaseTarget,
  type TargetStatus,
} from '@wesang/shared'
import type { AccessVariables } from '../access.ts'
import { createItem } from '../items.ts'
import { NotConnectedError } from './google.ts'
import { isTiktokUploadUrl, relayTiktokChunk, startTiktokUpload, tiktokPublishStatus } from './tiktok.ts'
import { startYoutubeUpload, youtubeVideoStatus } from './youtube-upload.ts'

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
}

const fail = (c: Context<AdminEnv>, status: 404 | 409 | 412 | 422 | 502, error: string, fields?: FieldErrors) =>
  c.json<ErrorResponse>({ error, fields }, status)

/** Creates the We Sang item for a release once a platform has the video (hidden, links to every finished target). */
async function linkItem(db: D1Database, release: Release): Promise<string | null> {
  const links = release.targets
    .filter((target) => target.status === 'done' && target.remoteUrl)
    .map((target) => ({ platform: target.platform, url: target.remoteUrl!, sortOrder: null }))
  if (links.length === 0) return release.itemId

  if (release.itemId) {
    // Add new platform links to the existing item.
    for (const link of links) {
      await db
        .prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), release.itemId, link.platform, link.url)
        .run()
    }
    return release.itemId
  }

  const input = validateItemInput({
    kind: 'clip',
    isPublished: false,
    title: release.title,
    description: release.description || null,
    publishedAt: new Date().toISOString().slice(0, 10),
    tags: release.tags,
    links,
  })
  if (!input.ok) return null
  const itemId = await createItem(db, input.value)
  await db.prepare('UPDATE releases SET item_id = ? WHERE id = ?').bind(itemId, release.id).run()
  return itemId
}

export const releases = new Hono<AdminEnv>()

releases.get('/', async (c) => {
  const db = c.env.DB
  const [rows, targets] = await db.batch<ReleaseRow | TargetRow>([
    db.prepare('SELECT * FROM releases ORDER BY created_at DESC LIMIT 20'),
    db.prepare('SELECT * FROM release_targets WHERE release_id IN (SELECT id FROM releases ORDER BY created_at DESC LIMIT 20)'),
  ])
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

  const id = crypto.randomUUID()
  await db.batch([
    db
      .prepare('INSERT INTO releases (id, title, description, tags) VALUES (?, ?, ?, ?)')
      .bind(id, input.title, input.description, JSON.stringify(input.tags)),
    ...Object.entries(input.targets).map(([platform, options]) =>
      db
        .prepare('INSERT INTO release_targets (id, release_id, platform, options) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), id, platform, JSON.stringify(options)),
    ),
  ])
  // The We Sang item (if wanted) is created when the first platform reports the video.
  console.log(JSON.stringify({ message: 'Release created', id, platforms: Object.keys(input.targets), by: c.get('email') }))
  return c.json<{ release: Release; createItem: boolean }>({ release: (await loadRelease(db, id))!, createItem: input.createItem }, 201)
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

/** The browser finished (or failed) a platform upload. Body: { remoteId } or { error }. */
releases.post('/:id/:platform/result', async (c) => {
  const { id, platform } = c.req.param()
  const db = c.env.DB
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { remoteId?: unknown; error?: unknown; createItem?: unknown }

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

  let release = (await loadRelease(db, id))!
  if (body.createItem === true) {
    await linkItem(db, release)
    release = (await loadRelease(db, id))!
  }
  console.log(JSON.stringify({ message: 'Distributed', id, platform, remoteId: body.remoteId, upload: status.uploadStatus, by: c.get('email') }))
  return c.json<{ release: Release }>({ release })
})
