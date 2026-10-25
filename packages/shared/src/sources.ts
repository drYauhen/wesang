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
  waiting: Array<{ itemId: string; title: string }>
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
