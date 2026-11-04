// Sources: a platform's own videos, to start a song from one ("New song from…").

import type { SongPackageResponse } from './package/song-package.ts'

/** One video on a platform, and whether a song already has it. */
export interface SourceVideo {
  /** The platform's id (YouTube video id, Instagram media id). */
  remoteId: string
  title: string
  /** Full text as the platform has it. */
  description: string
  /** YYYY-MM-DD. */
  publishedAt: string | null
  thumbnailUrl: string | null
  durationSeconds: number | null
  /** public / unlisted / private (YouTube); null where there is no such thing. */
  privacy: string | null
  url: string
  /** The song that already has this video, if any. */
  itemId: string | null
}

export interface SourceListResponse {
  platform: string
  /** The account listed, e.g. the channel title. */
  accountName: string | null
  videos: SourceVideo[]
  /** E.g. "Public videos only: connect YouTube to see all." */
  note: string | null
  /** Songs whose post here was sent as a draft and still waits for its public video (TikTok): attach one instead of creating a song. */
  /** Sent TikTok drafts still waiting for their video: the post, its song and how to name it. */
  waiting: Array<{ itemId: string; postId: string; title: string }>
}

/** Platforms a song can start from, and why not where it cannot (yet). */
export const SONG_SOURCES: Array<{ id: string; label: string; disabled?: string }> = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
]

/** Settings → Google Drive: the service account, the root folder and whether it can be read. */
export interface DriveStatus {
  /** Who to share the root folder with; null when the key secret is missing. */
  serviceAccountEmail: string | null
  rootFolderId: string | null
  /** The root folder as the service account sees it; null when not readable (see `error`). */
  root: { id: string; name: string } | null
  /** Its subfolders (the songs' folders). */
  folderCount: number | null
  error: string | null
}

/** A video file on Drive, as listed (inside a song's folder, subfolders included). */
export interface DriveVideo {
  fileId: string
  name: string
  /** Subfolders below the song's folder ('' at its top), e.g. 'shorts/final'. */
  path: string
  mimeType: string
  sizeBytes: number | null
  durationSeconds: number | null
  width: number | null
  height: number | null
  /** Changes when the file's content is replaced. */
  md5: string | null
  modifiedTime: string | null
}

/** YouTube makes a Short of a vertical or square video up to 3 minutes. */
export const SHORT_MAX_SECONDS = 180

/**
 * Whether YouTube makes this video a Short: by its frame and length, or — before Drive knows the
 * frame — by the aspect mark in its name (`[Video, Teaser, 9x16]`). An unknown length counts as short
 * enough; null when nothing tells the shape.
 */
export function isYoutubeShort(video: { name: string; width: number | null; height: number | null; durationSeconds: number | null }): boolean | null {
  if (video.durationSeconds !== null && video.durationSeconds > SHORT_MAX_SECONDS) return false
  if (video.width && video.height) return video.height >= video.width
  const mark = /\[[^\]]*\b(\d+)x(\d+)\b[^\]]*\]/i.exec(video.name)
  return mark ? Number(mark[2]) >= Number(mark[1]) : null
}

/** A video the song is bound to (confirmed), compared with Drive now. */
export interface SongVideo extends DriveVideo {
  confirmedAt: string
  /** Its covers (`[CoverVideo…]` pictures confirmed for it): optional, any number; a post picks one. */
  covers: SongVideoCover[]
  /** Not in the folder any more (deleted, moved out, or not readable). */
  missing: boolean
  /** Its content changed on Drive since it was confirmed (md5 differs); the facts shown are the current ones. */
  changed: boolean
}

export interface SongVideosResponse {
  folder: { id: string; name: string } | null
  videos: SongVideo[]
  /** Drive could not be read right now: the videos are as stored. */
  driveError: string | null
}

/** 'Starlight (Radio Edit)!' → 'starlight radio edit': for comparing titles. */
const simpleTitle = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/**
 * The same song by its title: equal once punctuation, case and accents are gone, or
 * the title with something after it — a version ('Starlight (Acoustic)' on a store),
 * an old imported title ('Off Duty | We Sang'). 'Mr. Handyman' matches the folder 'Mr Handyman'.
 */
export function sameTitle(candidate: string, title: string): boolean {
  const a = simpleTitle(candidate)
  const b = simpleTitle(title)
  return b !== '' && (a === b || a.startsWith(`${b} `))
}

/** A picture in a song's folder (its `Image/` or anywhere below), with its pixel size from Drive. */
export interface DriveImage {
  fileId: string
  name: string
  /** Subfolders below the song's folder ('' at its top), e.g. 'Image'. */
  path: string
  mimeType: string
  sizeBytes: number | null
  width: number | null
  height: number | null
  /** Changes with the file (for its thumbnail's URL); null when not asked. */
  modifiedTime: string | null
}

/** A video cover bound to a video of a song (`[CoverVideo, 9x16]`), as confirmed and compared with Drive now. */
export interface SongVideoCover extends DriveImage {
  confirmedAt: string
  /** Not in the folder any more (deleted, moved out, or not readable). */
  missing: boolean
}

/** A video cover's role in its file name: `[CoverVideo, <aspect>, …]` (the media library's images.md). */
export const isVideoCoverName = (name: string) => fileRole(name)?.toLowerCase() === 'covervideo'

/** The marks after the role, lower case ("Starlight [Video, Teaser, 9x16].mp4" → ['teaser', '9x16']). */
export const fileMarks = (name: string) =>
  (/\[([^\]]*)\]/.exec(name)?.[1] ?? '')
    .split(',')
    .slice(1)
    .map((mark) => mark.trim().toLowerCase())
    .filter(Boolean)

/**
 * Whether a video cover is named for a video: every mark of the cover is one of the video's (`[CoverVideo, 9x16]` →
 * any `9x16` video; `[CoverVideo, Teaser, 9x16]` → `[Video, Teaser, 9x16]` only; no marks → any video). What the app
 * binds by itself (a song from its folder, bind_video_covers); the files dialog checks it first and allows any.
 */
export function coverNamedFor(cover: string, video: string): boolean {
  const marks = new Set(fileMarks(video))
  return fileMarks(cover).every((mark) => marks.has(mark))
}

/** Each video's covers by their names (`coverNamedFor`): video file id → cover file ids. */
export const coversByName = (videos: Array<{ fileId: string; name: string }>, covers: Array<{ fileId: string; name: string }>): Record<string, string[]> =>
  Object.fromEntries(videos.map((video) => [video.fileId, covers.filter((cover) => coverNamedFor(cover.name, video.name)).map((cover) => cover.fileId)]))

/**
 * Whether a picture fits a video's frame: the same proportions within 1 % (1080 × 1920 and 2160 × 3840 alike; a few
 * pixels of an encoder's rounding aside). Unknown sizes: null (nothing to compare).
 */
export function sameAspect(a: { width: number | null; height: number | null }, b: { width: number | null; height: number | null }): boolean | null {
  if (!a.width || !a.height || !b.width || !b.height) return null
  const ratio = a.width / a.height
  const other = b.width / b.height
  return Math.abs(ratio - other) / other <= 0.01
}

/**
 * The role of a file in a song folder: the first element inside its brackets
 * ("Off Duty [Cover, Square].jpg" → "Cover"); null without brackets. See the media
 * library's contract (media-kit/app/contract.md).
 */
export function fileRole(name: string): string | null {
  const inside = /\[([^\]]*)\]/.exec(name)?.[1]
  return inside?.split(',')[0]?.trim() || null
}

/** Everything a song can take from its folder at once: the package, the videos, the covers. */
export interface DriveFolderContents {
  folder: { id: string; name: string }
  /** The song already bound to this folder (one folder per song). */
  itemId: string | null
  itemTitle: string | null
  package: SongPackageResponse
  videos: DriveVideo[]
  /** Pictures whose role is `Cover`, by name. */
  covers: DriveImage[]
  /** Pictures whose role is `CoverVideo`, by name. */
  videoCovers: DriveImage[]
}

/** A folder of the root, and the song bound to it if any. */
export interface DriveSongFolder {
  id: string
  name: string
  modifiedTime: string
  itemId: string | null
  itemTitle: string | null
}

/** The cover picture of each song folder not bound to a song yet (folder id → the file), for the New song list. */
export interface DriveFolderCoversResponse {
  covers: Record<string, { fileId: string; modifiedTime: string }>
}

/** "16:9", "9:16", "1:1", "4:5"… — or the ratio with two decimals. */
export function aspectLabel(width: number, height: number): string {
  const known: Array<[string, number]> = [
    ['16:9', 16 / 9],
    ['9:16', 9 / 16],
    ['1:1', 1],
    ['4:5', 4 / 5],
    ['4:3', 4 / 3],
    ['21:9', 21 / 9],
  ]
  const ratio = width / height
  return known.find(([, value]) => Math.abs(value - ratio) < 0.02)?.[0] ?? `${ratio.toFixed(2)}:1`
}

/** The extension of a file name, lower case ('mp4'); '' without one. */
export const fileExtension = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase()
