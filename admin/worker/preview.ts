import type { LinkPreview } from '@wesang/shared'

// Link previews via oEmbed (no API keys needed).

interface Provider {
  platform: (url: URL) => string
  endpoint: (link: string) => string
}

const YOUTUBE: Provider = {
  platform: (url) =>
    url.pathname.startsWith('/shorts/') ? 'youtube-shorts' : url.hostname === 'music.youtube.com' ? 'youtube-music' : 'youtube',
  endpoint: (link) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`,
}

const PROVIDERS: Array<{ hosts: RegExp; provider: Provider }> = [
  { hosts: /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/, provider: YOUTUBE },
  {
    hosts: /^((www|m|vm|vt)\.)?tiktok\.com$/,
    provider: { platform: () => 'tiktok', endpoint: (link) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(link)}` },
  },
  {
    hosts: /^(www\.|player\.)?vimeo\.com$/,
    provider: {
      platform: () => 'vimeo',
      endpoint: (link) => `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(link)}`,
    },
  },
]

export function youtubeVideoId(url: URL): string | null {
  if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null
  const shorts = url.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,})/)
  if (shorts) return shorts[2]
  return url.searchParams.get('v')
}

/** Highest-resolution YouTube still that exists (maxres is missing for some videos). */
async function bestYoutubeThumbnail(id: string, fallback: string | null): Promise<string | null> {
  const maxres = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`
  const res = await fetch(maxres, { method: 'HEAD' })
  return res.ok ? maxres : (fallback ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`)
}

export class PreviewError extends Error {}

export async function linkPreview(link: string): Promise<LinkPreview> {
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
  const data = (await res.json()) as { title?: unknown; thumbnail_url?: unknown }

  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null
  let thumbnailUrl = typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null

  if (match.provider === YOUTUBE) {
    const id = youtubeVideoId(url)
    if (id) thumbnailUrl = await bestYoutubeThumbnail(id, thumbnailUrl)
  }

  return { platform: match.provider.platform(url), title, thumbnailUrl }
}
