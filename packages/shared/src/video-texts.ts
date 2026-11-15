// A song's texts for its videos. The song's own description, tags and hooks are about the song itself (the
// audio: the site, SoundCloud, HyperFollow, the stores). A clip may tell a story of its own (Faster Than Light:
// a 70s Grand Prix), so the song may carry texts for its videos: each says which videos it is for by the marks
// of their names, as video covers do (`marks: ['teaser']` → `[Video, Teaser, 9x16]`; no marks → every video).
// A post is filled from the text its video takes (songForVideo); none fits → the song's own.

import type { FieldErrors } from './admin.ts'
import { cleanHooks, hookErrors, type SongHook } from './hooks.ts'
import { fileMarks } from './sources.ts'

export interface VideoText {
  /** Ours, to tell them apart (`Grand Prix clip`); never sent. */
  label: string
  /** The marks of the video names it is for, lower case: every one must be the video's; none = every video. */
  marks: string[]
  /** Empty: the song's. */
  description: string | null
  /** Empty: the song's. */
  tags: string[]
  /** Empty: the song's. */
  hooks: SongHook[]
}

export const VIDEO_TEXTS_MAX = 10
export const VIDEO_TEXT_LABEL_MAX = 40

/** `Teaser, 9x16` → ['teaser', '9x16'] (as fileMarks reads a name). */
export const parseMarks = (text: string) => [...new Set(text.split(',').map((mark) => mark.trim().toLowerCase()).filter(Boolean))]

/**
 * The text a video takes: of those whose marks are all the video's, the one with the most marks (the first of
 * equals). No video yet: the one for every video (no marks), if any — all our publishing platforms are video.
 */
export function videoTextFor(texts: VideoText[] | undefined, videoName: string | null | undefined): VideoText | null {
  if (!texts?.length) return null
  if (!videoName) return texts.find((text) => text.marks.length === 0) ?? null
  const marks = new Set(fileMarks(videoName))
  return texts.filter((text) => text.marks.every((mark) => marks.has(mark))).reduce<VideoText | null>((best, text) => (!best || text.marks.length > best.marks.length ? text : best), null)
}

/** The song as a post of this video is filled from: its text for the video over the song's own (empty fields keep the song's). */
export function songForVideo<T extends { description: string | null; tags: string[]; hooks?: SongHook[]; videoTexts?: VideoText[] }>(
  song: T,
  videoName: string | null | undefined,
): T & { videoText: VideoText | null } {
  const text = videoTextFor(song.videoTexts, videoName)
  if (!text) return { ...song, videoText: null }
  return {
    ...song,
    description: text.description || song.description,
    tags: text.tags.length > 0 ? text.tags : song.tags,
    hooks: text.hooks.length > 0 ? text.hooks : (song.hooks ?? []),
    videoText: text,
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Checks a list of video texts (the song's form, a package's `videoTexts` read into it). Error keys:
 * `<path>.<index>.label|marks|description|tags|hooks…`. With `kinds`, hooks must be of them.
 */
export function videoTextErrors(raw: unknown, path: string, limits: { description: number; tag: number; tags: number }, kinds?: string[]): FieldErrors {
  if (!Array.isArray(raw)) return { [path]: 'A list of texts for videos expected.' }
  if (raw.length > VIDEO_TEXTS_MAX) return { [path]: `At most ${VIDEO_TEXTS_MAX} texts for videos.` }
  const errors: FieldErrors = {}
  const seen = new Set<string>()
  raw.forEach((text, index) => {
    const at = `${path}.${index}`
    if (!isObject(text)) return void (errors[at] = 'A text for videos is { "label", "marks", "description", "tags", "hooks" }.')
    for (const key of Object.keys(text)) if (!['label', 'marks', 'description', 'tags', 'hooks'].includes(key)) errors[`${at}.${key}`] = 'Unknown field.'
    const { label, marks, description, tags, hooks } = text
    if (typeof label !== 'string' || !label.trim()) errors[`${at}.label`] = 'A label is required (e.g. Grand Prix clip).'
    else if (label.trim().length > VIDEO_TEXT_LABEL_MAX) errors[`${at}.label`] = `At most ${VIDEO_TEXT_LABEL_MAX} characters.`
    if (!Array.isArray(marks) || !marks.every((mark) => typeof mark === 'string' && mark.trim() && !/[,[\]]/.test(mark))) {
      errors[`${at}.marks`] = 'A list of marks of the video names (Teaser, 9x16), without commas or brackets; empty = every video.'
    } else {
      // Two texts for the same videos: only the first would ever be used.
      const key = parseMarks(marks.join(',')).sort().join(',')
      if (seen.has(key)) errors[`${at}.marks`] = key ? `Another text is for the same marks (${key}).` : 'Another text is for every video already.'
      seen.add(key)
    }
    if (description !== undefined && description !== null && typeof description !== 'string') errors[`${at}.description`] = 'Text expected.'
    else if (typeof description === 'string' && description.length > limits.description) errors[`${at}.description`] = `At most ${limits.description} characters.`
    if (tags !== undefined) {
      if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string' && tag.trim())) errors[`${at}.tags`] = 'A list of non-empty texts expected.'
      else if (tags.length > limits.tags) errors[`${at}.tags`] = `At most ${limits.tags} tags.`
      else if (tags.some((tag) => tag.trim().length > limits.tag)) errors[`${at}.tags`] = `Tags are at most ${limits.tag} characters.`
    }
    if (hooks !== undefined) Object.assign(errors, hookErrors(hooks, `${at}.hooks`, kinds))
    if (!(typeof description === 'string' && description.trim()) && !(Array.isArray(tags) && tags.length > 0) && !(Array.isArray(hooks) && hooks.length > 0)) {
      errors[at] = 'Give it a description, tags or hooks: else the video takes the song’s own text.'
    }
  })
  return errors
}

/** Trimmed texts of a list already checked; missing fields = empty (the song's). */
export const cleanVideoTexts = (texts: Array<Partial<VideoText> & { label: string; marks: string[] }>): VideoText[] =>
  texts.map((text) => ({
    label: text.label.trim(),
    marks: parseMarks(text.marks.join(',')),
    description: text.description?.trim() || null,
    tags: [...new Set((text.tags ?? []).map((tag) => tag.trim()).filter(Boolean))],
    hooks: cleanHooks(text.hooks ?? []),
  }))
