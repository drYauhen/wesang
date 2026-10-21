import { youtubeAccessToken } from './google.ts'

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
  const { privacy, madeForKids, categoryId, publishAt } = input.options

  const res = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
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
      },
      status: {
        privacyStatus: publishAt ? 'private' : (privacy ?? 'private'),
        selfDeclaredMadeForKids: madeForKids === true,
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
