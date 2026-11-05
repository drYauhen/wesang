import type { FilterChipValue } from '@wesang/ui'
import { DISTRIBUTION_PLATFORMS, LINK_PLATFORMS, songSlug, VISIBILITY_LABELS, type PostReach, type PostVisibility } from '@wesang/shared'

// The songs list's quick filters: per platform, "public there" or "not public there" (viewers cannot see it:
// not posted, a draft, private / unlisted / scheduled, waiting in an inbox, deleted…). Several combine (all must
// hold). Kept in the URL (?not-public=youtube,tiktok&public=instagram). More kinds of conditions can join the same
// model later (hidden on the site, no cover…), and saved filters on top of it.

/** The platforms a song is published to by the admin, and the link platforms: one chip each. */
export const FILTER_PLATFORMS = [...DISTRIBUTION_PLATFORMS.filter((platform) => platform.status === 'available'), ...LINK_PLATFORMS]

/** platform → is (public there) / is-not (not public there); absent = off. */
export type ReachFilter = Record<string, Exclude<FilterChipValue, 'any'>>

const PARAMS = { is: 'public', 'is-not': 'not-public' } as const

export function readFilter(params: URLSearchParams): ReachFilter {
  const filter: ReachFilter = {}
  for (const value of ['is', 'is-not'] as const) {
    for (const platform of params.get(PARAMS[value])?.split(',') ?? []) {
      if (FILTER_PLATFORMS.some((candidate) => candidate.id === platform)) filter[platform] = value
    }
  }
  return filter
}

export function writeFilter(filter: ReachFilter): Record<string, string> {
  const params: Record<string, string> = {}
  for (const value of ['is', 'is-not'] as const) {
    const platforms = Object.keys(filter).filter((platform) => filter[platform] === value)
    if (platforms.length > 0) params[PARAMS[value]] = platforms.join(',')
  }
  return params
}

const postsOn = (reach: PostReach[], itemId: string, platform: string) => reach.filter((post) => post.itemId === itemId && post.platform === platform)

export const isPublicOn = (reach: PostReach[], itemId: string, platform: string) => postsOn(reach, itemId, platform).some((post) => post.visibility === 'public')

/** Closest to public first: the one a row names when the song is not public there. */
const NEAREST: PostVisibility[] = ['scheduled', 'unlisted', 'private', 'processing', 'inbox', 'draft', 'restricted', 'unsent', 'gone']

/** Why viewers cannot see the song on a platform: its post nearest to public, or "not posted". */
export function whyNotPublic(reach: PostReach[], itemId: string, platform: string): string {
  const states = new Set(postsOn(reach, itemId, platform).map((post) => post.visibility))
  const nearest = NEAREST.find((state) => states.has(state))
  return nearest ? VISIBILITY_LABELS[nearest] : 'not posted'
}

export const matchesFilter = (reach: PostReach[], itemId: string, filter: ReachFilter) =>
  Object.entries(filter).every(([platform, value]) => isPublicOn(reach, itemId, platform) === (value === 'is'))

/** A song's title against what was typed to find it: case, accents and punctuation aside ("one y" finds One Yes). */
export function titleMatches(title: string, query: string): boolean {
  const typed = songSlug(query)
  return typed === '' || songSlug(title).includes(typed)
}
