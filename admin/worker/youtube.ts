import { Hono, type Context } from 'hono'
import {
  LIMITS,
  settingsFromRows,
  validateItemInput,
  youtubeVideoId,
  type AdminItemResponse,
  type ErrorResponse,
  type YoutubeVideo,
  type YoutubeVideosResponse,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { importCover } from './covers.ts'
import { importYoutubeFrames } from './hover.ts'
import { createItem, loadItem } from './items.ts'
import { channelUploads, isShort, playlistVideoIds, videoDetails, YoutubeApiError } from './youtube-api.ts'

// Import from the configured YouTube channel: list its public videos, then create
// one item per video with everything the Fetch buttons would fill. Imported items
// start hidden. One video per request keeps each call under the Workers
// subrequest limit (data + Shorts check + cover + up to 9 frame tries).

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const SHORT_MAX_SECONDS = 180

const fail = (c: Context<AdminEnv>, status: 404 | 409 | 412 | 502, error: string) => c.json<ErrorResponse>({ error }, status)

function apiKey(env: Env): string | undefined {
  return (env as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
}

/** YouTube video id → id of the item that links to it. */
async function linkedVideos(db: D1Database): Promise<Map<string, string>> {
  const { results } = await db
    .prepare(`SELECT item_id, url FROM item_links WHERE platform IN ('youtube', 'youtube-shorts', 'youtube-music')`)
    .all<{ item_id: string; url: string }>()
  const map = new Map<string, string>()
  for (const { item_id, url } of results) {
    const id = youtubeVideoId(url)
    if (id) map.set(id, item_id)
  }
  return map
}

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

export const youtube = new Hono<AdminEnv>()

youtube.get('/videos', async (c) => {
  const key = apiKey(c.env)
  if (!key) return fail(c, 412, 'Add a YOUTUBE_API_KEY secret to the admin Worker first (see README).')
  const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const channel = settingsFromRows(results).youtubeChannel
  if (!channel) return fail(c, 412, 'Set the YouTube channel in Settings first.')

  try {
    const { title, uploads } = await channelUploads(channel, key)
    const details = await videoDetails(await playlistVideoIds(uploads, key), key)
    const linked = await linkedVideos(c.env.DB)
    const videos: YoutubeVideo[] = details
      .filter((video) => video.privacy === 'public')
      .map((video) => ({
        videoId: video.id,
        title: video.title,
        publishedAt: video.publishedAt,
        thumbnailUrl: video.thumbnailUrl,
        durationSeconds: video.durationSeconds,
        itemId: linked.get(video.id) ?? null,
      }))
    return c.json<YoutubeVideosResponse>({ channelTitle: title, videos })
  } catch (error) {
    if (error instanceof YoutubeApiError) return fail(c, 502, error.message)
    throw error
  }
})

youtube.post('/import/:videoId', async (c) => {
  const key = apiKey(c.env)
  if (!key) return fail(c, 412, 'Add a YOUTUBE_API_KEY secret to the admin Worker first (see README).')
  const videoId = c.req.param('videoId')
  const db = c.env.DB

  const existing = (await linkedVideos(db)).get(videoId)
  if (existing) return fail(c, 409, 'This video is already in the admin.')

  let details
  try {
    ;[details] = await videoDetails([videoId], key)
  } catch (error) {
    if (error instanceof YoutubeApiError) return fail(c, 502, error.message)
    throw error
  }
  if (!details || details.privacy !== 'public') return fail(c, 404, 'No public YouTube video with this id.')

  const short = details.durationSeconds !== null && details.durationSeconds <= SHORT_MAX_SECONDS && (await isShort(videoId))
  const input = validateItemInput({
    kind: 'song',
    isPublished: false,
    title: truncate(details.title, LIMITS.title),
    description: truncate(details.description, LIMITS.description),
    publishedAt: details.publishedAt,
    tags: [],
    links: [
      {
        platform: short ? 'youtube-shorts' : 'youtube',
        url: short ? `https://www.youtube.com/shorts/${videoId}` : `https://www.youtube.com/watch?v=${videoId}`,
        sortOrder: null,
      },
    ],
  })
  if (!input.ok) return c.json<ErrorResponse>({ error: 'YouTube data did not pass validation', fields: input.errors }, 502)

  const id = await createItem(db, input.value)
  // Cover and frames are best effort: the item exists either way.
  if (details.thumbnailUrl) await importCover(c.env, id, details.thumbnailUrl)
  await importYoutubeFrames(c.env, id, videoId, [])

  console.log(JSON.stringify({ message: 'Imported from YouTube', id, videoId, short, by: c.get('email') }))
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! }, 201)
})
