import { VIDEO_LANGUAGES, type RemoteVideo } from '@wesang/shared'
import { NotConnectedError, youtubeAccessToken } from './google.ts'

// YouTube adapter (delivery: browser-direct). The Worker opens a resumable upload
// session with the metadata and its own token; the browser then PUTs the file to
// the session URL. The Google token never reaches the browser and the video never
// passes through Cloudflare.

export interface YoutubeUploadInput {
  title: string
  description: string
  tags: string[]
  options: Record<string, string | boolean | null>
  size: number
  type: string
  /** The admin's origin: Google allows CORS on the session URL for this origin only. */
  origin: string
}

export async function startYoutubeUpload(env: Env, input: YoutubeUploadInput): Promise<string> {
  const { accessToken } = await youtubeAccessToken(env)
  const { privacy, madeForKids, categoryId, publishAt, syntheticMedia, notifySubscribers, language, audioLanguage } = input.options

  const query = new URLSearchParams({ uploadType: 'resumable', part: 'snippet,status' })
  if (notifySubscribers === false) query.set('notifySubscribers', 'false')
  const res = await fetch(`https://www.googleapis.com/upload/youtube/v3/videos?${query}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json; charset=UTF-8',
      'x-upload-content-length': String(input.size),
      'x-upload-content-type': input.type || 'video/*',
      origin: input.origin,
    },
    body: JSON.stringify({
      snippet: {
        title: input.title,
        description: input.description,
        tags: input.tags,
        categoryId: categoryId ?? '10',
        ...(language ? { defaultLanguage: language } : {}),
        ...(audioLanguage ? { defaultAudioLanguage: audioLanguage } : {}),
      },
      status: {
        privacyStatus: publishAt ? 'private' : (privacy ?? 'private'),
        selfDeclaredMadeForKids: madeForKids === true,
        containsSyntheticMedia: syntheticMedia !== false,
        ...(publishAt ? { publishAt: new Date(String(publishAt)).toISOString() } : {}),
      },
    }),
  })

  const sessionUrl = res.headers.get('location')
  if (!res.ok || !sessionUrl) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error(body?.error?.message ?? `YouTube refused the upload (HTTP ${res.status}).`)
  }
  return sessionUrl
}

/** Upload status of an own video (works for private ones with the owner's token). */
export async function youtubeVideoStatus(env: Env, videoId: string) {
  const { accessToken } = await youtubeAccessToken(env)
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(videoId)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  })
  const data = (await res.json().catch(() => null)) as { items?: Array<{ status: { uploadStatus: string; privacyStatus: string } }> } | null
  return data?.items?.[0]?.status ?? null
}

export interface VideoResource {
  id: string
  snippet: Record<string, unknown> & { title: string; description: string; tags?: string[]; categoryId: string }
  status: Record<string, unknown> & { privacyStatus: string; selfDeclaredMadeForKids?: boolean; madeForKids?: boolean; publishAt?: string; containsSyntheticMedia?: boolean }
  /** ISO 8601 duration ("PT45S"). */
  contentDetails?: { duration?: string }
  /** The uploaded file (owner only); may be missing while YouTube processes it. */
  fileDetails?: { videoStreams?: Array<{ widthPixels?: number; heightPixels?: number; rotation?: string }> }
}

/** The video's frame as it plays (a rotated stream swaps width and height) and its length; null when YouTube tells neither. */
export function youtubeShape(video: VideoResource): RemoteVideo | null {
  const stream = video.fileDetails?.videoStreams?.[0]
  const turned = stream?.rotation === 'clockwise' || stream?.rotation === 'counterClockwise'
  const width = (turned ? stream?.heightPixels : stream?.widthPixels) ?? null
  const height = (turned ? stream?.widthPixels : stream?.heightPixels) ?? null
  const parts = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(video.contentDetails?.duration ?? '')
  const durationSeconds = parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0) : null
  return width && height ? { width, height, durationSeconds } : null
}

/** Fields videos.update keeps from the current video (sending a part replaces all of it). */
const SNIPPET_WRITABLE = ['title', 'description', 'tags', 'categoryId', 'defaultLanguage', 'defaultAudioLanguage'] as const
const STATUS_WRITABLE = ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'publishAt', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'] as const

const pick = (source: Record<string, unknown>, keys: readonly string[]) =>
  Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]))

async function youtubeError(res: Response, fallback: string): Promise<Error> {
  const body = (await res.json().catch(() => null)) as { error?: { message?: string; errors?: Array<{ reason?: string }> } } | null
  const reason = body?.error?.errors?.[0]?.reason
  if (res.status === 403 && (reason === 'insufficientPermissions' || reason === 'forbidden' || /scope/i.test(body?.error?.message ?? ''))) {
    return new NotConnectedError('This needs a new YouTube permission: reconnect YouTube in Settings → Platforms.')
  }
  return new Error(body?.error?.message ?? `${fallback} (HTTP ${res.status}).`)
}

/** An own video as YouTube has it now: snippet, status, its length and file (still 1 unit). */
export async function youtubeVideo(env: Env, videoId: string): Promise<VideoResource | null> {
  const { accessToken } = await youtubeAccessToken(env)
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,status,contentDetails,fileDetails&id=${encodeURIComponent(videoId)}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw await youtubeError(res, 'YouTube refused to read the video')
  const data = (await res.json()) as { items?: VideoResource[] }
  return data.items?.[0] ?? null
}

export interface YoutubeChange {
  title: string
  description: string
  tags: string[]
  options: Record<string, string | boolean | null>
}

/** The body of videos.update: the current writable fields with our changes on top (a part sent is replaced whole). */
export function youtubeUpdateBody(current: VideoResource, change: YoutubeChange) {
  const { privacy, madeForKids, categoryId, publishAt, syntheticMedia, language, audioLanguage } = change.options
  const snippet: Record<string, unknown> = { ...pick(current.snippet, SNIPPET_WRITABLE), title: change.title, description: change.description, tags: change.tags }
  if (typeof categoryId === 'string') snippet.categoryId = categoryId
  // "Not set" leaves YouTube's value as it is (it cannot be cleared to nothing).
  if (typeof language === 'string' && language) snippet.defaultLanguage = language
  if (typeof audioLanguage === 'string' && audioLanguage) snippet.defaultAudioLanguage = audioLanguage
  const status: Record<string, unknown> = { ...pick(current.status, STATUS_WRITABLE) }
  if (typeof privacy === 'string') status.privacyStatus = privacy
  if (typeof madeForKids === 'boolean') status.selfDeclaredMadeForKids = madeForKids
  if (typeof syntheticMedia === 'boolean') status.containsSyntheticMedia = syntheticMedia
  // A schedule only exists for private videos that are not out yet.
  if (status.privacyStatus === 'private' && typeof publishAt === 'string' && Date.parse(publishAt) > Date.now()) status.publishAt = new Date(publishAt).toISOString()
  else delete status.publishAt
  return { id: current.id, snippet, status }
}

/** Changes the text and our options of a published video; everything else stays as it is. */
export async function updateYoutubeVideo(env: Env, videoId: string, change: YoutubeChange): Promise<VideoResource> {
  const current = await youtubeVideo(env, videoId)
  if (!current) throw new Error('YouTube does not know this video (any more).')
  const { accessToken } = await youtubeAccessToken(env)
  const res = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,status', {
    method: 'PUT',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(youtubeUpdateBody(current, change)),
  })
  if (!res.ok) throw await youtubeError(res, 'YouTube refused the update')
  return (await res.json()) as VideoResource
}

/**
 * Our YouTube options from the video as it is now (to start editing from the truth). `syntheticMedia` is null when
 * YouTube does not say (it may leave `containsSyntheticMedia` out of what it returns): never read that as "off".
 */
export function youtubeOptions(video: VideoResource): Record<string, string | boolean | null> {
  const publishAt = video.status.publishAt && Date.parse(video.status.publishAt) > Date.now() ? video.status.publishAt : null
  return {
    privacy: video.status.privacyStatus,
    madeForKids: video.status.selfDeclaredMadeForKids ?? video.status.madeForKids ?? false,
    categoryId: video.snippet.categoryId,
    publishAt,
    syntheticMedia: typeof video.status.containsSyntheticMedia === 'boolean' ? video.status.containsSyntheticMedia : null,
    language: knownLanguage(video.snippet.defaultLanguage),
    audioLanguage: knownLanguage(video.snippet.defaultAudioLanguage),
  }
}

/** YouTube's language (e.g. 'en-US') as one of ours ('en'); '' when we do not offer it. */
function knownLanguage(value: unknown): string {
  if (typeof value !== 'string' || !value) return ''
  const ids = VIDEO_LANGUAGES.map((language) => language.id)
  return ids.includes(value) ? value : ids.includes(value.split('-')[0]) ? value.split('-')[0] : ''
}

/** The connected channel's playlists (for "Add to playlist"; 1 quota unit per 50). */
export async function youtubePlaylists(env: Env): Promise<Array<{ id: string; label: string }>> {
  const { accessToken } = await youtubeAccessToken(env)
  const playlists: Array<{ id: string; label: string }> = []
  let pageToken = ''
  for (let page = 0; page < 4; page++) {
    const query = new URLSearchParams({ part: 'snippet', mine: 'true', maxResults: '50', ...(pageToken ? { pageToken } : {}) })
    const res = await fetch(`https://www.googleapis.com/youtube/v3/playlists?${query}`, { headers: { authorization: `Bearer ${accessToken}` } })
    if (!res.ok) throw await youtubeError(res, 'YouTube refused the playlists')
    const data = (await res.json()) as { items?: Array<{ id: string; snippet: { title: string } }>; nextPageToken?: string }
    playlists.push(...(data.items ?? []).map((item) => ({ id: item.id, label: item.snippet.title })))
    if (!data.nextPageToken) break
    pageToken = data.nextPageToken
  }
  return playlists
}

/** Adds an own video to an own playlist (50 quota units). */
export async function addToYoutubePlaylist(env: Env, playlistId: string, videoId: string) {
  const { accessToken } = await youtubeAccessToken(env)
  const res = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } }),
  })
  if (!res.ok) throw await youtubeError(res, 'YouTube refused to add the video to the playlist')
}

/** Current totals of up to 50 own videos (Data API, real time). */
export async function youtubeVideoTotals(env: Env, videoIds: string[]) {
  const { accessToken } = await youtubeAccessToken(env)
  // status comes in the same call (still 1 unit): the run also learns each video's visibility.
  // snippet only for publishedAt (when it was made public): the fields filter keeps the answer small.
  const fields = 'items(id,statistics,status(privacyStatus,publishAt),snippet/publishedAt)'
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics,status,snippet&fields=${encodeURIComponent(fields)}&id=${videoIds.slice(0, 50).map(encodeURIComponent).join(',')}`, {
    headers: { authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw await youtubeError(res, 'YouTube refused the statistics')
  const data = (await res.json()) as {
    items?: Array<{ id: string; statistics: { viewCount?: string; likeCount?: string; commentCount?: string }; status?: { privacyStatus?: string; publishAt?: string }; snippet?: { publishedAt?: string } }>
  }
  return (data.items ?? []).map((item) => ({
    id: item.id,
    privacy: item.status?.privacyStatus ?? null,
    publishAt: item.status?.publishAt && Date.parse(item.status.publishAt) > Date.now() ? item.status.publishAt : null,
    publishedAt: item.snippet?.publishedAt ?? null,
    views: item.statistics.viewCount === undefined ? null : Number(item.statistics.viewCount),
    likes: item.statistics.likeCount === undefined ? null : Number(item.statistics.likeCount),
    comments: item.statistics.commentCount === undefined ? null : Number(item.statistics.commentCount),
  }))
}

/** Numbers per day of one own video (YouTube Analytics; days in Pacific time; the last ~3 days are not ready yet). */
export async function youtubeDailyStats(env: Env, videoId: string, startDate: string, endDate: string) {
  const { accessToken } = await youtubeAccessToken(env)
  const params = new URLSearchParams({
    ids: 'channel==MINE',
    startDate,
    endDate,
    metrics: 'views,likes,comments,shares,estimatedMinutesWatched',
    dimensions: 'day',
    filters: `video==${videoId}`,
    sort: 'day',
  })
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, { headers: { authorization: `Bearer ${accessToken}` } })
  if (!res.ok) throw await youtubeError(res, 'YouTube Analytics refused the report')
  const data = (await res.json()) as { rows?: Array<[string, number, number, number, number, number]> }
  return (data.rows ?? []).map(([day, views, likes, comments, shares, minutes]) => ({ day, views, likes, comments, shares, minutesWatched: minutes }))
}

/** Deletes an own video on YouTube for good (50 units); one that is not there any more counts as deleted. */
export async function deleteYoutubeVideo(env: Env, videoId: string): Promise<void> {
  const { accessToken } = await youtubeAccessToken(env)
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok && res.status !== 404) throw await youtubeError(res, 'YouTube refused to delete the video')
}
