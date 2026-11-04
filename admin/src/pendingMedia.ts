import type { DriveImage, DriveVideo } from '@wesang/shared'

// A new item has no id yet, and its images, preview video and Drive videos all
// hang on the id. So the editor of a new item collects them here and applies
// them right after the first save — the new item's editor shows the same
// blocks as an existing one's.

export interface PendingVideos {
  folder: { id: string; name: string }
  fileIds: string[]
  /** The checked files as Drive listed them (to show them before the save). */
  videos: DriveVideo[]
  /** Each checked video's checked covers (video file id → pictures), likewise. */
  covers: Record<string, DriveImage[]>
}

export interface PendingMedia {
  cover: File | null
  previewVideo: File | null
  videos: PendingVideos | null
}

/** Video file id → its cover file ids, as the binding sends them. */
export const coverIds = (covers: Record<string, DriveImage[]>) =>
  Object.fromEntries(Object.entries(covers).map(([video, pictures]) => [video, pictures.map((picture) => picture.fileId)]))

export const NO_PENDING_MEDIA: PendingMedia = { cover: null, previewVideo: null, videos: null }
