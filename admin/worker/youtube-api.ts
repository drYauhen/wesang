// YouTube Data API v3 (API key, public data only). Each call below costs 1 quota unit.

const API = 'https://www.googleapis.com/youtube/v3'

export class YoutubeApiError extends Error {}

async function get<T>(path: string, params: Record<string, string>, key: string): Promise<T> {
  const url = `${API}/${path}?${new URLSearchParams({ ...params, key })}`
  const res = await fetch(url)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new YoutubeApiError(body?.error?.message ?? `YouTube Data API: HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export interface VideoDetails {
  id: string
  title: string
  description: string
  publishedAt: string | null
  durationSeconds: number | null
  privacy: string | null
  thumbnailUrl: string | null
}

interface Thumbs {
  maxres?: { url: string }
  standard?: { url: string }
  high?: { url: string }
  medium?: { url: string }
}

/** "PT1H2M3S" → 3723. */
export function isoDurationSeconds(value: string | undefined): number | null {
  const match = value?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  if (!match) return null
  const [, d, h, m, s] = match.map((part) => Number(part ?? 0))
  return d * 86400 + h * 3600 + m * 60 + s
}

/** Channel title and its uploads playlist, by handle (@wesang) or id (UC…). */
export async function channelUploads(channel: string, key: string) {
  const params: Record<string, string> = { part: 'snippet,contentDetails' }
  if (channel.startsWith('@')) params.forHandle = channel
  else params.id = channel
  const data = await get<{
    items?: Array<{ snippet: { title: string }; contentDetails: { relatedPlaylists: { uploads: string } } }>
  }>('channels', params, key)
  const item = data.items?.[0]
  if (!item) throw new YoutubeApiError(`YouTube has no channel ${channel}.`)
  return { title: item.snippet.title, uploads: item.contentDetails.relatedPlaylists.uploads }
}

/** Video ids of a playlist, newest first, up to `limit`. */
export async function playlistVideoIds(playlistId: string, key: string, limit = 500): Promise<string[]> {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const data = await get<{ items?: Array<{ contentDetails: { videoId: string } }>; nextPageToken?: string }>(
      'playlistItems',
      { part: 'contentDetails', playlistId, maxResults: '50', ...(pageToken ? { pageToken } : {}) },
      key,
    )
    ids.push(...(data.items ?? []).map((item) => item.contentDetails.videoId))
    pageToken = data.nextPageToken
  } while (pageToken && ids.length < limit)
  return ids.slice(0, limit)
}

/** Details of up to any number of videos (50 per call). */
export async function videoDetails(ids: string[], key: string): Promise<VideoDetails[]> {
  const out: VideoDetails[] = []
  for (let i = 0; i < ids.length; i += 50) {
    const data = await get<{
      items?: Array<{
        id: string
        snippet: { title: string; description: string; publishedAt?: string; thumbnails?: Thumbs }
        contentDetails?: { duration?: string }
        status?: { privacyStatus?: string }
      }>
    }>('videos', { part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(',') }, key)
    for (const item of data.items ?? []) {
      const t = item.snippet.thumbnails
      out.push({
        id: item.id,
        title: item.snippet.title,
        description: item.snippet.description,
        publishedAt: item.snippet.publishedAt ? item.snippet.publishedAt.slice(0, 10) : null,
        durationSeconds: isoDurationSeconds(item.contentDetails?.duration),
        privacy: item.status?.privacyStatus ?? null,
        thumbnailUrl: (t?.maxres ?? t?.standard ?? t?.high ?? t?.medium)?.url ?? null,
      })
    }
  }
  return out
}

/**
 * Shorts are not flagged by the API. A /shorts/<id> URL answers 200 for a Short and
 * redirects for a normal video (unofficial, but stable for years).
 */
export async function isShort(id: string): Promise<boolean> {
  const res = await fetch(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual' })
  return res.status === 200
}
