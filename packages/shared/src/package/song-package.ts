// The song package (<song>.json in a song's Drive folder): the authored content
// of a song — title, text, tags, language — written by an agent with Eugene.
// It fills the song (the We Sang tab) on request; the platforms are filled from
// the song. Everything computable (templates, tags as a field or #hashtags,
// links where they are clickable, limits) is the admin's job.
// Schema: song-package.schema.json; the contract: media-kit/app/contract.md.

import { LIMITS, type Validation } from '../admin.ts'
import { cleanComments, commentErrors } from '../comments.ts'
import { profileError } from '../profiles.ts'
import { hookErrors, type HookKind, type SongHook } from '../hooks.ts'
import { linkPlatform, normalizeLink } from '../links.ts'
import { cleanVideoTexts, videoTextErrors, type VideoText } from '../video-texts.ts'

export const SONG_PACKAGE_VERSION = 1
/** Tags per song (media-kit/app/contract.md; Instagram takes 5 hashtags). */
export const SONG_PACKAGE_MAX_TAGS = 5

export interface SongPackage {
  version: 1
  song: {
    title: string
    description?: string
    summary?: string
    tags?: string[]
    language?: string
    audioLanguage?: string
    /** Optional additions to the title, of kinds from _WeSang/hook-kinds.json; the first is a post's default. */
    hooks?: SongHook[]
    /** First comments, as many as the song needs; written only once Eugene approved them (contract.md). A post picks one. */
    comments?: string[]
    /** What the folder is: a profile id of the registry (profiles.json); none = the registry's default. */
    profile?: string
  }
  /**
   * Texts for the song's videos when a clip tells its own story: `song` is about the song itself (the audio pages, the
   * site), each of these about the videos whose names have all its marks (none = every video). Fields left out: the song's.
   */
  videoTexts?: PackageVideoText[]
  /** Where the song lives beyond our own publishing: link platforms' pages made by hand or by an agent (HyperFollow…). */
  links?: PackageLink[]
  /** The audio release (DistroKid). */
  release?: {
    /** The day it was submitted (YYYY-MM-DD): the start of the clock for "it should be in the stores by now". */
    submittedOn?: string
  }
  updatedAt?: string
  updatedBy?: string
}

/** A text for the song's videos, as the package has it (the app's VideoText, its fields optional). */
export interface PackageVideoText {
  label: string
  /** Marks of the video names (`Teaser`, `9x16`); empty = every video. */
  marks: string[]
  description?: string
  tags?: string[]
  hooks?: SongHook[]
}

/** A song's page on a link platform, as the package lists it: one per platform. */
export interface PackageLink {
  /** A link platform's id (LINK_PLATFORMS): `hyperfollow`, `soundcloud`. */
  platform: string
  url: string
  /** Who made the page or found the link (`claude-app`, `eugene`…), when. */
  addedBy?: string
  addedAt?: string
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
/** A real calendar day as YYYY-MM-DD. */
const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '')

/**
 * Checks a parsed package against the schema's rules. Error keys are paths: `song.title`, `song.tags`.
 * With the dictionary's kinds, every hook must be of one of them (without it, only the hooks' shape is checked).
 */
export function validateSongPackage(raw: unknown, hookKinds?: string[]): Validation<SongPackage> {
  const errors: Record<string, string> = {}
  if (!isObject(raw)) return { ok: false, errors: { '': 'Not a JSON object.' } }
  const allowed = (object: Record<string, unknown>, keys: string[], path: string) => {
    for (const key of Object.keys(object)) if (!keys.includes(key)) errors[path ? `${path}.${key}` : key] = 'Unknown field.'
  }
  const text = (object: Record<string, unknown>, key: string, path: string) => {
    if (object[key] !== undefined && typeof object[key] !== 'string') errors[`${path}.${key}`] = 'Text expected.'
  }

  allowed(raw, ['$schema', 'version', 'song', 'videoTexts', 'links', 'release', 'updatedAt', 'updatedBy'], '')
  if (raw.version !== SONG_PACKAGE_VERSION) errors.version = `Version ${SONG_PACKAGE_VERSION} expected.`
  for (const key of ['updatedAt', 'updatedBy']) text(raw, key, '')

  const song = raw.song
  if (!isObject(song)) errors.song = 'The song is missing.'
  else {
    allowed(song, ['title', 'description', 'summary', 'tags', 'language', 'audioLanguage', 'hooks', 'comments', 'profile'], 'song')
    if (typeof song.title !== 'string' || !song.title.trim()) errors['song.title'] = 'The title is required.'
    for (const key of ['description', 'summary', 'language', 'audioLanguage']) text(song, key, 'song')
    if (song.tags !== undefined && !isTextList(song.tags)) errors['song.tags'] = 'A list of non-empty texts expected.'
    else if (Array.isArray(song.tags) && song.tags.length > SONG_PACKAGE_MAX_TAGS) errors['song.tags'] = `At most ${SONG_PACKAGE_MAX_TAGS} tags (_WeSang/app/contract.md).`
    if (song.hooks !== undefined) Object.assign(errors, hookErrors(song.hooks, 'song.hooks', hookKinds))
    if (song.comments !== undefined) Object.assign(errors, commentErrors(song.comments, 'song.comments'))
    if (song.profile !== undefined) {
      const problem = profileError(song.profile)
      if (problem) errors['song.profile'] = problem
    }
  }

  if (raw.videoTexts !== undefined) {
    Object.assign(errors, videoTextErrors(raw.videoTexts, 'videoTexts', { description: LIMITS.description, tag: LIMITS.tag, tags: SONG_PACKAGE_MAX_TAGS }, hookKinds))
  }
  if (raw.links !== undefined) Object.assign(errors, linkErrors(raw.links))

  const release = raw.release
  if (release !== undefined) {
    if (!isObject(release)) errors.release = 'An object expected.'
    else {
      allowed(release, ['submittedOn'], 'release')
      if (release.submittedOn !== undefined && !isDay(release.submittedOn)) errors['release.submittedOn'] = 'A date expected: YYYY-MM-DD.'
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: raw as unknown as SongPackage }
}

/** The package's links: each of a link platform, a song's page on it, at most one per platform. */
function linkErrors(links: unknown): Record<string, string> {
  if (!Array.isArray(links)) return { links: 'A list expected.' }
  const errors: Record<string, string> = {}
  const seen = new Set<string>()
  links.forEach((link, index) => {
    const path = `links.${index}`
    if (!isObject(link)) {
      errors[path] = 'An object expected: { "platform", "url" }.'
      return
    }
    for (const key of Object.keys(link)) if (!['platform', 'url', 'addedBy', 'addedAt'].includes(key)) errors[`${path}.${key}`] = 'Unknown field.'
    for (const key of ['addedBy', 'addedAt']) if (link[key] !== undefined && typeof link[key] !== 'string') errors[`${path}.${key}`] = 'Text expected.'
    const spec = typeof link.platform === 'string' ? linkPlatform(link.platform) : undefined
    if (!spec || spec.multiple) {
      errors[`${path}.platform`] = spec
        ? `${spec.label} posts are not listed in the package: add each to the app (MCP add_post_link) once it is posted.`
        : 'Not a link platform the app knows (hyperfollow, soundcloud).'
      return
    }
    if (seen.has(spec.id)) errors[`${path}.platform`] = `A second ${spec.label} link: one per platform.`
    seen.add(spec.id)
    if (typeof link.url !== 'string' || !normalizeLink(spec, link.url)) errors[`${path}.url`] = `Not a song's ${spec.label} page, like ${spec.linkExample}`
  })
  return errors
}

/** Where a package was read from, and what it says (or why it cannot be used). */
export interface SongPackageResponse {
  /** The song's bound Drive folder; null = none bound yet. */
  folder: { id: string; name: string } | null
  /** The package file found in it (`<song>.json`, the JSON without a role); null = none. */
  file: { id: string; name: string; modifiedTime: string } | null
  package: SongPackage | null
  /** Not JSON, or not valid against the schema (paths → messages). */
  errors: Record<string, string> | null
  /** The library's hook kinds (_WeSang/hook-kinds.json); null = the dictionary could not be read (then hooks' kinds are not checked). */
  hookKinds: HookKind[] | null
  /** Why the dictionary could not be read, if so. */
  hookKindsError?: string
  /** The package's links against the song's (a song's package only; New song from a folder leaves it out). */
  links?: PackageLinkChange[]
}

/**
 * A link platform as the package and the song have it:
 *   new            — in the package, not in the song yet: added
 *   same           — both, the same page
 *   changed        — both, another page: the song's is replaced only when confirmed
 *   not-in-package — in the song only: kept (nothing is removed because a package left it out)
 */
export interface PackageLinkChange {
  platform: string
  change: 'new' | 'same' | 'changed' | 'not-in-package'
  /** The package's page (normalized); absent for not-in-package. */
  url?: string
  /** The song's page now; absent for new. */
  current?: string
}

/** Compares the package's links with the song's (its link platforms' posts). */
export function packageLinkChanges(links: PackageLink[] | undefined, song: Array<{ platform: string; url: string }>): PackageLinkChange[] {
  const changes: PackageLinkChange[] = []
  for (const link of links ?? []) {
    const spec = linkPlatform(link.platform)
    const url = spec && !spec.multiple && normalizeLink(spec, link.url)
    if (!spec || !url) continue
    const current = song.find((own) => own.platform === spec.id)?.url
    // The song's page as stored may be another address of the same page (distrokid.com/hyperfollow/… → hyperfollow.com/…).
    const same = current !== undefined && (normalizeLink(spec, current) ?? current) === url
    changes.push(current === undefined ? { platform: spec.id, change: 'new', url } : { platform: spec.id, change: same ? 'same' : 'changed', url, current })
  }
  // A platform of several posts (X) is never the package's: not listed as left out of it.
  for (const own of song) if (!linkPlatform(own.platform)?.multiple && !changes.some((change) => change.platform === own.platform)) changes.push({ platform: own.platform, change: 'not-in-package', current: own.url })
  return changes
}

/** The package among a folder's files: the one JSON without a role in brackets (`Mr Handyman.json`). */
export const isPackageFileName = (name: string) => /\.json$/i.test(name) && !name.includes('[')

/** The song's fields the package fills (Load from the package; the agents' load_package). */
export interface SongFields {
  title: string
  description: string | null
  tags: string[]
  language: string | null
  audioLanguage: string | null
  hooks: SongHook[]
  videoTexts: VideoText[]
  comments: string[]
  /** null = the registry's default. */
  profile: string | null
}

/** The song's values the package would change; fields it leaves out keep the song's. */
export function fromPackage(pkg: SongPackage, current: SongFields): SongFields {
  return {
    title: pkg.song.title,
    description: pkg.song.description ?? current.description,
    tags: pkg.song.tags ?? current.tags,
    language: pkg.song.language ?? current.language,
    audioLanguage: pkg.song.audioLanguage ?? current.audioLanguage,
    hooks: pkg.song.hooks ?? current.hooks,
    videoTexts: pkg.videoTexts ? cleanVideoTexts(pkg.videoTexts) : current.videoTexts,
    comments: pkg.song.comments ? cleanComments(pkg.song.comments) : current.comments,
    profile: pkg.song.profile ?? current.profile,
  }
}
