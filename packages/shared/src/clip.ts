// What a post's clip is. The song's text never says it (a short may be one verse, or spoken words):
// the template's closing line ({more}) does, where links are not clickable. More kinds may come.

export const CLIP_KINDS = [
  { id: 'full', label: 'The whole song', closing: 'More songs and videos on my profile.' },
  { id: 'song-teaser', label: 'A teaser of the song', closing: 'The full song and more videos on my profile.' },
  { id: 'video-teaser', label: 'A teaser of the full video', closing: 'The full video is on my YouTube channel. More songs and videos on my profile.' },
] as const

export type ClipKind = (typeof CLIP_KINDS)[number]['id']

/** A post that does not say what its clip is: the whole song. */
export const DEFAULT_CLIP_KIND: ClipKind = 'full'

export const isClipKind = (value: unknown): value is ClipKind => CLIP_KINDS.some((kind) => kind.id === value)

export const CLOSING_LINE_MAX = 300

/** The default closing line per kind (Settings → Calls to action). */
export const DEFAULT_CLOSING_LINES = Object.fromEntries(CLIP_KINDS.map((kind) => [kind.id, kind.closing])) as Record<ClipKind, string>
