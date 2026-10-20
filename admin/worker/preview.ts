import { youtubeVideoId, type LinkPreview } from '@wesang/shared'

// Link previews: oEmbed (no keys) for title and image; YouTube descriptions and
// dates need the YouTube Data API (optional YOUTUBE_API_KEY secret).

interface Provider {
  platform: (url: URL) => string
  endpoint: (link: string) => string
  /** oEmbed fields with the long text and the date, if the platform sends them. */
  description?: (data: OEmbed) => string | null
  publishedAt?: (data: OEmbed) => string | null
}

interface OEmbed {
  title?: unknown
  description?: unknown
  thumbnail_url?: unknown
  upload_date?: unknown
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

const YOUTUBE: Provider = {
  platform: (url) =>
    url.pathname.startsWith('/shorts/') ? 'youtube-shorts' : url.hostname === 'music.youtube.com' ? 'youtube-music' : 'youtube',
  endpoint: (link) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`,
}

const PROVIDERS: Array<{ hosts: RegExp; provider: Provider }> = [
  { hosts: /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/, provider: YOUTUBE },
  {
    hosts: /^((www|m|vm|vt)\.)?tiktok\.com$/,
    provider: {
      platform: () => 'tiktok',
      endpoint: (link) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(link)}`,
      // TikTok's oEmbed "title" used to be the caption. Since 2026 it sends only the
      // player HTML (no title, caption or thumbnail), so this usually yields nothing.
      description: (data) => text(data.title),
    },
  },
  {
    hosts: /^(www\.|player\.)?vimeo\.com$/,
    provider: {
      platform: () => 'vimeo',
      endpoint: (link) => `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(link)}`,
      description: (data) => text(data.description),
      publishedAt: (data) => (typeof data.upload_date === 'string' ? data.upload_date.slice(0, 10) : null),
    },
  },
]

/** Highest-resolution YouTube still that exists (maxres is missing for some videos). */
async function bestYoutubeThumbnail(id: string, fallback: string | null): Promise<string | null> {
  const maxres = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`
  const res = await fetch(maxres, { method: 'HEAD' })
  return res.ok ? maxres : (fallback ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`)
}

interface YoutubeSnippet {
  title?: string
  description?: string
  publishedAt?: string
}

/** YouTube Data API v3 videos.list (1 quota unit). Null when there is no key or no such video. */
async function youtubeSnippet(id: string, apiKey: string): Promise<YoutubeSnippet | null> {
  const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${encodeURIComponent(id)}&key=${encodeURIComponent(apiKey)}`
  const res = await fetch(url)
  if (!res.ok) {
    console.warn(JSON.stringify({ message: 'YouTube Data API failed', status: res.status }))
    return null
  }
  const data = (await res.json()) as { items?: Array<{ snippet?: YoutubeSnippet }> }
  return data.items?.[0]?.snippet ?? null
}

export class PreviewError extends Error {}

export async function linkPreview(link: string, options: { youtubeApiKey?: string } = {}): Promise<LinkPreview> {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    throw new PreviewError('Not a valid link.')
  }
  const match = PROVIDERS.find(({ hosts }) => hosts.test(url.hostname))
  if (!match) throw new PreviewError('Only YouTube, TikTok and Vimeo links can be previewed.')

  const res = await fetch(match.provider.endpoint(link), { headers: { accept: 'application/json' } })
  if (!res.ok) throw new PreviewError(`The platform did not describe this link (HTTP ${res.status}).`)
  const data = (await res.json()) as OEmbed

  const preview: LinkPreview = {
    platform: match.provider.platform(url),
    title: text(data.title),
    description: match.provider.description?.(data) ?? null,
    publishedAt: match.provider.publishedAt?.(data) ?? null,
    thumbnailUrl: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null,
    youtubeApi: null,
  }

  if (match.provider === YOUTUBE) {
    const id = youtubeVideoId(url)
    if (id) {
      preview.thumbnailUrl = await bestYoutubeThumbnail(id, preview.thumbnailUrl)
      const snippet = options.youtubeApiKey ? await youtubeSnippet(id, options.youtubeApiKey) : null
      if (snippet) {
        preview.title = text(snippet.title) ?? preview.title
        preview.description = text(snippet.description)
        preview.publishedAt = snippet.publishedAt ? snippet.publishedAt.slice(0, 10) : null
      } else {
        preview.youtubeApi = options.youtubeApiKey ? 'error' : 'no-key'
      }
    }
  }

  return preview
}
