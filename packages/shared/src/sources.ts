// Sources: a platform's own videos, to start a song from one ("New song from…").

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

/** A video the song is bound to (confirmed), compared with Drive now. */
export interface SongVideo extends DriveVideo {
  confirmedAt: string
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

/** A folder of the root, and the song bound to it if any. */
export interface DriveSongFolder {
  id: string
  name: string
  modifiedTime: string
  itemId: string | null
  itemTitle: string | null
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
