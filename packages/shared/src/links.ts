// Link platforms: places a song lives on that we cannot publish to (no API, or a paid one). The link is made by hand
// or by an agent; here it is a published post (`posts`, its `source` says how it came) that is kept, checked and shown,
// never sent or edited. Separate from DISTRIBUTION_PLATFORMS on purpose: no templates, drafts or uploads apply.

export interface LinkPlatformSpec {
  /** Same ids as `platforms` / BrandIcon. */
  id: string
  label: string
  /** Hosts a link may be on. */
  hosts: string[]
  /** Another address of the same pages, turned into ours when pasted: `<host><path prefix>x/y` → `<hosts[0]>/x/y`. */
  alias?: { hosts: string[]; pathPrefix: string }
  /** Path parts a song's page has at least (the artist's own page has fewer). */
  pathParts: number
  linkExample: string
  /**
   * How the Worker asks whether the page is there:
   *   oembed — the platform's own oEmbed, which answers 404 for a missing page (the page itself answers 200 either way)
   *   page   — the page, redirects not followed: 200 = there, a redirect to the home page or a 404 = gone
   *   none   — nothing to ask (Kling: the page is an app shell, 200 for any id; no oEmbed): kept as pasted, never checked
   */
  check: 'oembed' | 'page' | 'none'
  /** The oEmbed endpoint, when it is not `https://<hosts[0]>/oembed`. */
  oembed?: string
  /** The path a post's link must have; only the matched part is kept (X: `/<handle>/status/<id>`, not `/photo/1` after it). */
  path?: RegExp
  /**
   * Several posts per song (X: a post for each clip), each named by its label; the song's site link is the first one.
   * Without it, one page per song (HyperFollow, SoundCloud). Such posts are added by hand or by an agent
   * (MCP `add_post_link`), not from the package.
   */
  multiple?: boolean
  /**
   * Where the project's song pages are, so a song's page can be guessed from its title (`songSlug`): the account's
   * own path on the platform, so a page found there is ours.
   */
  songPages?: string
  /** The page is read too (HyperFollow): its embedded video, its bio, its store links — these stores expected. */
  reads?: { stores: StoreSpec[] }
}

export interface StoreSpec {
  /** The page's own store name, lower case without spaces (`apple&#x20;music`, `applemusic` → `applemusic`). */
  id: string
  label: string
  /** Other names the page uses for it. */
  aliases?: string[]
  /** DistroKid puts its link on the page by itself (never added by hand); the others are ours, once DistroKid is done. */
  byDistributor?: boolean
}

/**
 * The agreed release-page stores (Eugene, 2026-10-29): five streaming services + iTunes to buy. DistroKid adds Spotify,
 * Apple Music and iTunes with the page and Amazon Music days later (seen on every page, Nov 2026); YouTube Music and
 * Deezer never.
 */
const RELEASE_STORES: StoreSpec[] = [
  { id: 'spotify', label: 'Spotify', byDistributor: true },
  { id: 'applemusic', label: 'Apple Music', byDistributor: true },
  { id: 'youtubemusic', label: 'YouTube Music' },
  { id: 'deezer', label: 'Deezer' },
  { id: 'amazonmusic', label: 'Amazon Music', aliases: ['amazon'], byDistributor: true },
  { id: 'itunes', label: 'iTunes', byDistributor: true },
]

/**
 * What a read page held, kept flat in the post's options (no migration):
 *   pageReadAt  — when it was read
 *   pageVideo   — the embedded YouTube video's id, null = none
 *   pageBio     — the bio's text (cut), null = none
 *   pageStores  — the stores linked, comma-separated ids (StoreSpec.id, or the page's own name for others)
 *   pageStoresSeen — when a store's link first turned up, after an earlier reading lacked it: `id=ISO time`,
 *                 comma-separated (a store there at the first reading has none: when it came is not known)
 *   pageStoresDoubled — the stores linked more than once (two buttons, or two to one address), comma-separated
 */
export interface PageReading {
  readAt: string
  videoId: string | null
  bio: string | null
  stores: string[]
  /** Store id → when its link first turned up (see above). */
  storesSeen: Record<string, string>
  /** The stores linked more than once: one is to be removed (ours, when DistroKid added its own later). */
  doubled: string[]
}

export function pageReading(options: Record<string, unknown>): PageReading | null {
  if (typeof options.pageReadAt !== 'string') return null
  return {
    readAt: options.pageReadAt,
    videoId: typeof options.pageVideo === 'string' ? options.pageVideo : null,
    bio: typeof options.pageBio === 'string' ? options.pageBio : null,
    stores: typeof options.pageStores === 'string' && options.pageStores ? options.pageStores.split(',') : [],
    storesSeen: Object.fromEntries(
      (typeof options.pageStoresSeen === 'string' && options.pageStoresSeen ? options.pageStoresSeen.split(',') : []).map((entry) => entry.split('=') as [string, string]),
    ),
    doubled: typeof options.pageStoresDoubled === 'string' && options.pageStoresDoubled ? options.pageStoresDoubled.split(',') : [],
  }
}

/** A new reading with its stores' first-seen times: carried over from the last one, now for a store it lacked. */
export function withStoresSeen(last: PageReading | null, reading: PageReading): PageReading {
  if (!last) return reading
  const seen = Object.fromEntries(Object.entries(last.storesSeen).filter(([store]) => reading.stores.includes(store)))
  for (const store of reading.stores) if (!last.stores.includes(store) && !seen[store]) seen[store] = reading.readAt
  return { ...reading, storesSeen: seen }
}

export const readingOptions = (reading: PageReading) => ({
  pageReadAt: reading.readAt,
  pageVideo: reading.videoId,
  pageBio: reading.bio,
  pageStores: reading.stores.join(','),
  pageStoresSeen: Object.entries(reading.storesSeen).map(([store, at]) => `${store}=${at}`).join(','),
  pageStoresDoubled: reading.doubled.join(','),
})

/** Complete = a video and a bio (what Eugene adds by hand); a complete page is checked only on request. */
export const isCompletePage = (reading: PageReading) => reading.videoId !== null && reading.bio !== null

/** The expected stores the page does not link. */
export const missingStores = (spec: LinkPlatformSpec, reading: PageReading) => (spec.reads?.stores ?? []).filter((store) => !reading.stores.includes(store.id))

export const LINK_PLATFORMS: LinkPlatformSpec[] = [
  {
    id: 'hyperfollow',
    label: 'HyperFollow',
    // The pages' own address: distrokid.com answers a Worker 403, this one answers it 200.
    hosts: ['hyperfollow.com', 'www.hyperfollow.com'],
    alias: { hosts: ['distrokid.com', 'www.distrokid.com'], pathPrefix: '/hyperfollow/' },
    pathParts: 2,
    linkExample: 'https://hyperfollow.com/wesang/…',
    songPages: 'https://hyperfollow.com/wesang/',
    check: 'page',
    reads: { stores: RELEASE_STORES },
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    hosts: ['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'],
    pathParts: 2,
    linkExample: 'https://soundcloud.com/…/…',
    songPages: 'https://soundcloud.com/we-sang/',
    check: 'oembed',
  },
  {
    id: 'x',
    label: 'X',
    // Posted by hand or by an agent (no API of ours: X's is paid); a post per clip, found by nothing but its link.
    hosts: ['x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'],
    pathParts: 3,
    path: /^\/[A-Za-z0-9_]{1,15}\/status\/\d+/,
    linkExample: 'https://x.com/…/status/…',
    // 200 for a post that is there, 404 for one deleted or never there (publish.twitter.com only redirects here).
    check: 'oembed',
    oembed: 'https://publish.x.com/oembed',
    multiple: true,
  },
  {
    id: 'kling',
    label: 'Kling',
    // Shorts posted on Kling (a finished clip tied to a Kling generation), by hand: a post per clip. Kling has no API for
    // them, and its share page is the same app shell for any id, so the link is kept, never checked.
    hosts: ['kling.ai', 'www.kling.ai', 'klingai.com', 'www.klingai.com', 'app.klingai.com'],
    pathParts: 4,
    path: /^\/app\/ai-shorts-video\/[a-z-]+\/\d+/,
    linkExample: 'https://kling.ai/app/ai-shorts-video/ai-shorts-video/…',
    check: 'none',
    multiple: true,
  },
]

export function linkPlatform(id: string): LinkPlatformSpec | undefined {
  return LINK_PLATFORMS.find((platform) => platform.id === id)
}

/**
 * A title as the platforms make it a page's name: no accents, no apostrophes, lower case, every other run of
 * characters a hyphen (`Mirror, Mirror...` → `mirror-mirror`, `I’m Ready` → `im-ready`). Held for all 19 HyperFollow
 * release pages and the first SoundCloud track (Nov 2026); a page named otherwise is pasted by hand.
 */
export const songSlug = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** The song's page on the platform as guessed from its title; null = the platform has no pattern, or no title. */
export function guessLink(spec: LinkPlatformSpec, title: string): string | null {
  const slug = songSlug(title)
  return spec.songPages && slug ? `${spec.songPages}${slug}` : null
}

/** A guessed page, asked: found (there), missing (not there: paste it), unknown (could not tell). */
export interface LinkGuess {
  url: string | null
  found: 'yes' | 'no' | 'unknown'
  reason?: string
  /** The platform turned us away (403, 429): a search pass stops here. */
  refused?: boolean
}

/** A pasted link as stored (no tracking query), or null when it is not a page of that platform. */
export function normalizeLink(spec: LinkPlatformSpec, raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (spec.alias?.hosts.includes(url.hostname) && url.pathname.startsWith(spec.alias.pathPrefix)) {
    url.pathname = `/${url.pathname.slice(spec.alias.pathPrefix.length)}`
    url.hostname = spec.hosts[0]
  }
  if (url.protocol !== 'https:' || !spec.hosts.includes(url.hostname) || url.pathname.split('/').filter(Boolean).length < spec.pathParts) return null
  if (spec.path) {
    const matched = spec.path.exec(url.pathname)
    if (!matched) return null
    url.pathname = matched[0]
  }
  // One address for one post (x.com, not twitter.com or mobile.x.com).
  if (spec.multiple) url.hostname = spec.hosts[0]
  url.search = ''
  url.hash = ''
  return url.toString()
}

/** A read link page in the list for a check by request (`GET /api/link-pages`). */
export interface LinkPage {
  itemId: string
  postId: string
  platform: string
  /** No video or no bio yet, or never read. */
  unfinished: boolean
}

/** How a post's link got here. */
export type LinkSource = 'api' | 'hand' | 'agent' | 'package' | 'search'

export const SOURCE_LABELS: Record<LinkSource, string> = {
  api: 'through the platform',
  hand: 'by hand',
  agent: 'by an agent',
  package: 'from the song’s package',
  search: 'found by its title',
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
