// `_WeSang/songs.json`: what the app knows about every song, written by the app only, for the library's agents (so they
// need not search the web or ask the app). Each song's record stands on its own, so the file can be split into one
// file per song later without changing what a record says.

export const SONGS_REGISTRY_FILE = 'songs.json'

/** The release as the stores have it (from the last Check the stores; Apple first, then Deezer). */
export interface RegistryRelease {
  isrc: string | null
  upc: string | null
  /** Apple's full line: `℗ 2026 13601550 Records DK`. */
  copyright: string | null
  /** The label alone (Deezer). */
  label: string | null
  releaseTitle: string | null
  recordType: string | null
  /** YYYY-MM-DD. */
  releaseDate: string | null
  genre: string | null
  durationMs: number | null
  explicit: boolean | null
  /** The stores that have it, with the release's page there. */
  stores: Array<{ store: string; url: string | null; firstSeenAt?: string }>
  /** When the stores were asked; null = never (only the codes are known). */
  checkedAt: string | null
  /** The song on YouTube (its Art Track, which YouTube Music plays too); absent = not found yet. */
  youtube?: string
  /** The same Art Track on YouTube Music: the release page's YouTube Music link. */
  youtubeMusic?: string
}

/** A published post or a link: where the song is, and what it says there. */
export interface RegistryLink {
  platform: string
  url: string
  /** Which clip, when there are several. */
  label?: string
  visibility?: string
  checkedAt?: string
  publishedAt?: string
  /** The texts as published (assembled from the package by the templates), where the platform has them. */
  title?: string
  description?: string
  tags?: string[]
  /** Its first comment as chosen in the app (one of the package's song.comments, maybe edited for the post). */
  comment?: string
  /** When that comment was on the platform, as far as the app knows (posted by the app, found, or marked by hand). */
  commentPostedAt?: string
  /** The hook's kind the title uses. */
  hook?: string
  /** A read link page (HyperFollow): what it held. */
  page?: { videoId: string | null; bio: string | null; stores: string[]; storesSeen?: Record<string, string>; doubled?: string[]; readAt: string }
}

export interface RegistrySong {
  title: string
  /** The song's Drive folder (its name), null = none bound. */
  folder: string | null
  /** Shown on the site. */
  onSite: boolean
  /** What the folder is: its profile id (profiles.json next to this file; the default when its package names none). */
  profile: string
  /** null = no ISRC or UPC yet. */
  release: RegistryRelease | null
  /** Published posts, then the site links no post holds. */
  links: RegistryLink[]
  /** What should have happened by now and did not (a late store, a page missing or gone); absent = nothing. */
  attention?: Array<{ kind: string; message: string }>
}

export interface SongsRegistry {
  version: 1
  /** Who writes it and where to add something instead. */
  note: string
  updatedAt: string
  /** In the songs list's order. */
  songs: RegistrySong[]
}

export interface SongsRegistryResult {
  written: boolean
  /** Why not written. */
  reason?: string
  songs?: number
}
