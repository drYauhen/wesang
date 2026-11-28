// Admin contract: what the admin app sends and receives. Validation is shared,
// so the form and the API apply exactly the same rules.

import { cleanComments, commentErrors } from './comments.ts'
import { profileError } from './profiles.ts'
import { isItemKind, type ItemKind } from './item.ts'
import { cleanHooks, hookErrors, type SongHook } from './hooks.ts'
import { cleanVideoLink, youtubeVideoId } from './youtube.ts'
import { cleanVideoTexts, videoTextErrors, type VideoText } from './video-texts.ts'

export const LIMITS = {
  title: 200,
  description: 5000, // YouTube allows 5000
  tag: 40,
  tags: 20,
  url: 2000,
} as const

export interface LinkInput {
  platform: string
  url: string
  /** Per-item override of the global platform priority; null = follow it. */
  sortOrder: number | null
}

export interface ItemInput {
  kind: ItemKind
  /** Shown on the site. Hidden items stay in the admin. */
  isPublished: boolean
  title: string
  description: string | null
  /** ISO date (YYYY-MM-DD) or null. */
  publishedAt: string | null
  tags: string[]
  links: LinkInput[]
  /** BCP-47 language of the title and text (songs); missing = left as stored. */
  language?: string | null
  /** BCP-47 language sung, when it differs from `language`. */
  audioLanguage?: string | null
  /** The audio release (songs): ISRC of the recording, e.g. QT6HY2614304; missing = left as stored. */
  isrc?: string | null
  /** UPC / EAN of the release (12–13 digits); missing = left as stored. */
  upc?: string | null
  /** The song on YouTube: its Art Track's video id (a link is taken too); missing = left as stored. */
  youtubeTrack?: string | null
  /** Additions to the title for the platforms (songs; see hooks.ts), the first is a post's default; missing = left as stored. */
  hooks?: SongHook[]
  /** Texts for the song's videos (songs; see video-texts.ts); missing = left as stored. */
  videoTexts?: VideoText[]
  /** First comments, discussed with Eugene (songs; see comments.ts); missing = left as stored. */
  comments?: string[]
  /** The folder's profile (profiles.ts); null = the default; missing = left as stored. */
  profile?: string | null
}

/** Item as the admin sees it: raw fields, links with their override order. */
export interface AdminItem extends ItemInput {
  id: string
  hooks: SongHook[]
  videoTexts: VideoText[]
  comments: string[]
  /** As stored: null = the registry's default. */
  profile: string | null
  thumbnailKey: string | null
  /** The cover's 128 px copy for lists (null: none yet — show the cover itself). */
  coverSmallKey: string | null
  thumbnailWidth: number | null
  thumbnailHeight: number | null
  frameKeys: string[]
  previewVideoKey: string | null
  /** Where the release was found last time (null: never checked). */
  releaseCheck: ReleaseCheck | null
  /** The day the release was submitted to DistroKid (YYYY-MM-DD), from the song's package; null: not known. */
  releaseSubmittedOn: string | null
  youtubeTrack: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

/** One store's answer about the song's release. */
export interface ReleaseStore {
  store: 'deezer' | 'apple'
  /** What the store was asked by. */
  by: 'isrc' | 'upc'
  found: boolean
  title: string | null
  artist: string | null
  /** A small cover as the store has it now (shown from the store, not copied). */
  coverUrl: string | null
  url: string | null
  /** The release's copyright as the store has it: Apple's full line, Deezer's label. Absent in checks made before it was asked for. */
  copyright?: string | null
  // The release's facts as the store has them (every store gets them from DistroKid). Absent in checks made before
  // they were kept (Nov 2026); null = the store did not say.
  /** The release's title there: Apple's "I'm Ready - Single", Deezer's album "I'm Ready". */
  releaseTitle?: string | null
  /** 'single', 'ep', 'album' (Deezer). */
  recordType?: string | null
  /** YYYY-MM-DD. */
  releaseDate?: string | null
  genre?: string | null
  /** The track's length. */
  durationMs?: number | null
  explicit?: boolean | null
  /** The store could not be asked (network, an error): not the same as not found. */
  error?: string
  /**
   * When a check first found it, after an earlier one had not (absent: found at the first check, so when it came is
   * not known). Our own delivery times: compared with the song's submission day.
   */
  firstSeenAt?: string
}

/** A store's answer when it does not have the release, or (with an error) could not be asked. */
export const missingStore = (store: ReleaseStore['store'], by: ReleaseStore['by'], error?: string): ReleaseStore => ({
  store,
  by,
  found: false,
  title: null,
  artist: null,
  coverUrl: null,
  url: null,
  ...(error ? { error } : {}),
})

export interface ReleaseCheck {
  checkedAt: string
  stores: ReleaseStore[]
}

/** A new check's stores with their first-seen days: carried over from the last check, or now when a store turned up. */
export function withFirstSeen(last: ReleaseCheck | null, stores: ReleaseStore[], now: string): ReleaseStore[] {
  return stores.map((store) => {
    const before = last?.stores.find((entry) => entry.store === store.store)
    if (!store.found || !before) return store
    if (before.found) return before.firstSeenAt ? { ...store, firstSeenAt: before.firstSeenAt } : store
    return { ...store, firstSeenAt: now }
  })
}

/** A release of our artist on Deezer that may be the song's (Find codes): its codes to fill in. */
export interface ReleaseCandidate {
  /** The track's title. */
  title: string
  /** The release (album, EP or single) it is on. */
  album: string
  /** 'single', 'ep', 'album'. */
  recordType: string | null
  /** YYYY-MM-DD. */
  releaseDate: string | null
  isrc: string | null
  upc: string | null
  coverUrl: string | null
  url: string | null
  /** The album's label on Deezer (the release's copyright without the ℗ and the year). */
  copyright: string | null
}

export interface ReleaseCandidatesResponse {
  candidates: ReleaseCandidate[]
}

/** The song on YouTube from a link or a bare id: its 11-character video id; null if it is neither. */
export function youtubeTrackId(value: string): string | null {
  const text = value.trim()
  return /^[\w-]{11}$/.test(text) ? text : youtubeVideoId(text)
}

/** The song's link on YouTube (its Art Track). */
export const youtubeTrackUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`
export const youtubeMusicTrackUrl = (id: string) => `https://music.youtube.com/watch?v=${id}`

/** 'qt-6hy-26-14304' → 'QT6HY2614304'; null if it is not an ISRC (CC XXX YY NNNNN). */
export function normalizeIsrc(value: string): string | null {
  const text = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(text) ? text : null
}

/** Digits only; a UPC-A (12) or EAN-13 (13); null otherwise. */
export function normalizeUpc(value: string): string | null {
  const text = value.replace(/[\s-]/g, '')
  return /^\d{12,13}$/.test(text) ? text : null
}

/** What a public video link tells about itself (oEmbed). */
export interface LinkPreview {
  /** Our platform id, e.g. 'youtube' or 'youtube-shorts'. */
  platform: string
  title: string | null
  /** Long text: YouTube (with an API key), TikTok caption, Vimeo description. */
  description: string | null
  /** YYYY-MM-DD (YouTube with an API key). */
  publishedAt: string | null
  /** Remote image URL, can be imported as the cover. */
  thumbnailUrl: string | null
  /**
   * Why YouTube gave no description / date: no YOUTUBE_API_KEY on the admin Worker,
   * or the YouTube Data API refused (e.g. a wrong key). Null otherwise.
   */
  youtubeApi: null | 'no-key' | 'error'
}

export interface LinkPreviewResponse {
  preview: LinkPreview
}

/** A public video of the configured YouTube channel, for the import. */
export const COVER_MAX_BYTES = 5 * 1024 * 1024
export const PREVIEW_VIDEO_MAX_BYTES = 20 * 1024 * 1024

export interface Platform {
  id: string
  label: string
  sortOrder: number
}

export interface AdminItemListResponse {
  items: AdminItem[]
}

export interface AdminItemResponse {
  item: AdminItem
}

export interface PlatformListResponse {
  platforms: Platform[]
}

/** New order: ids from first to last. */
export interface ReorderInput {
  ids: string[]
}

export type FieldErrors = Partial<Record<string, string>>

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors }

function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

const asString = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/**
 * Normalises and validates untrusted input. Error keys are field names
 * (`title`, `links.0.url`, ...), ready to show next to form fields.
 * Platform existence is checked by the API against the database.
 */
export function validateItemInput(raw: unknown): Validation<ItemInput> {
  const errors: FieldErrors = {}
  const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>

  const kind = asString(data.kind)
  if (!isItemKind(kind)) errors.kind = 'Choose profile or song.'
  // Missing means published (older clients, manual creation).
  const isPublished = data.isPublished !== false

  const title = asString(data.title)
  // A hidden item may wait without a title (a new song starts empty); the site needs one.
  if (!title && isPublished) errors.title = 'A title is required to show it on the site.'
  else if (title.length > LIMITS.title) errors.title = `At most ${LIMITS.title} characters.`

  const description = asString(data.description) || null
  if (description && description.length > LIMITS.description) {
    errors.description = `At most ${LIMITS.description} characters.`
  }

  const publishedAt = asString(data.publishedAt) || null
  if (publishedAt && (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) || Number.isNaN(Date.parse(publishedAt)))) {
    errors.publishedAt = 'Use a date like 2026-10-20.'
  }

  const tags = [...new Set((Array.isArray(data.tags) ? data.tags : []).map(asString).filter(Boolean))]
  if (tags.length > LIMITS.tags) errors.tags = `At most ${LIMITS.tags} tags.`
  else if (tags.some((tag) => tag.length > LIMITS.tag)) errors.tags = `Tags are at most ${LIMITS.tag} characters.`

  const language = (key: 'language' | 'audioLanguage') => {
    if (data[key] === undefined) return undefined
    const value = asString(data[key]) || null
    if (value && !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(value)) errors[key] = 'A language code like en or pt-BR.'
    return value
  }
  const languages = { language: language('language'), audioLanguage: language('audioLanguage') }
  const code = (key: 'isrc' | 'upc' | 'youtubeTrack', normalize: (value: string) => string | null, hint: string) => {
    if (data[key] === undefined) return undefined
    const value = asString(data[key])
    if (!value) return null
    const normal = normalize(value)
    if (!normal) errors[key] = hint
    return normal
  }
  const release = {
    isrc: code('isrc', normalizeIsrc, 'An ISRC like QT6HY2614304 (2 letters, 3 letters or digits, 7 digits).'),
    upc: code('upc', normalizeUpc, 'A UPC of 12 digits (or an EAN of 13).'),
    youtubeTrack: code('youtubeTrack', youtubeTrackId, 'A YouTube link to the song (or its 11-character id).'),
  }

  let hooks: SongHook[] | undefined
  if (data.hooks !== undefined) {
    const hookProblems = hookErrors(data.hooks, 'hooks')
    Object.assign(errors, hookProblems)
    if (Object.keys(hookProblems).length === 0) hooks = cleanHooks(data.hooks as SongHook[])
  }

  let videoTexts: VideoText[] | undefined
  if (data.videoTexts !== undefined) {
    const problems = videoTextErrors(data.videoTexts, 'videoTexts', LIMITS)
    Object.assign(errors, problems)
    if (Object.keys(problems).length === 0) videoTexts = cleanVideoTexts(data.videoTexts as VideoText[])
  }

  let comments: string[] | undefined
  if (data.comments !== undefined) {
    const problems = commentErrors(data.comments, 'comments')
    Object.assign(errors, problems)
    if (Object.keys(problems).length === 0) comments = cleanComments(data.comments as string[])
  }

  let profile: string | null | undefined
  if (data.profile !== undefined) {
    const problem = data.profile === null ? null : profileError(data.profile)
    if (problem) errors.profile = problem
    else profile = data.profile as string | null
  }

  const rawLinks = Array.isArray(data.links) ? data.links : []
  const seen = new Set<string>()
  const links: LinkInput[] = rawLinks.map((rawLink, index) => {
    const link = (typeof rawLink === 'object' && rawLink !== null ? rawLink : {}) as Record<string, unknown>
    const platform = asString(link.platform)
    // A YouTube video link without its playlist, mix or time (pasted from the address bar).
    const url = cleanVideoLink(asString(link.url))
    const sortOrder = typeof link.sortOrder === 'number' && Number.isInteger(link.sortOrder) ? link.sortOrder : null

    if (!platform) errors[`links.${index}.platform`] = 'Choose a platform.'
    else if (seen.has(platform)) errors[`links.${index}.platform`] = 'This platform is already linked.'
    seen.add(platform)

    if (!isHttpUrl(url)) errors[`links.${index}.url`] = 'Enter a full link starting with https://'
    else if (url.length > LIMITS.url) errors[`links.${index}.url`] = 'Link is too long.'

    return { platform, url, sortOrder }
  })

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { kind: kind as ItemKind, isPublished, title, description, publishedAt, tags, links, ...languages, ...release, ...(hooks ? { hooks } : {}), ...(videoTexts ? { videoTexts } : {}), ...(comments ? { comments } : {}), ...(profile !== undefined ? { profile } : {}) } }
}

export function validateReorder(raw: unknown): Validation<ReorderInput> {
  const ids = (raw as { ids?: unknown } | null)?.ids
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string' && id)) {
    return { ok: false, errors: { ids: 'Expected a non-empty list of ids.' } }
  }
  if (new Set(ids).size !== ids.length) return { ok: false, errors: { ids: 'Ids must be unique.' } }
  return { ok: true, value: { ids: ids as string[] } }
}
