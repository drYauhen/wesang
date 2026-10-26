// The song package (<song>.json in a song's Drive folder): the authored content
// of a song — title, text, tags, language — written by an agent with Eugene.
// Everything that can be computed (templates, tags as a field or #hashtags,
// links where they are clickable, limits) is the admin's job, not the package's.
// Schema: song-package.schema.json; rules for writing it: docs/song-package.md.

import type { Validation } from '../admin.ts'
import type { OptionValues } from '../distribute.ts'

export const SONG_PACKAGE_VERSION = 1

export interface SongPackagePost {
  title?: string
  description?: string
  tags?: string[]
  options?: OptionValues
  video?: string
}

export interface SongPackage {
  version: 1
  song: {
    title: string
    description?: string
    summary?: string
    tags?: string[]
    language?: string
    audioLanguage?: string
  }
  /** Only what must differ per platform. */
  posts?: Record<string, SongPackagePost>
  updatedAt?: string
  updatedBy?: string
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '')

/** Checks a parsed package against the schema's rules. Error keys are paths: `song.title`, `posts.youtube.tags`. */
export function validateSongPackage(raw: unknown): Validation<SongPackage> {
  const errors: Record<string, string> = {}
  if (!isObject(raw)) return { ok: false, errors: { '': 'Not a JSON object.' } }
  const allowed = (object: Record<string, unknown>, keys: string[], path: string) => {
    for (const key of Object.keys(object)) if (!keys.includes(key)) errors[path ? `${path}.${key}` : key] = 'Unknown field.'
  }
  const text = (object: Record<string, unknown>, key: string, path: string) => {
    if (object[key] !== undefined && typeof object[key] !== 'string') errors[`${path}.${key}`] = 'Text expected.'
  }

  allowed(raw, ['$schema', 'version', 'song', 'posts', 'updatedAt', 'updatedBy'], '')
  if (raw.version !== SONG_PACKAGE_VERSION) errors.version = `Version ${SONG_PACKAGE_VERSION} expected.`
  for (const key of ['updatedAt', 'updatedBy']) text(raw, key, '')

  const song = raw.song
  if (!isObject(song)) errors.song = 'The song is missing.'
  else {
    allowed(song, ['title', 'description', 'summary', 'tags', 'language', 'audioLanguage'], 'song')
    if (typeof song.title !== 'string' || !song.title.trim()) errors['song.title'] = 'The title is required.'
    for (const key of ['description', 'summary', 'language', 'audioLanguage']) text(song, key, 'song')
    if (song.tags !== undefined && !isTextList(song.tags)) errors['song.tags'] = 'A list of non-empty texts expected.'
  }

  if (raw.posts !== undefined) {
    if (!isObject(raw.posts)) errors.posts = 'An object by platform expected.'
    else
      for (const [platform, post] of Object.entries(raw.posts)) {
        const path = `posts.${platform}`
        if (!isObject(post)) {
          errors[path] = 'An object expected.'
          continue
        }
        allowed(post, ['title', 'description', 'tags', 'options', 'video'], path)
        for (const key of ['title', 'description', 'video']) text(post, key, path)
        if (post.tags !== undefined && !isTextList(post.tags)) errors[`${path}.tags`] = 'A list of non-empty texts expected.'
        if (post.options !== undefined) {
          const options = post.options
          if (!isObject(options) || !Object.values(options).every((value) => value === null || ['string', 'boolean'].includes(typeof value))) {
            errors[`${path}.options`] = 'Options by id with text, yes/no or null values expected.'
          }
        }
      }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return { ok: true, value: raw as unknown as SongPackage }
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
}

/** The package among a folder's files: the one JSON without a role in brackets (`Mr Handyman.json`). */
export const isPackageFileName = (name: string) => /\.json$/i.test(name) && !name.includes('[')
