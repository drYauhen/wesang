import { Hono } from 'hono'
import {
  postCommentState,
  checkOptions,
  cleanVideoLink,
  distributionPlatform,
  HOOK_KIND_ID,
  isClipKind,
  isCompletePage,
  isLinkSource,
  isOverdue,
  isPostVisibility,
  LINK_PLATFORMS,
  guessLink,
  linkPlatform,
  missingStores,
  normalizeLink,
  pageReading,
  postVisibility,
  POST_LABEL_MAX,
  readingOptions,
  withStoresSeen,
  validatePostInput,
  youtubeVideoId,
  type ErrorResponse,
  type LinkLogEntry,
  type LinkAction,
  type LinkGuess,
  type LinkPage,
  type LinkSource,
  type LinkPlatformSpec,
  type PageReading,
  type OptionValues,
  type Post,
  type PostCandidate,
  type PostCheck,
  type PostStatus,
  type PostReach,
  type PostVisibility,
  type ReleaseCheck,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { attentionSettings } from './attention.ts'
import { connectedAccount } from './distribute/accounts.ts'
import { facebookUrl, facebookVideo, reelState } from './distribute/facebook.ts'
import { instagramMedia } from './distribute/instagram.ts'
import { queuePlaylists } from './jobs.ts'
import { NotConnectedError } from './distribute/google.ts'
import { tiktokDraftStatus, tiktokVideos } from './distribute/tiktok.ts'
import { deleteYoutubeVideo, updateYoutubeVideo, youtubeOptions, youtubeShape, youtubeVideo } from './distribute/youtube-upload.ts'
import { pageState } from './links.ts'
import { postCandidates } from './sources.ts'

// Posts: a song on one platform (its own text, options and state). The song
// editor shows one tab per post. A published post on a platform whose posts
// cannot be edited through the API stays read-only.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

/** A post went out again or changed there: the platform's last word about its visibility no longer holds (postVisibility). */
const UNSAID = 'visibility = NULL, visibility_checked_at = NULL'

/** The platform's word about a post's visibility (a check, a statistics run). */
export const sayVisibility = (db: D1Database, postId: string, visibility: PostVisibility) =>
  db.prepare(`UPDATE posts SET visibility = ?, visibility_checked_at = ${NOW} WHERE id = ?`).bind(visibility, postId)

interface PostRow {
  id: string
  item_id: string
  platform: string
  label: string
  video_name: string | null
  video_file_id: string | null
  cover_file_id: string | null
  remote_video: string | null
  clip_kind: string | null
  hook: string | null
  title: string
  description: string
  tags: string
  options: string
  status: PostStatus
  remote_id: string | null
  remote_url: string | null
  published_at: string | null
  account_id: string | null
  visibility: string | null
  visibility_checked_at: string | null
  source: string
  added_by: string | null
  comment: string | null
  comment_id: string | null
  comment_at: string | null
  comment_by: string | null
  created_at: string
  updated_at: string
}

const toPost = (row: PostRow): Post => ({
  id: row.id,
  itemId: row.item_id,
  platform: row.platform,
  label: row.label,
  videoName: row.video_name,
  videoFileId: row.video_file_id,
  coverFileId: row.cover_file_id,
  remoteVideo: row.remote_video ? (JSON.parse(row.remote_video) as Post['remoteVideo']) : null,
  clipKind: isClipKind(row.clip_kind) ? row.clip_kind : null,
  hook: row.hook,
  title: row.title,
  description: row.description,
  tags: JSON.parse(row.tags) as string[],
  options: JSON.parse(row.options) as Post['options'],
  status: row.status,
  remoteId: row.remote_id,
  remoteUrl: row.remote_url,
  publishedAt: row.published_at,
  accountId: row.account_id,
  visibility: isPostVisibility(row.visibility) ? row.visibility : null,
  visibilityCheckedAt: row.visibility_checked_at,
  source: isLinkSource(row.source) ? row.source : 'api',
  addedBy: row.added_by,
  comment: row.comment,
  commentState: postCommentState(row),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

async function loadPost(db: D1Database, itemId: string, postId: string) {
  const row = await db.prepare('SELECT * FROM posts WHERE item_id = ? AND id = ?').bind(itemId, postId).first<PostRow>()
  return row ? toPost(row) : null
}

/**
 * A post that went out becomes a draft again, with its text, to publish once more: what was out
 * (id, link, date, the video's facts) is forgotten, and so are the song's link to it and its
 * statistics here (they were that video's). Its uploads stay in the history.
 */
async function backToDraft(db: D1Database, post: Post) {
  await db.batch([
    db.prepare(
      `UPDATE posts SET status = 'draft', remote_id = NULL, remote_url = NULL, published_at = NULL, remote_video = NULL, ${UNSAID}, updated_at = ${NOW} WHERE id = ?`,
    ).bind(post.id),
    db.prepare('DELETE FROM item_links WHERE item_id = ? AND url = ?').bind(post.itemId, post.remoteUrl ?? ''),
    db.prepare('DELETE FROM post_snapshots WHERE post_id = ?').bind(post.id),
    db.prepare('DELETE FROM youtube_daily WHERE post_id = ?').bind(post.id),
  ])
}

/**
 * A release target finished: its post (the one the upload was for; a new one for
 * an older upload without) takes the release's options and result, and becomes
 * sent (TikTok inbox, a Facebook draft or schedule) or published.
 */
export async function recordPost(db: D1Database, releaseId: string, platform: string) {
  const target = await db
    .prepare('SELECT t.post_id, r.item_id FROM release_targets t JOIN releases r ON r.id = t.release_id WHERE t.release_id = ? AND t.platform = ?')
    .bind(releaseId, platform)
    .first<{ post_id: string | null; item_id: string | null }>()
  if (!target?.item_id) return
  await db
    .prepare(
      `INSERT INTO posts (id, item_id, platform, title, description, tags, options, status, remote_id, remote_url, published_at, account_id)
       SELECT ?, r.item_id, t.platform, r.title, r.description, r.tags, t.options,
              CASE WHEN t.platform = 'tiktok' OR (t.platform = 'facebook' AND COALESCE(json_extract(t.options, '$.state'), 'draft') <> 'published')
                THEN 'sent' ELSE 'published' END, t.remote_id, t.remote_url, ${NOW},
              (SELECT account_id FROM connections WHERE platform = t.platform)
       FROM release_targets t JOIN releases r ON r.id = t.release_id
       WHERE t.release_id = ? AND t.platform = ?
       ON CONFLICT (id) DO UPDATE SET
         status = excluded.status, remote_id = excluded.remote_id, remote_url = excluded.remote_url,
         options = excluded.options, published_at = excluded.published_at, account_id = excluded.account_id, ${UNSAID}, updated_at = ${NOW}`,
    )
    .bind(target.post_id ?? crypto.randomUUID(), releaseId, platform)
    .run()
}

const fail = (status: 404 | 409 | 412 | 422 | 501 | 502, error: string, fields?: Record<string, string>) =>
  Response.json({ error, fields } satisfies ErrorResponse, { status })

async function isSong(db: D1Database, id: string) {
  return Boolean(await db.prepare(`SELECT 1 FROM items WHERE id = ? AND kind = 'song'`).bind(id).first())
}

export const posts = new Hono<AdminEnv>()

/** A song's posts, oldest first. */
export async function songPosts(db: D1Database, itemId: string): Promise<Post[]> {
  const { results } = await db.prepare('SELECT * FROM posts WHERE item_id = ? ORDER BY created_at').bind(itemId).all<PostRow>()
  return results.map(toPost)
}

posts.get('/:id/posts', async (c) => c.json<{ posts: Post[] }>({ posts: await songPosts(c.env.DB, c.req.param('id')) }))

/** Body: { platform } + PostInput. A new draft of the song on that platform (one more, if it has posts there already). */
posts.post('/:id/posts', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const body = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const platform = typeof body.platform === 'string' ? body.platform : ''
  const spec = distributionPlatform(platform)
  if (!spec || spec.status !== 'available') return fail(422, 'Unknown platform.')
  if (!(await isSong(db, id))) return fail(404, 'No such song.')
  const result = validatePostInput(platform, body)
  if (!result.ok) return fail(422, 'Invalid input', result.errors as Record<string, string>)
  const { title, description, tags, options, label = '', videoName = null, videoFileId = null, coverFileId = null, clipKind = null, hook = null } = result.value
  const postId = crypto.randomUUID()
  await db
    .prepare(
      'INSERT INTO posts (id, item_id, platform, label, title, description, tags, options, video_name, video_file_id, cover_file_id, clip_kind, hook) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(postId, id, platform, label, title, description, JSON.stringify(tags), JSON.stringify(options), videoName, videoFileId, coverFileId, clipKind, hook)
    .run()
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! }, 201)
})

/**
 * The song's page on a link platform guessed from its title (`guessLink`) and asked whether it is there (one request,
 * as the check asks): `?platform=hyperfollow`. Nothing is stored; the Add link dialog fills it in when found.
 */
export async function guessSongLink(db: D1Database, itemId: string, spec: LinkPlatformSpec): Promise<LinkGuess | null> {
  const song = await db.prepare(`SELECT title FROM items WHERE id = ? AND kind = 'song'`).bind(itemId).first<{ title: string }>()
  if (!song) return null
  const url = guessLink(spec, song.title)
  if (!url) return { url: null, found: 'unknown', reason: `${spec.label} has no address pattern here, or the song has no title.` }
  const page = await pageState(spec, url)
  if (page.state === 'alive') return { url, found: 'yes' }
  return page.state === 'gone' ? { url, found: 'no', reason: page.reason } : { url, found: 'unknown', reason: page.reason, ...(page.refused ? { refused: true } : {}) }
}

const SEARCHES_PER_PASS = 10
/** When each song was last looked for on each platform (settings key, internal: not a SiteSettings field). */
const SEARCH_STATE = 'linkSearch'

/**
 * Once a day (cron, after the unfinished pages): the songs with no page on a link platform yet are looked for by
 * their title (`guessSongLink`), the never-tried first, then the longest untried; a few a pass, apart; a page found
 * is added at once (source `search`). A link removed by hand is never looked for again; a refusal stops the pass.
 */
export async function searchMissingLinks(env: Env): Promise<void> {
  const db = env.DB
  const specs = LINK_PLATFORMS.filter((spec) => spec.songPages)
  if (specs.length === 0) return
  const ids = specs.map((spec) => spec.id)
  const marks = ids.map(() => '?').join(', ')
  const [{ results: songs }, { results: held }, { results: removed }, state] = await Promise.all([
    db.prepare(`SELECT id, title FROM items WHERE kind = 'song' AND trim(title) <> ''`).all<{ id: string; title: string }>(),
    db.prepare(`SELECT DISTINCT item_id, platform FROM posts WHERE platform IN (${marks})`).bind(...ids).all<{ item_id: string; platform: string }>(),
    db.prepare(`SELECT DISTINCT item_id, platform FROM link_log WHERE action = 'removed' AND platform IN (${marks})`).bind(...ids).all<{ item_id: string; platform: string }>(),
    db.prepare('SELECT value FROM settings WHERE key = ?').bind(SEARCH_STATE).first<{ value: string }>(),
  ])
  const tried = (state ? JSON.parse(state.value) : {}) as Record<string, Record<string, string>>
  const has = (list: Array<{ item_id: string; platform: string }>, song: string, platform: string) => list.some((row) => row.item_id === song && row.platform === platform)
  const queue = specs
    .flatMap((spec) => songs.filter((song) => !has(held, song.id, spec.id) && !has(removed, song.id, spec.id)).map((song) => ({ spec, song, last: tried[spec.id]?.[song.id] ?? '' })))
    .sort((a, b) => a.last.localeCompare(b.last))
    .slice(0, SEARCHES_PER_PASS)
  const found = new Set<string>()
  let asked = 0
  for (const { spec, song } of queue) {
    if (asked > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    asked++
    const guess = await guessSongLink(db, song.id, spec).catch(() => null)
    ;(tried[spec.id] ??= {})[song.id] = new Date().toISOString()
    if (guess?.refused) break
    if (guess?.found === 'yes' && guess.url) {
      await addLinkPost(db, song.id, spec, guess.url, 'search', 'auto-search')
      found.add(`${spec.id}:${song.id}`)
    }
  }
  // Only songs still waiting for a page are remembered.
  for (const spec of specs) {
    for (const song of Object.keys(tried[spec.id] ?? {})) if (found.has(`${spec.id}:${song}`) || !songs.some((row) => row.id === song)) delete tried[spec.id][song]
  }
  await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(SEARCH_STATE, JSON.stringify(tried)).run()
  console.log(JSON.stringify({ message: 'Missing links searched', asked, found: [...found] }))
}

posts.get('/:id/links/guess', async (c) => {
  const spec = linkPlatform(c.req.query('platform') ?? '')
  if (!spec) return fail(422, 'Unknown platform.')
  const guess = await guessSongLink(c.env.DB, c.req.param('id'), spec)
  return guess ? c.json<LinkGuess>(guess) : fail(404, 'No such song.')
})

export type NewLinkResult =
  | { ok: true; post: Post }
  /** existing: the song's post already there (the same link; or, one page per song, its page). */
  | { ok: false; status: 404 | 409 | 422; error: string; field?: string; existing?: Post }

/**
 * A link platform's post made elsewhere (by hand, by an agent), checked and added: one page per song, or several
 * posts each with its label (`spec.multiple`: X), never the same link twice. The route below and MCP add_post_link.
 */
export async function addNewLink(db: D1Database, id: string, spec: LinkPlatformSpec, raw: unknown, rawLabel: unknown, source: LinkSource, by: string): Promise<NewLinkResult> {
  if (!(await isSong(db, id))) return { ok: false, status: 404, error: 'No such song.' }
  const url = typeof raw === 'string' ? normalizeLink(spec, raw) : null
  if (!url) return { ok: false, status: 422, error: `Paste the ${spec.label} link, like ${spec.linkExample}`, field: 'url' }
  const label = typeof rawLabel === 'string' ? rawLabel.trim() : ''
  if (label.length > POST_LABEL_MAX) return { ok: false, status: 422, error: `At most ${POST_LABEL_MAX} characters.`, field: 'label' }
  const own = (await songLinkPosts(db, id)).filter((post) => post.platform === spec.id)
  const same = own.find((post) => post.remoteUrl === url)
  if (same) return { ok: false, status: 409, error: `This ${spec.label} link is the song's already${same.label ? ` (${same.label})` : ''}.`, existing: same }
  if (!spec.multiple && own.length > 0) return { ok: false, status: 409, error: `This song has a ${spec.label} link: use Change link.`, existing: own[0] }
  return { ok: true, post: await addLinkPost(db, id, spec, url, source, by, label) }
}

/** Body: { platform, url, label? }. A link platform's page or post made elsewhere: published at once (see addNewLink). */
posts.post('/:id/links', async (c) => {
  const id = c.req.param('id')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const spec = typeof body.platform === 'string' ? linkPlatform(body.platform) : undefined
  if (!spec) return fail(422, 'Unknown platform.')
  const result = await addNewLink(c.env.DB, id, spec, body.url, body.label, 'hand', c.get('email'))
  if (!result.ok) return result.field ? fail(result.status, 'Invalid input', { [result.field]: result.error }) : fail(result.status, result.error)
  console.log(JSON.stringify({ message: 'Link added', item: id, platform: spec.id, by: c.get('email') }))
  return c.json<{ post: Post }>({ post: result.post }, 201)
})

/** A link platform's page into the song: a published post, and the song's link (site) if there is none. */
export async function addLinkPost(db: D1Database, itemId: string, spec: LinkPlatformSpec, url: string, source: LinkSource, addedBy: string, label = ''): Promise<Post> {
  const postId = crypto.randomUUID()
  await db.batch([
    db
      .prepare(`INSERT INTO posts (id, item_id, platform, label, status, remote_url, published_at, source, added_by) VALUES (?, ?, ?, ?, 'published', ?, ${NOW}, ?, ?)`)
      .bind(postId, itemId, spec.id, label, url, source, addedBy),
    db.prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), itemId, spec.id, url),
  ])
  return (await loadPost(db, itemId, postId))!
}

/** Another page for a link platform's post: the song's link follows; the old one stays in the log (trigger). */
export async function changeLinkPost(db: D1Database, post: Post, url: string, source: LinkSource, addedBy: string): Promise<Post> {
  await db.batch([
    db.prepare(`UPDATE posts SET remote_url = ?, source = ?, added_by = ?, ${UNSAID}, updated_at = ${NOW} WHERE id = ?`).bind(url, source, addedBy, post.id),
    db.prepare('UPDATE item_links SET url = ? WHERE item_id = ? AND url = ?').bind(url, post.itemId, post.remoteUrl ?? ''),
  ])
  return (await loadPost(db, post.itemId, post.id))!
}

/** Body: { url }. Another page for a link platform's post: the song's link follows, the old one stays in the log. */
posts.put('/:id/posts/:postId/link', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const post = await loadPost(db, id, postId)
  const spec = post && linkPlatform(post.platform)
  if (!post || !spec) return fail(404, 'No such link.')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const url = typeof body.url === 'string' ? normalizeLink(spec, body.url) : null
  if (!url) return fail(422, 'Invalid input', { url: `Paste the ${spec.label} link, like ${spec.linkExample}` })
  const changed = await changeLinkPost(db, post, url, 'hand', c.get('email'))
  console.log(JSON.stringify({ message: 'Link changed', item: id, platform: spec.id, by: c.get('email') }))
  return c.json<{ post: Post }>({ post: changed })
})

/** The changes of a post's link, newest first. */
/** A draft or sent post already on the platform (published by hand, or before the app): the account's videos that may be it. Nothing saved. */
posts.get('/:id/posts/:postId/find', async (c) => {
  const { id, postId } = c.req.param()
  const post = await loadPost(c.env.DB, id, postId)
  if (!post) return fail(404, 'No such post.')
  if (post.status === 'published') return fail(409, 'This post is published already.')
  const song = await c.env.DB.prepare('SELECT title FROM items WHERE id = ?').bind(id).first<{ title: string }>()
  try {
    const found = await postCandidates(c.env, post.platform, song?.title ?? '')
    if (!found) return fail(501, `Finding a post is not built for ${post.platform}.`)
    return c.json<{ candidates: PostCandidate[]; note: string | null }>(found)
  } catch (error) {
    return upstreamFail(error)
  }
})

posts.get('/:id/posts/:postId/link-log', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, action, old_url AS oldUrl, new_url AS newUrl, source, added_by AS addedBy, at FROM link_log WHERE item_id = ? AND post_id = ? ORDER BY at DESC, id`,
  )
    .bind(c.req.param('id'), c.req.param('postId'))
    .all<Omit<LinkLogEntry, 'action' | 'source'> & { action: LinkAction; source: string | null }>()
  return c.json<{ log: LinkLogEntry[] }>({ log: results.map((row) => ({ ...row, source: isLinkSource(row.source) ? row.source : null })) })
})

/**
 * Body: PostInput (saves a draft: text, options, label, video, kind of clip), { label } or
 * { clipKind } / { hook } (any post: ours), { remoteUrl, remoteId?, caption? } for a sent post (a TikTok draft posted in the app: its public link)
 * or a draft published on the platform by hand (by its link, or found there: Find on the platform),
 * or { status: 'draft' } for a sent post, or a published one gone from the platform (back to a draft, to publish it again).
 */
posts.put('/:id/posts/:postId', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const existing = await loadPost(db, id, postId)
  if (!existing) return fail(404, 'No such post.')
  const { platform } = existing
  const spec = distributionPlatform(platform)
  if (!spec || spec.status !== 'available') return fail(422, 'Unknown platform.')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>

  if (typeof body.remoteUrl === 'string') {
    // A sent post posted in the app, or a draft published there by hand (by its link, or found: then its id too).
    if (existing.status === 'published') return fail(409, 'This post is published already: Change link is for that.')
    let url: URL
    try {
      url = new URL(cleanVideoLink(body.remoteUrl))
    } catch {
      return fail(422, 'Invalid input', { remoteUrl: 'Paste the full link, starting with https://' })
    }
    await db.batch([
      db
        .prepare(
          `UPDATE posts SET status = 'published', remote_url = ?, remote_id = COALESCE(?, remote_id), source = ?, description = ?, published_at = ${NOW}, ${UNSAID}, updated_at = ${NOW} WHERE id = ?`,
        )
        .bind(
          url.toString(),
          typeof body.remoteId === 'string' ? body.remoteId : null,
          existing.status === 'draft' ? 'hand' : existing.source,
          // A found video's caption is what went out; the tab's text stays when the words are the same (its line breaks: TikTok drops them).
          // With a title of its own (YouTube) the text stays the tab's: the check shows what differs, Take YouTube's version takes it.
          typeof body.caption === 'string' && !spec.text.title && words(body.caption) !== words(existing.description) ? body.caption : existing.description,
          existing.id,
        ),
      db.prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), id, platform, url.toString()),
    ])
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
  }

  // Back to a draft, to publish again from the tab: a sent post (a TikTok inbox draft that never showed up),
  // or a published one the platform itself says is gone (deleted there by hand). Never on a failed check.
  // What was sent stays on the platform, if it got there; the post forgets it.
  if (body.status === 'draft') {
    if (existing.status === 'published') {
      let check: PostCheck
      try {
        check = await checkPost(c.env, existing)
      } catch (error) {
        return upstreamFail(error)
      }
      if (check.state !== 'missing') return fail(409, `${spec.label} still has this post (${check.message}) — only a post gone from ${spec.label} goes back to a draft.`)
    } else if (existing.status !== 'sent') {
      return fail(409, 'Already a draft.')
    }
    await backToDraft(db, existing)
    console.log(JSON.stringify({ message: 'Post back to draft', item: id, platform, was: existing.status, by: c.get('email') }))
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
  }

  // Only what the clip is, or which hook the title takes: ours, any post may change them (they only steer the templates).
  if (('clipKind' in body || 'hook' in body) && body.description === undefined) {
    const clipKind = !('clipKind' in body) ? undefined : body.clipKind === null ? null : isClipKind(body.clipKind) ? body.clipKind : false
    if (clipKind === false) return fail(422, 'Invalid input', { clipKind: 'Unknown kind of clip.' })
    const hook = !('hook' in body) ? undefined : body.hook === null ? null : typeof body.hook === 'string' && HOOK_KIND_ID.test(body.hook) ? body.hook : false
    if (hook === false) return fail(422, 'Invalid input', { hook: 'Unknown hook.' })
    await db
      .prepare(`UPDATE posts SET clip_kind = CASE WHEN ? THEN ? ELSE clip_kind END, hook = CASE WHEN ? THEN ? ELSE hook END, updated_at = ${NOW} WHERE id = ?`)
      .bind(clipKind !== undefined ? 1 : 0, clipKind ?? null, hook !== undefined ? 1 : 0, hook ?? null, existing.id)
      .run()
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
  }

  // Only the label: ours, any post may change it.
  if (typeof body.label === 'string' && body.description === undefined) {
    const label = body.label.trim()
    if (label.length > POST_LABEL_MAX) return fail(422, 'Invalid input', { label: `At most ${POST_LABEL_MAX} characters.` })
    await db.prepare(`UPDATE posts SET label = ?, updated_at = ${NOW} WHERE id = ?`).bind(label, existing.id).run()
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
  }

  if (existing.status !== 'draft') {
    return fail(409, spec.editableAfterPublish ? `Published on ${spec.label}: use Update instead.` : `Published on ${spec.label}: it cannot be changed any more.`)
  }
  const result = validatePostInput(platform, body)
  if (!result.ok) return fail(422, 'Invalid input', result.errors as Record<string, string>)
  const { title, description, tags, options, label, videoName, videoFileId, coverFileId, clipKind, hook } = result.value
  await db
    .prepare(
      `UPDATE posts SET title = ?, description = ?, tags = ?, options = ?, label = COALESCE(?, label),
         video_name = CASE WHEN ? THEN ? ELSE video_name END,
         video_file_id = CASE WHEN ? THEN ? ELSE video_file_id END,
         cover_file_id = CASE WHEN ? THEN ? ELSE cover_file_id END,
         clip_kind = CASE WHEN ? THEN ? ELSE clip_kind END,
         hook = CASE WHEN ? THEN ? ELSE hook END, updated_at = ${NOW} WHERE id = ?`,
    )
    .bind(
      title,
      description,
      JSON.stringify(tags),
      JSON.stringify(options),
      label ?? null,
      videoName !== undefined ? 1 : 0,
      videoName ?? null,
      videoFileId !== undefined ? 1 : 0,
      videoFileId ?? null,
      coverFileId !== undefined ? 1 : 0,
      coverFileId ?? null,
      clipKind !== undefined ? 1 : 0,
      clipKind ?? null,
      hook !== undefined ? 1 : 0,
      hook ?? null,
      existing.id,
    )
    .run()
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
})

/** The post's public link becomes the song's link on that platform (the site shows one per platform). */
posts.post('/:id/posts/:postId/site-link', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const post = await loadPost(db, id, postId)
  if (!post?.remoteUrl || post.status !== 'published') return fail(409, 'Only a published post with a link can be shown on the site.')
  const linkPlatform = post.platform === 'youtube' && post.remoteUrl.includes('/shorts/') ? 'youtube-shorts' : post.platform
  await db
    .prepare(
      `INSERT INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)
       ON CONFLICT (item_id, platform) DO UPDATE SET url = excluded.url`,
    )
    .bind(crypto.randomUUID(), id, linkPlatform, post.remoteUrl)
    .run()
  return c.body(null, 204)
})

/** The platform's id of a published post (older posts only kept the link). */
const remoteVideoId = (post: Post) => post.remoteId ?? (post.remoteUrl ? youtubeVideoId(post.remoteUrl) : null)

const upstreamFail = (error: unknown) =>
  fail(error instanceof NotConnectedError ? 412 : 502, error instanceof Error ? error.message : String(error))

/** A published post as the platform has it now: { title, description, tags, options } (YouTube only so far). */
posts.get('/:id/posts/:postId/remote', async (c) => {
  const { id, postId } = c.req.param()
  const post = await loadPost(c.env.DB, id, postId)
  if (!post || post.status !== 'published') return fail(404, 'No published post here.')
  const { platform } = post
  if (platform !== 'youtube') return fail(501, 'Reading back is only built for YouTube.')
  const videoId = remoteVideoId(post)
  if (!videoId) return fail(422, 'This post has no YouTube video id.')
  try {
    const video = await youtubeVideo(c.env, videoId)
    if (!video) return fail(404, 'YouTube does not know this video (any more).')
    const options = youtubeOptions(video) as OptionValues
    // What YouTube does not tell: what we sent (the post's options), else the upload default — never a silent "off",
    // which Update would then write back.
    const unknown = Object.keys(options).filter((key) => options[key] === null && key === 'syntheticMedia')
    for (const key of unknown) options[key] = post.options[key] ?? true
    console.log(JSON.stringify({ message: 'YouTube read back', post: post.id, unknown }))
    return c.json({ title: video.snippet.title, description: video.snippet.description, tags: video.snippet.tags ?? [], options, unknown })
  } catch (error) {
    return upstreamFail(error)
  }
})

/** Body: PostInput. Changes the published post on the platform, then keeps the new text here. */
posts.post('/:id/posts/:postId/update', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const post = await loadPost(db, id, postId)
  if (!post || post.status !== 'published') return fail(404, 'No published post here.')
  const { platform } = post
  const spec = distributionPlatform(platform)
  if (!spec) return fail(404, 'No published post here.')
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
      description,
      tags,
      options,
    })
  } catch (error) {
    return upstreamFail(error)
  }
  await db
    .prepare(`UPDATE posts SET title = ?, description = ?, tags = ?, options = ?, remote_id = ?, ${UNSAID}, updated_at = ${NOW} WHERE id = ?`)
    .bind(title, description, JSON.stringify(tags), JSON.stringify(options), videoId, post.id)
    .run()
  console.log(JSON.stringify({ message: 'Post updated', item: id, platform, videoId, by: c.get('email') }))
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
})

const sameTags = (a: string[], b: string[]) =>
  a.length === b.length && [...a].map((tag) => tag.toLowerCase()).sort().join('\n') === [...b].map((tag) => tag.toLowerCase()).sort().join('\n')

const norm = (text: string) => text.replace(/\r\n/g, '\n').trim()
/** For a platform that reflows a caption (TikTok keeps the words, not the line breaks): any run of spaces and breaks as one space. */
const words = (text: string) => text.replace(/\s+/g, ' ').trim()

/** YouTube's status as a visibility (a private video with a future publish time is scheduled). */
export const youtubeVisibility = (remote: { privacy?: unknown; publishAt?: unknown }): PostVisibility =>
  remote.publishAt ? 'scheduled' : remote.privacy === 'private' || remote.privacy === 'unlisted' ? remote.privacy : 'public'

/**
 * What YouTube now says about a published video, taken into the post (a check, a statistics run): its visibility set
 * on YouTube by hand goes into the post's settings (so an Update from the tab does not put the old one back), and a
 * public video's publish time is YouTube's (`snippet.publishedAt`: when it was made public, not when it was uploaded).
 */
export function followYoutube(
  db: D1Database,
  post: { id: string; options: Record<string, unknown>; publishedAt: string | null },
  remote: { privacy: string | null; publishAt: string | null; publishedAt: string | null },
): { statements: D1PreparedStatement[]; options: Record<string, unknown> | null } {
  const statements: D1PreparedStatement[] = []
  let options: Record<string, unknown> | null = null
  if (post.options.privacy && remote.privacy && (remote.privacy !== post.options.privacy || (remote.publishAt ?? null) !== (post.options.publishAt ?? null))) {
    options = { ...post.options, privacy: remote.privacy, publishAt: remote.publishAt ?? null }
    statements.push(db.prepare(`UPDATE posts SET options = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(options), post.id))
  }
  const publicNow = remote.privacy === 'public' && !remote.publishAt
  if (publicNow && remote.publishedAt && (!post.publishedAt || Math.abs(Date.parse(remote.publishedAt) - Date.parse(post.publishedAt)) > 60_000)) {
    statements.push(db.prepare('UPDATE posts SET published_at = ? WHERE id = ?').bind(new Date(remote.publishedAt).toISOString(), post.id))
  }
  return { statements, options }
}

/** Compares a published post with the platform and the connected account. */
async function checkPost(env: Env, post: Post): Promise<PostCheck> {
  const checkedAt = new Date().toISOString()
  const result = (state: PostCheck['state'], message: string, differences: string[] = []): PostCheck => ({ state, message, differences, checkedAt })
  const link = linkPlatform(post.platform)
  if (link) {
    if (!post.remoteUrl) return result('unchecked', 'No link stored.')
    if (link.check === 'none') return result('unchecked', `Not checked: ${link.label} cannot be asked whether a post is there. Kept as pasted.`)
    const page = await pageState(link, post.remoteUrl)
    if (page.state === 'alive' && page.reading) return checkReadPage(env.DB, link, post, page.reading, result)
    const what = link.multiple ? 'post' : 'page'
    if (page.state === 'alive') return { ...result('ok', `The ${what} is there on ${link.label}.`), visibility: 'public' }
    if (page.state === 'gone') return { ...result('missing', `Not on ${link.label} any more: ${page.reason}`), visibility: 'gone' }
    return { ...result('unchecked', `Could not tell: ${page.reason} The ${what} itself may be fine.`), ...(page.refused ? { refused: true } : {}) }
  }
  const spec = distributionPlatform(post.platform)
  const label = spec?.label ?? post.platform
  if (post.status === 'sent') {
    if (!post.remoteId || (post.platform !== 'tiktok' && post.platform !== 'facebook')) return result('unchecked', `${label} drafts cannot be read through our access.`)
    return post.platform === 'tiktok' ? checkTiktokDraft(env, post, result) : checkFacebookSent(env, post, result)
  }
  if (post.status !== 'published') return result('unchecked', 'Not published.')

  const account = await connectedAccount(env, post.platform)
  if (!account) return result('unchecked', `${label} is not connected.`)
  if (post.accountId && account.id && post.accountId !== account.id) {
    return result('other-account', `Published from another ${label} account than the one connected now (${account.name ?? account.id}).`)
  }
  const adopt = async () => {
    // An older post: it turned out to be on the connected account.
    if (!post.accountId && account.id) await env.DB.prepare('UPDATE posts SET account_id = ? WHERE id = ?').bind(account.id, post.id).run()
  }

  if (post.platform === 'youtube') {
    const videoId = remoteVideoId(post)
    if (!videoId) return result('unchecked', 'No YouTube video id stored for this post.')
    const video = await youtubeVideo(env, videoId)
    if (!video) return { ...result('missing', 'Not on YouTube: deleted, or private on another channel.'), visibility: 'gone' }
    const channelId = video.snippet.channelId as string | undefined
    if (account.id && channelId && channelId !== account.id) {
      return result('other-account', `This video is on another channel (“${String(video.snippet.channelTitle ?? channelId)}”), not the connected ${account.name ?? 'one'}.`)
    }
    await adopt()
    // The video's frame and length, once (they never change on YouTube): the tab picks the Shorts or videos template by them.
    const shape = post.remoteVideo ? null : youtubeShape(video)
    if (shape) await env.DB.prepare('UPDATE posts SET remote_video = ? WHERE id = ?').bind(JSON.stringify(shape), post.id).run()
    const remote = youtubeOptions(video)
    const followed = followYoutube(env.DB, post, {
      privacy: typeof remote.privacy === 'string' ? remote.privacy : null,
      publishAt: typeof remote.publishAt === 'string' ? remote.publishAt : null,
      publishedAt: typeof video.snippet.publishedAt === 'string' ? video.snippet.publishedAt : null,
    })
    if (followed.statements.length > 0) await env.DB.batch(followed.statements)
    const options = (followed.options ?? post.options) as Post['options']
    const learned = shape || followed.statements.length > 0 ? { post: (await loadPost(env.DB, post.itemId, post.id)) ?? { ...post, options, remoteVideo: shape ?? post.remoteVideo } } : {}
    const differences: string[] = []
    if (video.snippet.title !== post.title) differences.push(`Title on YouTube: “${video.snippet.title}”`)
    if (!sameTags(video.snippet.tags ?? [], post.tags)) differences.push(`Tags on YouTube: ${(video.snippet.tags ?? []).join(', ') || '(none)'}`)
    if (typeof post.options.madeForKids === 'boolean' && remote.madeForKids !== post.options.madeForKids) differences.push(`Made for kids on YouTube: ${remote.madeForKids ? 'yes' : 'no'}`)
    if (typeof post.options.syntheticMedia === 'boolean' && typeof remote.syntheticMedia === 'boolean' && remote.syntheticMedia !== post.options.syntheticMedia) differences.push(`Altered or synthetic content on YouTube: ${remote.syntheticMedia ? 'yes' : 'no'}`)
    if (norm(video.snippet.description) !== norm(post.description)) differences.push('Description: YouTube has a different text.')
    return {
      visibility: youtubeVisibility(remote),
      ...(differences.length > 0 ? result('changed', 'On YouTube, on the connected channel, but different:', differences) : result('ok', 'On YouTube, on the connected channel, as here.')),
      ...learned,
    }
  }

  if (post.platform === 'instagram') {
    if (!post.remoteId) return result('unchecked', 'No Instagram media id stored for this post.')
    const media = await instagramMedia(env, post.remoteId)
    if (!media) return { ...result('missing', 'Not on Instagram (deleted), or not visible to the connected account.'), visibility: 'gone' }
    if (media.username && account.name && `@${media.username}`.toLowerCase() !== account.name.toLowerCase()) {
      return result('other-account', `This Reel belongs to @${media.username}, not the connected ${account.name}.`)
    }
    await adopt()
    const differences: string[] = []
    if (norm(media.caption ?? '') !== norm(post.description))
      differences.push(`Caption on Instagram: “${(media.caption ?? '').slice(0, 140)}${(media.caption ?? '').length > 140 ? '…' : ''}”`)
    if (typeof post.options.aiGenerated === 'boolean' && typeof media.is_ai_generated === 'boolean' && media.is_ai_generated !== post.options.aiGenerated)
      differences.push(`AI label on Instagram: ${media.is_ai_generated ? 'yes' : 'no'}`)
    if (typeof post.options.commentsEnabled === 'boolean' && typeof media.is_comment_enabled === 'boolean' && media.is_comment_enabled !== post.options.commentsEnabled)
      differences.push(`Comments on Instagram: ${media.is_comment_enabled ? 'on' : 'off'}`)
    return {
      ...(differences.length === 0
        ? result('ok', 'On Instagram, on the connected account, as here.')
        : result('changed', 'On Instagram, on the connected account, but it differs (an Instagram caption and AI label cannot be changed through the API).', differences)),
      visibility: 'public',
    }
  }
  if (post.platform === 'facebook') {
    if (!post.remoteId) return result('unchecked', 'No Facebook video id stored for this post.')
    const video = await facebookVideo(env, post.remoteId)
    if (!video) return { ...result('missing', 'Not on the Facebook Page (deleted), or not visible to the connected Page.'), visibility: 'gone' }
    if (video.from?.id && account.id && video.from.id !== account.id) {
      return result('other-account', `This Reel belongs to “${video.from.name ?? video.from.id}”, not the connected Page ${account.name ?? ''}.`)
    }
    await adopt()
    return {
      ...(norm(video.description ?? '') === norm(post.description)
        ? result('ok', 'On the Facebook Page, as here.')
        : result('changed', 'On the Facebook Page, but the description differs (it cannot be changed through our access).', [
            `Description on Facebook: “${(video.description ?? '').slice(0, 140)}${(video.description ?? '').length > 140 ? '…' : ''}”`,
          ])),
      visibility: 'public',
    }
  }
  if (post.platform === 'tiktok') {
    const videoId = tiktokVideoId(post)
    if (!videoId) return result('unchecked', 'No TikTok video id stored for this post.')
    const video = (await tiktokVideos(env, [videoId]))[0]
    if (!video) return { ...result('missing', 'Not among the connected account’s public videos: deleted, made private, or posted from another account.'), visibility: 'restricted' }
    await adopt()
    // The caption is pasted in the app by hand: compare it with the one prepared here. TikTok gives it back
    // without its line breaks (2026-10-30: one line, the breaks turned into spaces), so only the words count.
    const caption = video.video_description ?? video.title ?? ''
    return {
      ...(!post.description.trim() || words(caption) === words(post.description)
        ? result('ok', 'On TikTok, public, on the connected account.')
        : result('changed', 'On TikTok, but the caption differs from the one prepared here (TikTok captions cannot be changed through the API).', [
            `Caption on TikTok: “${caption.slice(0, 140)}${caption.length > 140 ? '…' : ''}”`,
          ])),
      visibility: 'public',
    }
  }
  return result('unchecked', `Checking ${label} is not built.`)
}

/**
 * A read link page (HyperFollow): kept with the post, then told apart — complete and showing the song's own video (ok),
 * not finished yet: no video or no bio (waiting), or showing a video that is not the song's public one (changed).
 * The song's YouTube video is known from its post, whose visibility the statistics follow: no request to YouTube.
 */
async function checkReadPage(
  db: D1Database,
  spec: LinkPlatformSpec,
  post: Post,
  read: PageReading,
  result: (state: PostCheck['state'], message: string, differences?: string[]) => PostCheck,
): Promise<PostCheck> {
  const reading = withStoresSeen(pageReading(post.options), read)
  await db.prepare('UPDATE posts SET options = json_patch(options, ?) WHERE id = ?').bind(JSON.stringify(readingOptions(reading)), post.id).run()
  const saved = (await loadPost(db, post.itemId, post.id))!
  const { results: videos } = await db
    .prepare(`SELECT remote_id, visibility FROM posts WHERE item_id = ? AND platform = 'youtube' AND status = 'published' AND remote_id IS NOT NULL`)
    .bind(post.itemId)
    .all<{ remote_id: string; visibility: PostVisibility | null }>()
  const stores = missingStores(spec, reading)
  const label = (id: string) => spec.reads?.stores.find((store) => store.id === id)?.label ?? id
  const differences = [
    ...(stores.length > 0 ? [`No link to ${stores.map((store) => store.label).join(', ')}.`] : []),
    ...reading.doubled.map((id) => `${label(id)} is on the page twice: remove ours, keep DistroKid's.`),
  ]
  const done = (state: PostCheck['state'], message: string): PostCheck => ({ ...result(state, message, differences), visibility: 'public', post: saved })

  if (!isCompletePage(reading)) {
    const lacks = [reading.videoId === null && 'no video', reading.bio === null && 'no bio'].filter(Boolean).join(' and ')
    return done('waiting', `The page is there on ${spec.label}, not finished yet: ${lacks}.`)
  }
  const own = videos.find((video) => video.remote_id === reading.videoId)
  if (!own && videos.length > 0) return done('changed', `The page shows a video that is not the song’s on YouTube (${reading.videoId}).`)
  if (own && own.visibility && own.visibility !== 'public') return done('changed', `The page shows the song’s video, but it is ${own.visibility} on YouTube: visitors cannot watch it.`)
  if (reading.doubled.length > 0) return done('changed', `The page is there on ${spec.label}, but links a store twice:`)
  return done('ok', own ? `The page is there on ${spec.label}, with the song’s video and a bio.` : `The page is there on ${spec.label}, with a video and a bio (the song has no YouTube video here to compare).`)
}

const tiktokVideoId = (post: Post) => /\/video\/(\d+)/.exec(post.remoteUrl ?? '')?.[1] ?? (post.remoteId && /^\d+$/.test(post.remoteId) ? post.remoteId : null)

/**
 * A TikTok draft sent to the inbox: still waiting, or posted. Posted publicly
 * (and moderated) it gets its post id: the post becomes published with its link,
 * as "Attach to" / "Save link" would do by hand.
 */
async function checkTiktokDraft(env: Env, post: Post, result: (state: PostCheck['state'], message: string, differences?: string[]) => PostCheck): Promise<PostCheck> {
  const draft = await tiktokDraftStatus(env, post.remoteId!)
  if (draft.status === 'FAILED') return { ...result('missing', `TikTok could not take the draft (${draft.failReason ?? 'failed'}).`), visibility: 'gone' }
  // Before the inbox: TikTok still takes the file in — no notification in the app until it is done.
  if (draft.status === 'PROCESSING_UPLOAD' || draft.status === 'PROCESSING_DOWNLOAD') {
    return { ...result('waiting', 'TikTok is still processing the video: it has not reached the inbox yet, so the app has no notification. Check again later; sending it again only adds a second draft.'), visibility: 'processing' }
  }
  if (draft.status !== 'PUBLISH_COMPLETE') {
    return { ...result('waiting', 'In the TikTok inbox (TikTok says it sent the notification): not posted yet. A draft dismissed in the app looks the same — TikTok does not tell.'), visibility: 'inbox' }
  }
  if (draft.postIds.length === 0) {
    return { ...result('waiting', 'Posted in the TikTok app, but not public yet (only you or friends, or still in moderation): no link to take yet.'), visibility: 'restricted' }
  }
  const [postId] = draft.postIds
  const video = (await tiktokVideos(env, [postId]).catch(() => []))[0]
  if (!video?.share_url) return { ...result('waiting', 'Posted publicly in the TikTok app; its link is not readable yet. Check again later.'), visibility: 'public' }
  const url = new URL(video.share_url)
  url.search = ''
  const db = env.DB
  await db.batch([
    db
      .prepare(`UPDATE posts SET status = 'published', remote_id = ?, remote_url = ?, published_at = ${NOW}, updated_at = ${NOW} WHERE id = ?`)
      .bind(postId, url.toString(), post.id),
    db.prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), post.itemId, 'tiktok', url.toString()),
  ])
  const extra = draft.postIds.length > 1 ? [`The draft became ${draft.postIds.length} posts; linked the first.`] : []
  return { ...result('ok', 'Posted in the TikTok app: now published, and the song links to it.', extra), visibility: 'public', post: (await loadPost(db, post.itemId, post.id))! }
}

/**
 * A Reel sent to the Facebook Page as a draft or a schedule: still waiting, or
 * public by now (published in Meta Business Suite, or its time came). Public, the
 * post becomes published with its link and the song links to it.
 */
async function checkFacebookSent(env: Env, post: Post, result: (state: PostCheck['state'], message: string, differences?: string[]) => PostCheck): Promise<PostCheck> {
  const video = await facebookVideo(env, post.remoteId!)
  if (!video) return { ...result('missing', 'Not on the Facebook Page any more: the draft was deleted.'), visibility: 'gone' }
  const { state, reason } = reelState(video)
  if (state === 'failed') return { ...result('missing', `Facebook could not process the video (${reason ?? 'error'}).`), visibility: 'gone' }
  if (state === 'processing') return { ...result('waiting', 'Facebook is still processing the video.'), visibility: 'processing' }
  if (state === 'draft') return { ...result('waiting', 'A draft on the Facebook Page: publish it in Meta Business Suite.'), visibility: 'draft' }
  if (state === 'scheduled') {
    const at = video.status?.publishing_phase?.publish_time
    return { ...result('waiting', `Scheduled on the Facebook Page${at ? ` for ${new Date(at * 1000).toLocaleString('en-GB', { timeZone: 'UTC' })} UTC` : ''}.`), visibility: 'scheduled' }
  }
  const url = facebookUrl(video)
  const db = env.DB
  await db.batch([
    db.prepare(`UPDATE posts SET status = 'published', remote_url = ?, published_at = ${NOW}, updated_at = ${NOW} WHERE id = ?`).bind(url, post.id),
    db.prepare('INSERT OR IGNORE INTO item_links (id, item_id, platform, url) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), post.itemId, 'facebook', url),
  ])
  return { ...result('ok', 'Public on the Facebook Page now: published, and the song links to it.'), visibility: 'public', post: (await loadPost(db, post.itemId, post.id))! }
}

/** Checks a post and keeps what the platform said about its visibility (the check route, the statistics run). */
export async function checkAndRecord(env: Env, post: Post): Promise<PostCheck> {
  const check = await checkPost(env, post)
  if (check.visibility) await sayVisibility(env.DB, post.id, check.visibility).run()
  return check
}

/**
 * The posts that went out (published or sent), of a song and/or a platform, a page at a time in a stable order (by id):
 * `after` = the last id of the previous page. For the agents' sync_posts.
 */
export async function postsOut(db: D1Database, filter: { itemId?: string; platform?: string; after?: string }, limit: number): Promise<{ posts: Post[]; remaining: number }> {
  const conditions: Array<[string, string | undefined]> = [
    ['item_id = ?', filter.itemId],
    ['platform = ?', filter.platform],
    ['id > ?', filter.after],
  ]
  const used = conditions.filter(([, value]) => value)
  const where = [`status IN ('published', 'sent')`, ...used.map(([condition]) => condition)]
  const binds = used.map(([, value]) => value!)
  const [{ results }, count] = await db.batch([
    db.prepare(`SELECT * FROM posts WHERE ${where.join(' AND ')} ORDER BY id LIMIT ?`).bind(...binds, limit),
    db.prepare(`SELECT COUNT(*) AS n FROM posts WHERE ${where.join(' AND ')}`).bind(...binds),
  ])
  const total = (count.results[0] as { n: number }).n
  return { posts: (results as PostRow[]).map(toPost), remaining: Math.max(0, total - results.length) }
}

/** The sent posts (a TikTok draft in the inbox, a Facebook draft or schedule) the statistics run follows up. */
export async function sentPosts(db: D1Database): Promise<Post[]> {
  const { results } = await db.prepare(`SELECT * FROM posts WHERE status = 'sent' AND remote_id IS NOT NULL AND platform IN ('tiktok', 'facebook') ORDER BY visibility_checked_at IS NOT NULL, visibility_checked_at`).all<PostRow>()
  return results.map(toPost)
}

/**
 * The link platforms' posts, the longest unchecked first: of the platforms whose page is only asked (SoundCloud: the
 * statistics run checks them) or of those whose page is read (HyperFollow: a pass of its own, or by request).
 */
export async function linkPosts(db: D1Database, read: boolean): Promise<Post[]> {
  const platforms = LINK_PLATFORMS.filter((spec) => spec.check !== 'none' && Boolean(spec.reads) === read).map((spec) => spec.id)
  if (platforms.length === 0) return []
  const { results } = await db
    .prepare(`SELECT * FROM posts WHERE status = 'published' AND platform IN (${platforms.map(() => '?').join(', ')}) ORDER BY visibility_checked_at IS NOT NULL, visibility_checked_at`)
    .bind(...platforms)
    .all<PostRow>()
  return results.map(toPost)
}

/** A song's link platforms' posts (one per platform; several for a `multiple` one, oldest first). */
export async function songLinkPosts(db: D1Database, itemId: string): Promise<Post[]> {
  const { results } = await db
    .prepare(`SELECT * FROM posts WHERE item_id = ? AND status = 'published' AND platform IN (${LINK_PLATFORMS.map(() => '?').join(', ')}) ORDER BY created_at`)
    .bind(itemId, ...LINK_PLATFORMS.map((spec) => spec.id))
    .all<PostRow>()
  return results.map(toPost)
}

/** A read page not finished yet (or never read): the daily pass looks at these only. */
export const isUnfinishedPage = (post: Post) => {
  const reading = pageReading(post.options)
  return reading === null || !isCompletePage(reading)
}

const PAGES_PER_PASS = 7
const PAUSE_MS = 4000

/** How long a complete page with every expected store waits before it is read again. */
const COMPLETE_DAYS = 30
/** Past the grace period (Attention), a page still unfinished or missing a store is read this often. */
const OVERDUE_DAYS = 7

/**
 * A read page the daily pass reads: unfinished or missing a store (DistroKid's stores come in over days) every day —
 * weekly once its song is past the grace period (daily reading found nothing; Attention shows it) —, a complete one
 * once a month.
 */
const isDuePage = (post: Post, now: number, overdue: boolean) => {
  const reading = pageReading(post.options)
  const age = reading ? now - Date.parse(reading.readAt) : Infinity
  const spec = linkPlatform(post.platform)
  const open = !reading || !isCompletePage(reading) || Boolean(spec && missingStores(spec, reading).length > 0)
  if (open) return !overdue || age > OVERDUE_DAYS * 86_400_000
  return age > COMPLETE_DAYS * 86_400_000
}

/** The songs past Attention's grace period. */
async function overdueSongs(db: D1Database): Promise<Set<string>> {
  const [{ results }, settings] = await Promise.all([
    db.prepare(`SELECT id, release_submitted_on, release_check FROM items WHERE kind = 'song'`).all<{ id: string; release_submitted_on: string | null; release_check: string | null }>(),
    attentionSettings(db),
  ])
  const now = new Date()
  return new Set(
    results
      .filter((row) => isOverdue({ submittedOn: row.release_submitted_on, releaseCheck: row.release_check ? (JSON.parse(row.release_check) as ReleaseCheck) : null }, settings, now))
      .map((row) => row.id),
  )
}

/**
 * Once a day (cron, apart from the statistics): the due read pages (isDuePage), a few per pass, oldest checked first,
 * a pause between them; stops when the platform turns us away. Any page is also checked by request.
 */
export async function checkUnfinishedPages(env: Env): Promise<void> {
  const now = Date.now()
  const overdue = await overdueSongs(env.DB)
  const due = (await linkPosts(env.DB, true)).filter((post) => isDuePage(post, now, overdue.has(post.itemId))).slice(0, PAGES_PER_PASS)
  let checked = 0
  for (const post of due) {
    if (checked > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    const check = await checkAndRecord(env, post).catch((error: unknown) => {
      console.log(JSON.stringify({ message: 'Link page not checked', post: post.id, error: String(error) }))
      return null
    })
    checked++
    if (check?.refused) {
      console.log(JSON.stringify({ message: 'Link pages: refused, pass stopped', post: post.id, checked }))
      return
    }
  }
  console.log(JSON.stringify({ message: 'Link pages checked', checked, due: due.length }))
}

/** The read link pages (HyperFollow) for a check by request, the longest unchecked first: finished or not. */
export const linkPages = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

linkPages.get('/', async (c) => {
  const pages = await linkPosts(c.env.DB, true)
  return c.json<{ pages: LinkPage[] }>({
    pages: pages.map((post) => ({ itemId: post.itemId, postId: post.id, platform: post.platform, unfinished: isUnfinishedPage(post) })),
  })
})

/** Compares the post with the platform (see PostCheck). */
posts.get('/:id/posts/:postId/check', async (c) => {
  const { id, postId } = c.req.param()
  const post = await loadPost(c.env.DB, id, postId)
  if (!post) return fail(404, 'No such post.')
  try {
    const check = await checkAndRecord(c.env, post)
    // A public YouTube video (published here, taken, or made public by hand) belongs in its playlist.
    if (post.platform === 'youtube' && check.visibility === 'public') await queuePlaylists(c.env, c.get('email'))
    return c.json<{ check: PostCheck }>({ check })
  } catch (error) {
    return upstreamFail(error)
  }
})

/** YouTube: take the video as it is now into the post — title, description, tags, settings. */
posts.post('/:id/posts/:postId/adopt', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const post = await loadPost(db, id, postId)
  if (!post || post.status !== 'published') return fail(404, 'No published post here.')
  if (post.platform !== 'youtube') return fail(501, 'Only YouTube can be read back.')
  const videoId = remoteVideoId(post)
  if (!videoId) return fail(422, 'This post has no YouTube video id.')
  try {
    const video = await youtubeVideo(c.env, videoId)
    if (!video) return fail(404, 'YouTube does not know this video (any more).')
    await db
      .prepare(`UPDATE posts SET title = ?, description = ?, tags = ?, options = ?, remote_id = ?, ${UNSAID}, updated_at = ${NOW} WHERE id = ?`)
      .bind(video.snippet.title, video.snippet.description, JSON.stringify(video.snippet.tags ?? []), JSON.stringify(youtubeOptions(video)), videoId, post.id)
      .run()
    return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
  } catch (error) {
    return upstreamFail(error)
  }
})

/**
 * Deletes a published post's video on YouTube for good (50 units; one already gone counts as deleted),
 * then the post becomes a draft again with its text (see backToDraft).
 */
posts.post('/:id/posts/:postId/delete-remote', async (c) => {
  const { id, postId } = c.req.param()
  const db = c.env.DB
  const post = await loadPost(db, id, postId)
  if (!post || post.status !== 'published') return fail(404, 'No published post here.')
  if (post.platform !== 'youtube') return fail(501, 'Deleting on the platform is only built for YouTube.')
  const videoId = remoteVideoId(post)
  if (!videoId) return fail(422, 'This post has no YouTube video id.')
  const account = await connectedAccount(c.env, 'youtube')
  if (!account) return fail(412, 'YouTube is not connected.')
  if (post.accountId && account.id && post.accountId !== account.id) return fail(409, 'Published from another channel than the one connected now: delete it there.')
  try {
    await deleteYoutubeVideo(c.env, videoId)
  } catch (error) {
    return upstreamFail(error)
  }
  await backToDraft(db, post)
  console.log(JSON.stringify({ message: 'Video deleted on YouTube', item: id, video: videoId, by: c.get('email') }))
  return c.json<{ post: Post }>({ post: (await loadPost(db, id, postId))! })
})

/**
 * Removes a post here: a draft, or with ?forget=1 a post that went out (it stays
 * on the platform; its statistics here go with it). The song's link stays, except a link
 * platform's: there the link is all the post is. The log keeps it.
 */
posts.delete('/:id/posts/:postId', async (c) => {
  const { id, postId } = c.req.param()
  const post = await loadPost(c.env.DB, id, postId)
  if (!post) return fail(404, 'No such post.')
  if (post.status !== 'draft' && c.req.query('forget') !== '1') return fail(409, 'Only a draft can be removed (or forget a published one).')
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id),
    ...(linkPlatform(post.platform) ? [c.env.DB.prepare('DELETE FROM item_links WHERE item_id = ? AND url = ?').bind(id, post.remoteUrl ?? '')] : []),
  ])
  // A platform of several posts (X): the song's link goes to the oldest one left, if the site showed this one.
  if (linkPlatform(post.platform)?.multiple) {
    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO item_links (id, item_id, platform, url)
       SELECT ?, item_id, platform, remote_url FROM posts WHERE item_id = ? AND platform = ? AND status = 'published' AND remote_url IS NOT NULL ORDER BY created_at LIMIT 1`,
    )
      .bind(crypto.randomUUID(), id, post.platform)
      .run()
  }
  console.log(JSON.stringify({ message: 'Post removed', item: id, platform: post.platform, status: post.status, by: c.get('email') }))
  return c.body(null, 204)
})

/** Every post's visibility in short, for the songs list's filters (one query, no platform calls). */
export const postReach = new Hono<AdminEnv>()

postReach.get('/', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM posts ORDER BY item_id, created_at').all<PostRow>()
  return c.json<{ posts: PostReach[] }>({
    posts: results.map(toPost).map((post) => ({
      itemId: post.itemId,
      postId: post.id,
      platform: post.platform,
      visibility: postVisibility(post),
      checkedAt: post.status === 'draft' ? null : post.visibilityCheckedAt,
    })),
  })
})
