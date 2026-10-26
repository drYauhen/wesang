// Admin contract: what the admin app sends and receives. Validation is shared,
// so the form and the API apply exactly the same rules.

import { isItemKind, type ItemKind } from './item.ts'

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
}

/** Item as the admin sees it: raw fields, links with their override order. */
export interface AdminItem extends ItemInput {
  id: string
  thumbnailKey: string | null
  thumbnailWidth: number | null
  thumbnailHeight: number | null
  frameKeys: string[]
  previewVideoKey: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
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

  const rawLinks = Array.isArray(data.links) ? data.links : []
  const seen = new Set<string>()
  const links: LinkInput[] = rawLinks.map((rawLink, index) => {
    const link = (typeof rawLink === 'object' && rawLink !== null ? rawLink : {}) as Record<string, unknown>
    const platform = asString(link.platform)
    const url = asString(link.url)
    const sortOrder = typeof link.sortOrder === 'number' && Number.isInteger(link.sortOrder) ? link.sortOrder : null

    if (!platform) errors[`links.${index}.platform`] = 'Choose a platform.'
    else if (seen.has(platform)) errors[`links.${index}.platform`] = 'This platform is already linked.'
    seen.add(platform)

    if (!isHttpUrl(url)) errors[`links.${index}.url`] = 'Enter a full link starting with https://'
    else if (url.length > LIMITS.url) errors[`links.${index}.url`] = 'Link is too long.'

    return { platform, url, sortOrder }
  })

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: { kind: kind as ItemKind, isPublished, title, description, publishedAt, tags, links, ...languages } }
}

export function validateReorder(raw: unknown): Validation<ReorderInput> {
  const ids = (raw as { ids?: unknown } | null)?.ids
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string' && id)) {
    return { ok: false, errors: { ids: 'Expected a non-empty list of ids.' } }
  }
  if (new Set(ids).size !== ids.length) return { ok: false, errors: { ids: 'Ids must be unique.' } }
  return { ok: true, value: { ids: ids as string[] } }
}
