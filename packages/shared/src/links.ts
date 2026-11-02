// Link platforms: places a song lives on that we cannot publish to (no API, or a paid one). The link is made by hand
// or by an agent; here it is a published post (`posts`, its `source` says how it came) that is kept, checked and shown,
// never sent or edited. Separate from DISTRIBUTION_PLATFORMS on purpose: no templates, drafts or uploads apply.

export interface LinkPlatformSpec {
  /** Same ids as `platforms` / BrandIcon. */
  id: string
  label: string
  /** Hosts a link may be on. */
  hosts: string[]
  /** What the path starts with. */
  pathPrefix: string
  linkExample: string
  /**
   * How the Worker asks whether the page is there:
   *   oembed — the platform's own oEmbed, which answers 404 for a missing page (the page itself answers 200 either way)
   *   page   — the page, redirects not followed: 200 = there, a redirect away from the path or a 404 = gone
   */
  check: 'oembed' | 'page'
}

export const LINK_PLATFORMS: LinkPlatformSpec[] = [
  {
    id: 'hyperfollow',
    label: 'HyperFollow',
    hosts: ['distrokid.com', 'www.distrokid.com'],
    pathPrefix: '/hyperfollow/',
    linkExample: 'https://distrokid.com/hyperfollow/…/…',
    check: 'page',
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    hosts: ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'],
    pathPrefix: '/',
    linkExample: 'https://soundcloud.com/…/…',
    check: 'oembed',
  },
]

export function linkPlatform(id: string): LinkPlatformSpec | undefined {
  return LINK_PLATFORMS.find((platform) => platform.id === id)
}

/** A pasted link as stored (no tracking query), or null when it is not a page of that platform. */
export function normalizeLink(spec: LinkPlatformSpec, raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || !spec.hosts.includes(url.hostname) || !url.pathname.startsWith(spec.pathPrefix) || url.pathname.length <= spec.pathPrefix.length) return null
  url.search = ''
  url.hash = ''
  return url.toString()
}

/** How a post's link got here. */
export type LinkSource = 'api' | 'hand' | 'package'

export const SOURCE_LABELS: Record<LinkSource, string> = {
  api: 'through the platform',
  hand: 'by hand',
  package: 'from the song’s package',
}

export const isLinkSource = (value: unknown): value is LinkSource => typeof value === 'string' && value in SOURCE_LABELS

export type LinkAction = 'known' | 'added' | 'changed' | 'removed'

/** One change of a post's link (`link_log`, written by triggers). */
export interface LinkLogEntry {
  id: string
  action: LinkAction
  oldUrl: string | null
  newUrl: string | null
  source: LinkSource | null
  addedBy: string | null
  at: string
}
