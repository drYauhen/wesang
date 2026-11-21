import { Hono } from 'hono'
import { COMMENT_API_PLATFORMS, COMMENT_MAX_CHARS, commentLimit, youtubeVideoId, type ErrorResponse, type PostCommentState } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { connectedAccount } from './distribute/accounts.ts'
import { facebookOwnComment, postFacebookComment } from './distribute/facebook.ts'
import { NotConnectedError, youtubeAccessToken } from './distribute/google.ts'
import { instagramOwnComment, postInstagramComment } from './distribute/instagram.ts'

// A post's first comment (docs/publishing.md → Comments): chosen from the song's, posted and pinned by Eugene (pinning
// has no API anywhere) or posted by the app on YouTube, Instagram and Facebook. The app knows it is there when it posted
// it, found the account's own comment under the post (the daily pass, findComments), or Eugene marked it by hand.

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
const API = 'https://www.googleapis.com/youtube/v3'

/** Posts asked about per run: each one subrequest (and 1 YouTube quota unit). */
const FINDS_PER_RUN = 15

interface CommentRow {
  id: string
  item_id: string
  platform: string
  status: string
  remote_id: string | null
  remote_url: string | null
  comment: string | null
  comment_at: string | null
}

/** The post's id on its platform (a YouTube video id may come from its link). */
const remoteIdOf = (row: CommentRow) => row.remote_id ?? (row.platform === 'youtube' && row.remote_url ? youtubeVideoId(row.remote_url) : null)

interface FoundComment {
  id: string
  text: string
  at: string
}

/** Asks platforms for the account's own comment under a post; connections are looked up once per run. */
function commentFinder(env: Env) {
  const accounts = new Map<string, Promise<{ id: string | null; name: string | null } | null>>()
  const account = (platform: string) => {
    if (!accounts.has(platform)) accounts.set(platform, connectedAccount(env, platform))
    return accounts.get(platform)!
  }
  let youtubeToken: Promise<string> | null = null
  return async (platform: string, remoteId: string): Promise<FoundComment | null> => {
    const connected = await account(platform)
    if (!connected?.id) throw new NotConnectedError(`${platform} is not connected.`)
    if (platform === 'youtube') {
      youtubeToken ??= youtubeAccessToken(env).then((tokens) => tokens.accessToken)
      return channelComment(await youtubeToken, remoteId, connected.id)
    }
    if (platform === 'instagram') return instagramOwnComment(env, remoteId, connected.name)
    if (platform === 'facebook') return facebookOwnComment(env, remoteId)
    return null
  }
}

async function youtubeCall<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' } })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string; errors?: Array<{ reason?: string }> } } | null
    const reason = body?.error?.errors?.[0]?.reason
    if (reason === 'commentsDisabled') throw new Error('Comments are off for this video (made for kids, or turned off in Studio).')
    throw new Error(body?.error?.message ?? `YouTube: HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

interface ThreadItem {
  id: string
  snippet: { topLevelComment: { id: string; snippet: { authorChannelId?: { value?: string }; textOriginal?: string; textDisplay?: string; publishedAt?: string } } }
}

/** The channel's own top-level comment under a video, the newest (1 unit); null = none. */
async function channelComment(token: string, videoId: string, channelId: string) {
  const data = await youtubeCall<{ items?: ThreadItem[] }>(token, `commentThreads?part=snippet&videoId=${encodeURIComponent(videoId)}&maxResults=100&order=time&textFormat=plainText`)
  const own = (data.items ?? []).find((item) => item.snippet.topLevelComment.snippet.authorChannelId?.value === channelId)
  if (!own) return null
  const top = own.snippet.topLevelComment.snippet
  return { id: own.id, text: top.textOriginal ?? top.textDisplay ?? '', at: top.publishedAt ?? new Date().toISOString() }
}

/**
 * The daily pass (queue job `comments`): public posts the app knows no comment of (YouTube, Instagram, Facebook) are
 * asked whether the account commented under them; one found becomes the post's (and its text the post's comment when
 * none was chosen). A platform not connected or not allowing it is skipped; its first error is reported.
 */
export async function findComments(env: Env): Promise<{ asked: number; found: number; error: string | null }> {
  const db = env.DB
  const result = { asked: 0, found: 0, error: null as string | null }
  const platforms = COMMENT_API_PLATFORMS.map(() => '?').join(', ')
  const { results } = await db
    .prepare(
      `SELECT id, item_id, platform, status, remote_id, remote_url, comment, comment_at FROM posts
       WHERE platform IN (${platforms}) AND status = 'published' AND visibility = 'public' AND comment_at IS NULL
       ORDER BY published_at DESC LIMIT ?`,
    )
    .bind(...COMMENT_API_PLATFORMS, FINDS_PER_RUN)
    .all<CommentRow>()
  const find = commentFinder(env)
  const failed = new Set<string>()
  for (const row of results) {
    const remoteId = remoteIdOf(row)
    if (!remoteId || failed.has(row.platform)) continue
    result.asked++
    try {
      const found = await find(row.platform, remoteId)
      if (!found) continue
      await db
        .prepare(`UPDATE posts SET comment_id = ?, comment_at = ?, comment_by = 'found', comment = COALESCE(comment, ?) WHERE id = ?`)
        .bind(found.id, new Date(found.at).toISOString(), found.text, row.id)
        .run()
      result.found++
    } catch (error) {
      // Not connected or not allowed: the platform's other posts would fail the same way.
      if (error instanceof NotConnectedError) failed.add(row.platform)
      result.error ??= `${row.platform}: ${error instanceof Error ? error.message : String(error)}`
    }
  }
  return result
}

export const postComments = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

const fail = (c: { json: (body: ErrorResponse, status: 404 | 409 | 412 | 422 | 502) => Response }, status: 404 | 409 | 412 | 422 | 502, error: string, fields?: Record<string, string>) =>
  c.json({ error, ...(fields ? { fields } : {}) }, status)

async function loadRow(db: D1Database, itemId: string, postId: string) {
  return db.prepare('SELECT id, item_id, platform, status, remote_id, remote_url, comment, comment_at FROM posts WHERE item_id = ? AND id = ?').bind(itemId, postId).first<CommentRow>()
}

async function answer(db: D1Database, postId: string) {
  const row = await db.prepare('SELECT comment, comment_id, comment_at, comment_by FROM posts WHERE id = ?').bind(postId).first<{ comment: string | null; comment_id: string | null; comment_at: string | null; comment_by: string | null }>()
  return {
    comment: row?.comment ?? null,
    commentState: row?.comment_at ? ({ id: row.comment_id, at: row.comment_at, by: (row.comment_by ?? 'hand') as PostCommentState['by'] } satisfies PostCommentState) : null,
  }
}

/** Body: { comment: string | null } — the post's comment as chosen (and edited) for it. */
postComments.put('/:id/posts/:postId/comment', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const row = await loadRow(db, id, postId)
  if (!row) return fail(c, 404, 'No such post.')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { comment?: unknown }
  const text = typeof body.comment === 'string' ? body.comment.trim() : ''
  if (body.comment !== null && typeof body.comment !== 'string') return fail(c, 422, 'Expected { comment }.')
  const limit = Math.min(COMMENT_MAX_CHARS, commentLimit(row.platform) ?? COMMENT_MAX_CHARS)
  if (text.length > limit) return fail(c, 422, 'Too long.', { comment: `At most ${limit} characters here.` })
  await db.prepare(`UPDATE posts SET comment = ?, updated_at = ${NOW} WHERE id = ?`).bind(text || null, postId).run()
  return c.json(await answer(db, postId))
})

/** Body: { posted: boolean } — Eugene posted the comment by hand (or takes the mark back: the app forgets it). */
postComments.post('/:id/posts/:postId/comment/posted', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const row = await loadRow(db, id, postId)
  if (!row) return fail(c, 404, 'No such post.')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { posted?: unknown }
  if (body.posted === true) await db.prepare(`UPDATE posts SET comment_id = NULL, comment_at = ${NOW}, comment_by = 'hand' WHERE id = ?`).bind(postId).run()
  else await db.prepare('UPDATE posts SET comment_id = NULL, comment_at = NULL, comment_by = NULL WHERE id = ?').bind(postId).run()
  console.log(JSON.stringify({ message: body.posted === true ? 'Comment marked posted' : 'Comment mark removed', post: postId, by: c.get('email') }))
  return c.json(await answer(db, postId))
})

/** Posts the post's comment on the platform (YouTube: commentThreads.insert, 50 units; Instagram, Facebook: Graph). Pinning stays Eugene's. */
postComments.post('/:id/posts/:postId/comment/send', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const row = await loadRow(db, id, postId)
  if (!row) return fail(c, 404, 'No such post.')
  if (!COMMENT_API_PLATFORMS.includes(row.platform)) return fail(c, 422, 'This platform takes comments by hand only: copy it, post it there, then mark it posted.')
  if (row.status !== 'published') return fail(c, 409, 'The post is not out yet.')
  if (!row.comment) return fail(c, 422, 'Choose the comment first.')
  if (row.comment_at) return fail(c, 409, 'The comment is already there.')
  const remoteId = remoteIdOf(row)
  if (!remoteId) return fail(c, 422, 'This post has no id on the platform.')
  try {
    let posted: { id: string; at: string }
    if (row.platform === 'youtube') {
      const { accessToken } = await youtubeAccessToken(c.env)
      const thread = await youtubeCall<{ id: string; snippet?: { topLevelComment?: { snippet?: { publishedAt?: string } } } }>(accessToken, 'commentThreads?part=snippet', {
        method: 'POST',
        body: JSON.stringify({ snippet: { videoId: remoteId, topLevelComment: { snippet: { textOriginal: row.comment } } } }),
      })
      posted = { id: thread.id, at: thread.snippet?.topLevelComment?.snippet?.publishedAt ?? new Date().toISOString() }
    } else {
      const commentId = row.platform === 'instagram' ? await postInstagramComment(c.env, remoteId, row.comment) : await postFacebookComment(c.env, remoteId, row.comment)
      posted = { id: commentId, at: new Date().toISOString() }
    }
    await db.prepare(`UPDATE posts SET comment_id = ?, comment_at = ?, comment_by = 'app' WHERE id = ?`).bind(posted.id, new Date(posted.at).toISOString(), postId).run()
    console.log(JSON.stringify({ message: 'Comment posted', post: postId, platform: row.platform, comment: posted.id, by: c.get('email') }))
    return c.json(await answer(db, postId))
  } catch (error) {
    return fail(c, error instanceof NotConnectedError ? 412 : 502, error instanceof Error ? error.message : String(error))
  }
})
