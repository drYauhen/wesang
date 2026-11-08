import { Hono, type Context } from 'hono'
import {
  LIMITS,
  settingsFromRows,
  songSlug,
  validateItemInput,
  youtubeVideoId,
  type AdminItemResponse,
  type ErrorResponse,
  type LinkInput,
  type OptionValues,
  type PostCandidate,
  type SourceListResponse,
  type SourceVideo,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { importCover } from './covers.ts'
import { connectedAccount } from './distribute/accounts.ts'
import { NotConnectedError, youtubeAccessToken } from './distribute/google.ts'
import { instagramOwnVideos, type InstagramMediaItem } from './distribute/instagram.ts'
import { tiktokOwnVideos, type TiktokVideo } from './distribute/tiktok.ts'
import { importYoutubeFrames } from './hover.ts'
import { createItem, loadItem } from './items.ts'
import { channelUploads, isShort, playlistVideoIds, videoDetails, YoutubeApiError, type VideoDetails, type YoutubeAuth } from './youtube-api.ts'

// "New song from…": list a platform's own videos (marking the ones a song
// already has), then create a song from one — title, text, date, tags, cover,
// frames, its link and a published post for that platform. New songs start
// hidden. One video per request keeps each call under the Workers subrequest
// limit (data + Shorts check + cover + up to 12 frame tries).

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const SHORT_MAX_SECONDS = 180
const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

const fail = (c: Context<AdminEnv>, status: 404 | 409 | 412 | 422 | 501 | 502, error: string) => c.json<ErrorResponse>({ error }, status)

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** Remote id → song id, from the posts and the song links of a platform. */
async function knownVideos(db: D1Database, platform: string): Promise<Map<string, string>> {
  const linkPlatforms = platform === 'youtube' ? ['youtube', 'youtube-shorts', 'youtube-music'] : [platform]
  const [posts, links] = await db.batch<{ item_id: string; remote_id: string | null; url: string | null }>([
    db.prepare('SELECT item_id, remote_id, remote_url AS url FROM posts WHERE platform = ?').bind(platform),
    db
      .prepare(`SELECT item_id, NULL AS remote_id, url FROM item_links WHERE platform IN (${linkPlatforms.map(() => '?').join(', ')})`)
      .bind(...linkPlatforms),
  ])
  const map = new Map<string, string>()
  for (const row of [...posts.results, ...links.results]) {
    if (row.remote_id) map.set(row.remote_id, row.item_id)
    const fromUrl = row.url && (platform === 'youtube' ? youtubeVideoId(row.url) : platform === 'tiktok' ? tiktokVideoId(row.url) : row.url)
    if (fromUrl) map.set(fromUrl, row.item_id)
  }
  return map
}

/** https://www.tiktok.com/@user/video/7412…?is_from_webapp=1 → 7412… */
const tiktokVideoId = (url: string) => /\/video\/(\d+)/.exec(url)?.[1] ?? null

/** The connected channel's token, else the API key with the channel from Settings (public videos only). */
async function youtubeSource(env: Env): Promise<{ auth: YoutubeAuth; channel: string | 'mine'; ownOnly: boolean }> {
  try {
    const { accessToken } = await youtubeAccessToken(env)
    return { auth: { token: accessToken }, channel: 'mine', ownOnly: true }
  } catch (error) {
    if (!(error instanceof NotConnectedError)) throw error
  }
  const key = (env as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
  if (!key) throw new NotConnectedError('Connect YouTube in Settings (or add a YOUTUBE_API_KEY).')
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const channel = settingsFromRows(results).youtubeChannel
  if (!channel) throw new NotConnectedError('Connect YouTube in Settings, or set the YouTube channel there.')
  return { auth: { key }, channel, ownOnly: false }
}

const youtubeUrl = (id: string, short: boolean) => (short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`)

/** First line of a caption without hashtags: a title for platforms that have none. */
function captionTitle(caption: string, fallback: string) {
  const line = caption
    .split('\n')
    .map((row) => row.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '').trim())
    .find(Boolean)
  return truncate(line ?? fallback, LIMITS.title)
}

/** A caption split for the song: its text without hashtag-only lines, and the hashtags as tags. */
function splitCaption(caption: string) {
  const tags = [...caption.matchAll(/(?:^|\s)#([\p{L}\p{N}_]+)/gu)].map((match) => match[1])
  const text = caption
    .split('\n')
    .filter((row) => !/^(\s*#[\p{L}\p{N}_]+)+\s*$/u.test(row))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { text, tags: [...new Set(tags)] }
}

const instagramVideo = (media: InstagramMediaItem, itemId: string | null): SourceVideo => ({
  remoteId: media.id,
  title: captionTitle(media.caption ?? '', `Reel ${media.timestamp?.slice(0, 10) ?? ''}`.trim()),
  description: media.caption ?? '',
  publishedAt: media.timestamp?.slice(0, 10) ?? null,
  thumbnailUrl: media.thumbnail_url ?? null,
  durationSeconds: null,
  privacy: null,
  url: media.permalink ?? '',
  itemId,
})

const tiktokSource = (video: TiktokVideo, itemId: string | null): SourceVideo => {
  const description = video.video_description ?? ''
  const date = video.create_time ? new Date(video.create_time * 1000).toISOString().slice(0, 10) : null
  return {
    remoteId: video.id,
    title: video.title?.trim() ? truncate(video.title.trim(), LIMITS.title) : captionTitle(description, `TikTok ${date ?? ''}`.trim()),
    description,
    publishedAt: date,
    thumbnailUrl: video.cover_image_url ?? null,
    durationSeconds: video.duration ?? null,
    privacy: null,
    // Without the tracking query.
    url: video.share_url ? video.share_url.split('?')[0] : '',
    itemId,
  }
}

/** Letters and digits only, lower case, single spaces: a title and a caption compared as words. */
const words = (text: string) => ` ${songSlug(text).replaceAll('-', ' ')} `

/** A platform's own videos, each with the song that has it (if any); null = listing it is not built. */
async function platformVideos(env: Env, platform: string): Promise<{ accountName: string | null; videos: SourceVideo[]; note: string | null } | null> {
  if (platform === 'youtube') {
    const { auth, channel, ownOnly } = await youtubeSource(env)
    const { title, uploads } = await channelUploads(channel, auth)
    const details = await videoDetails(await playlistVideoIds(uploads, auth), auth)
    const known = await knownVideos(env.DB, 'youtube')
    return {
      accountName: title,
      videos: details
        .filter((video) => ownOnly || video.privacy === 'public')
        .map((video) => ({
          remoteId: video.id,
          title: video.title,
          description: video.description,
          publishedAt: video.publishedAt,
          thumbnailUrl: video.thumbnailUrl,
          durationSeconds: video.durationSeconds,
          privacy: video.privacy,
          url: youtubeUrl(video.id, false),
          itemId: known.get(video.id) ?? null,
        })),
      note: ownOnly ? null : 'Public videos only (API key). Connect YouTube in Settings to see private and unlisted ones too.',
    }
  }
  if (platform === 'instagram') {
    const { username, media } = await instagramOwnVideos(env)
    const known = await knownVideos(env.DB, 'instagram')
    return {
      accountName: username ? `@${username}` : null,
      videos: media.map((item) => instagramVideo(item, known.get(item.id) ?? (item.permalink ? (known.get(item.permalink) ?? null) : null))),
      note: null,
    }
  }
  if (platform === 'tiktok') {
    const known = await knownVideos(env.DB, 'tiktok')
    const videos = await tiktokOwnVideos(env)
    const account = await connectedAccount(env, 'tiktok').catch(() => null)
    return {
      accountName: account?.name ?? null,
      videos: videos.map((video) => tiktokSource(video, known.get(video.id) ?? null)),
      note: 'Public videos only: drafts and private videos are not listed by TikTok.',
    }
  }
  return null
}

const OTHER_CANDIDATES = 10

/**
 * The account's videos that may be this post — published there by hand, or before the app: on no song yet; those
 * whose title or caption has the song's title first, then the newest others. null = finding is not built for it.
 */
export async function postCandidates(env: Env, platform: string, title: string): Promise<{ candidates: PostCandidate[]; note: string | null } | null> {
  const listed = await platformVideos(env, platform)
  if (!listed) return null
  const name = words(title)
  const free = listed.videos
    .filter((video) => !video.itemId && video.url)
    .map(
      (video): PostCandidate => ({
        remoteId: video.remoteId,
        url: video.url,
        title: video.title,
        caption: video.description,
        publishedAt: video.publishedAt,
        thumbnailUrl: video.thumbnailUrl,
        durationSeconds: video.durationSeconds,
        privacy: video.privacy,
        byTitle: name.trim() !== '' && words(`${video.title} ${video.description}`).includes(name),
      }),
    )
    .sort((a, b) => Number(b.byTitle) - Number(a.byTitle) || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  const byTitle = free.filter((candidate) => candidate.byTitle)
  return { candidates: [...byTitle, ...free.filter((candidate) => !candidate.byTitle).slice(0, OTHER_CANDIDATES)], note: listed.note }
}

/** Creates the song and its published post; returns the song id. */
async function createSong(
  env: Env,
  input: { platform: string; title: string; text: string; postText: string; publishedAt: string | null; tags: string[]; link: LinkInput; post: { remoteId: string; url: string; options: OptionValues; title: string; tags: string[] } },
) {
  const valid = validateItemInput({
    kind: 'song',
    isPublished: false,
    title: truncate(input.title, LIMITS.title),
    description: truncate(input.text, LIMITS.description) || null,
    publishedAt: input.publishedAt,
    tags: input.tags,
    links: [input.link],
  })
  if (!valid.ok) throw new Error(`The ${input.platform} data did not pass validation: ${Object.values(valid.errors).join(' ')}`)
  const id = await createItem(env.DB, valid.value)
  const account = await connectedAccount(env, input.platform).catch(() => null)
  await env.DB.prepare(
    `INSERT INTO posts (id, item_id, platform, title, description, tags, options, status, remote_id, remote_url, published_at, account_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, COALESCE(?, ${NOW}), ?)`,
  )
    .bind(
      crypto.randomUUID(),
      id,
      input.platform,
      input.post.title,
      input.postText,
      JSON.stringify(input.post.tags),
      JSON.stringify(input.post.options),
      input.post.remoteId,
      input.post.url,
      input.publishedAt,
      account?.id ?? null,
    )
    .run()
  return id
}

export const sources = new Hono<AdminEnv>()

sources.get('/:platform', async (c) => {
  const platform = c.req.param('platform')
  try {
    const listed = await platformVideos(c.env, platform)
    if (listed) {
      return c.json<SourceListResponse>({
        platform,
        ...listed,
        waiting:
          platform === 'tiktok'
            ? (
                await c.env.DB.prepare(
                  `SELECT i.id AS itemId, p.id AS postId, i.title || CASE WHEN p.label <> '' THEN ' · ' || p.label ELSE '' END AS title
                   FROM posts p JOIN items i ON i.id = p.item_id WHERE p.platform = 'tiktok' AND p.status = 'sent' ORDER BY p.updated_at DESC`,
                ).all<{ itemId: string; postId: string; title: string }>()
              ).results
            : [],
      })
    }
    return fail(c, 501, `Starting a song from ${platform} is not built yet.`)
  } catch (error) {
    if (error instanceof NotConnectedError) return fail(c, 412, error.message)
    if (error instanceof YoutubeApiError || error instanceof Error) return fail(c, 502, error.message)
    throw error
  }
})

/** Creates a song from one of the platform's videos. Returns the song. */
sources.post('/:platform/:remoteId', async (c) => {
  const { platform, remoteId } = c.req.param()
  const db = c.env.DB
  try {
    if (platform === 'youtube') {
      if ((await knownVideos(db, 'youtube')).get(remoteId)) return fail(c, 409, 'A song already has this video.')
      const { auth, ownOnly } = await youtubeSource(c.env)
      const [details]: Array<VideoDetails | undefined> = await videoDetails([remoteId], auth)
      if (!details || (!ownOnly && details.privacy !== 'public')) return fail(c, 404, 'No such YouTube video.')
      const short =
        details.privacy === 'public' && details.durationSeconds !== null && details.durationSeconds <= SHORT_MAX_SECONDS && (await isShort(remoteId))
      const url = youtubeUrl(remoteId, short)
      const id = await createSong(c.env, {
        platform,
        title: details.title,
        text: details.description,
        postText: details.description,
        publishedAt: details.publishedAt,
        tags: details.tags,
        link: { platform: short ? 'youtube-shorts' : 'youtube', url, sortOrder: null },
        post: {
          remoteId,
          url,
          title: details.title,
          tags: details.tags,
          options: { privacy: details.privacy, madeForKids: details.madeForKids ?? false, categoryId: details.categoryId, publishAt: null },
        },
      })
      // Cover and frames are best effort: the song exists either way.
      if (details.thumbnailUrl) await importCover(c.env, id, details.thumbnailUrl)
      await importYoutubeFrames(c.env, id, remoteId, [])
      console.log(JSON.stringify({ message: 'Song from YouTube', id, videoId: remoteId, short, by: c.get('email') }))
      return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! }, 201)
    }

    if (platform === 'instagram') {
      const known = await knownVideos(db, 'instagram')
      const { media } = await instagramOwnVideos(c.env)
      const item = media.find((candidate) => candidate.id === remoteId)
      if (!item) return fail(c, 404, 'No such Reel on the connected account.')
      if (known.get(item.id) || (item.permalink && known.get(item.permalink))) return fail(c, 409, 'A song already has this Reel.')
      const video = instagramVideo(item, null)
      const { text, tags } = splitCaption(video.description)
      const id = await createSong(c.env, {
        platform,
        title: video.title,
        text,
        postText: video.description,
        publishedAt: video.publishedAt,
        tags,
        link: { platform: 'instagram', url: video.url, sortOrder: null },
        post: { remoteId: item.id, url: video.url, title: '', tags: [], options: { shareToFeed: true } },
      })
      if (video.thumbnailUrl) await importCover(c.env, id, video.thumbnailUrl)
      console.log(JSON.stringify({ message: 'Song from Instagram', id, mediaId: item.id, by: c.get('email') }))
      return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! }, 201)
    }

    if (platform === 'tiktok') {
      if ((await knownVideos(db, 'tiktok')).get(remoteId)) return fail(c, 409, 'A song already has this TikTok.')
      const found = (await tiktokOwnVideos(c.env)).find((candidate) => candidate.id === remoteId)
      if (!found) return fail(c, 404, 'No such public video on the connected TikTok account.')
      const video = tiktokSource(found, null)
      if (!video.url) return fail(c, 502, 'TikTok gave no link for this video.')
      const { text, tags } = splitCaption(video.description)
      const id = await createSong(c.env, {
        platform,
        title: video.title,
        text,
        postText: video.description,
        publishedAt: video.publishedAt,
        tags,
        link: { platform: 'tiktok', url: video.url, sortOrder: null },
        post: { remoteId: found.id, url: video.url, title: '', tags: [], options: {} },
      })
      if (video.thumbnailUrl) await importCover(c.env, id, video.thumbnailUrl)
      console.log(JSON.stringify({ message: 'Song from TikTok', id, videoId: found.id, by: c.get('email') }))
      return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! }, 201)
    }
    return fail(c, 501, `Starting a song from ${platform} is not built yet.`)
  } catch (error) {
    if (error instanceof NotConnectedError) return fail(c, 412, error.message)
    if (error instanceof Error) return fail(c, 502, error.message)
    throw error
  }
})
