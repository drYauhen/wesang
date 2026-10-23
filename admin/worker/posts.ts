import { Hono } from 'hono'
import {
  checkOptions,
  distributionPlatform,
  validatePostInput,
  youtubeVideoId,
  type ErrorResponse,
  type OptionValues,
  type Post,
  type PostStatus,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { describe } from './distribute/describe.ts'
import { NotConnectedError } from './distribute/google.ts'
import { updateYoutubeVideo, youtubeOptions, youtubeVideo } from './distribute/youtube-upload.ts'

// Posts: a song on one platform (its own text, options and state). The song
// editor shows one tab per post. A published post on a platform whose posts
// cannot be edited through the API stays read-only.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

interface PostRow {
  id: string
  item_id: string
  platform: string
  title: string
  description: string
  tags: string
  options: string
  status: PostStatus
  remote_id: string | null
  remote_url: string | null
  published_at: string | null
  updated_at: string
}

const toPost = (row: PostRow): Post => ({
  id: row.id,
  itemId: row.item_id,
  platform: row.platform,
  title: row.title,
  description: row.description,
  tags: JSON.parse(row.tags) as string[],
  options: JSON.parse(row.options) as Post['options'],
  status: row.status,
  remoteId: row.remote_id,
  remoteUrl: row.remote_url,
  publishedAt: row.published_at,
  updatedAt: row.updated_at,
})

async function loadPost(db: D1Database, itemId: string, platform: string) {
  const row = await db.prepare('SELECT * FROM posts WHERE item_id = ? AND platform = ?').bind(itemId, platform).first<PostRow>()
  return row ? toPost(row) : null
}

/**
 * A release target finished: its song's post on that platform takes the
 * release's text and options, and becomes sent (TikTok inbox) or published.
 */
export async function recordPost(db: D1Database, releaseId: string, platform: string) {
  await db
    .prepare(
      `INSERT INTO posts (id, item_id, platform, title, description, tags, options, status, remote_id, remote_url, published_at)
       SELECT ?, r.item_id, t.platform, r.title, r.description, r.tags, t.options,
              CASE t.platform WHEN 'tiktok' THEN 'sent' ELSE 'published' END, t.remote_id, t.remote_url, ${NOW}
       FROM release_targets t JOIN releases r ON r.id = t.release_id
       WHERE t.release_id = ? AND t.platform = ? AND r.item_id IS NOT NULL
       ON CONFLICT (item_id, platform) DO UPDATE SET
         status = excluded.status, remote_id = excluded.remote_id, remote_url = excluded.remote_url,
         options = excluded.options, published_at = excluded.published_at, updated_at = ${NOW}`,
    )
    .bind(crypto.randomUUID(), releaseId, platform)
    .run()
}

const fail = (status: 404 | 409 | 412 | 422 | 501 | 502, error: string, fields?: Record<string, string>) =>
  Response.json({ error, fields } satisfies ErrorResponse, { status })

async function isSong(db: D1Database, id: string) {
  return Boolean(await db.prepare(`SELECT 1 FROM items WHERE id = ? AND kind = 'song'`).bind(id).first())
}

export const posts = new Hono<AdminEnv>()

posts.get('/:id/posts', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM posts WHERE item_id = ?').bind(c.req.param('id')).all<PostRow>()
  return c.json<{ posts: Post[] }>({ posts: results.map(toPost) })
})

/**
 * Body: PostInput (saves a draft's text and options), or { remoteUrl } for a
 * sent post (a TikTok draft posted in the app: its public link).
 */
posts.put('/:id/posts/:platform', async (c) => {
  const { id, platform } = c.req.param()
  const db = c.env.DB
  const spec = distributionPlatform(platform)
  if (!spec || spec.status !== 'available') return fail(422, 'Unknown platform.')
  if (!(await isSong(db, id))) return fail(404, 'No such song.')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const existing = await loadPost(db, id, platform)

  if (typeof body.remoteUrl === 'string') {
    if (existing?.status !== 'sent') return fail(409, 'Only a post sent to the platform takes a link.')
    let url: URL
    try {
      url = new URL(body.remoteUrl.trim())
    } catch {
      return fail(422, 'Invalid input', { remoteUrl: 'Paste the full link, starting with https://' })
    }
    await db.batch([
      db
        .prepare(`UPDATE posts SET status = 'published', remote_url = ?, published_at = ${NOW}, updated_at = ${NOW} WHERE id = ?`)
        .bind(url.toString(), existing.id),
      db.prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), id, platform, url.toString()),
    ])
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, platform))! })
  }

  if (existing && existing.status !== 'draft') {
    return fail(409, spec.editableAfterPublish ? `Published on ${spec.label}: use Update instead.` : `Published on ${spec.label}: it cannot be changed any more.`)
  }
  const result = validatePostInput(platform, body)
  if (!result.ok) return fail(422, 'Invalid input', result.errors as Record<string, string>)
  const { title, description, tags, options } = result.value
  await db
    .prepare(
      `INSERT INTO posts (id, item_id, platform, title, description, tags, options) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (item_id, platform) DO UPDATE SET title = excluded.title, description = excluded.description,
         tags = excluded.tags, options = excluded.options, updated_at = ${NOW}`,
    )
    .bind(crypto.randomUUID(), id, platform, title, description, JSON.stringify(tags), JSON.stringify(options))
    .run()
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, platform))! })
})

/** The platform's id of a published post (older posts only kept the link). */
const remoteVideoId = (post: Post) => post.remoteId ?? (post.remoteUrl ? youtubeVideoId(post.remoteUrl) : null)

const upstreamFail = (error: unknown) =>
  fail(error instanceof NotConnectedError ? 412 : 502, error instanceof Error ? error.message : String(error))

/** A published post as the platform has it now: { title, description, tags, options } (YouTube only so far). */
posts.get('/:id/posts/:platform/remote', async (c) => {
  const { id, platform } = c.req.param()
  const post = await loadPost(c.env.DB, id, platform)
  if (!post || post.status !== 'published') return fail(404, 'No published post here.')
  if (platform !== 'youtube') return fail(501, 'Reading back is only built for YouTube.')
  const videoId = remoteVideoId(post)
  if (!videoId) return fail(422, 'This post has no YouTube video id.')
  try {
    const video = await youtubeVideo(c.env, videoId)
    if (!video) return fail(404, 'YouTube does not know this video (any more).')
    return c.json({
      title: video.snippet.title,
      description: video.snippet.description,
      tags: video.snippet.tags ?? [],
      options: youtubeOptions(video) as OptionValues,
    })
  } catch (error) {
    return upstreamFail(error)
  }
})

/** Body: PostInput. Changes the published post on the platform, then keeps the new text here. */
posts.post('/:id/posts/:platform/update', async (c) => {
  const { id, platform } = c.req.param()
  const db = c.env.DB
  const spec = distributionPlatform(platform)
  const post = await loadPost(db, id, platform)
  if (!spec || !post || post.status !== 'published') return fail(404, 'No published post here.')
  if (!spec.editableAfterPublish) return fail(409, `Published on ${spec.label}: it cannot be changed any more.`)
  if (platform !== 'youtube') return fail(501, `Updating on ${spec.label} is not built yet.`)
  const videoId = remoteVideoId(post)
  if (!videoId) return fail(422, 'This post has no YouTube video id.')

  const body = await c.req.json().catch(() => null)
  const result = validatePostInput(platform, body)
  const errors: Record<string, string> = result.ok ? {} : (result.errors as Record<string, string>)
  // Strict now: the platform gets these values.
  const options = checkOptions(spec, (body as { options?: unknown } | null)?.options, `targets.${platform}`, errors)
  if (result.ok && spec.text.title && !result.value.title) errors.title = 'Title is required.'
  if (!result.ok || Object.keys(errors).length > 0) return fail(422, 'Invalid input', errors)
  const { title, description, tags } = result.value

  try {
    await updateYoutubeVideo(c.env, videoId, {
      title,
      description: await describe(db, { itemId: id, title, body: description, platform }),
      tags,
      options,
    })
  } catch (error) {
    return upstreamFail(error)
  }
  await db
    .prepare(`UPDATE posts SET title = ?, description = ?, tags = ?, options = ?, remote_id = ?, updated_at = ${NOW} WHERE id = ?`)
    .bind(title, description, JSON.stringify(tags), JSON.stringify(options), videoId, post.id)
    .run()
  console.log(JSON.stringify({ message: 'Post updated', item: id, platform, videoId, by: c.get('email') }))
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, platform))! })
})

/** Removes a draft (a post that never left). */
posts.delete('/:id/posts/:platform', async (c) => {
  const { id, platform } = c.req.param()
  const post = await loadPost(c.env.DB, id, platform)
  if (!post) return fail(404, 'No such post.')
  if (post.status !== 'draft') return fail(409, 'Only a draft can be removed.')
  await c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run()
  return c.body(null, 204)
})
