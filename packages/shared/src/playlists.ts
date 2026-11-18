// YouTube playlists by role (docs/publishing.md → YouTube playlists): the channel's playlists Eugene picks in Settings,
// and what each should hold by the songs. The app only adds what is missing; it never removes or reorders.

import { isYoutubeShort } from './sources.ts'

export const PLAYLIST_ROLES = [
  { id: 'musicVideos', label: 'Music videos', description: 'Every public YouTube video of a song that is not a Short.' },
  { id: 'discography', label: 'Discography', description: 'Every song’s Art Track: the song on YouTube, as DistroKid delivered it.' },
] as const

export type PlaylistRole = (typeof PLAYLIST_ROLES)[number]['id']

/** Settings → YouTube playlists: the playlist id per role, null = the role is off. */
export type PlaylistSettings = Record<PlaylistRole, string | null>

export const DEFAULT_PLAYLISTS: PlaylistSettings = { musicVideos: null, discography: null }

const PLAYLIST_ID = /^[\w-]{10,64}$/

/** Stored or sent values checked; a bad id is an error at `youtubePlaylists.<role>`. */
export function playlistSettingsFrom(raw: unknown, errors: Record<string, string>): PlaylistSettings {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const result: PlaylistSettings = { ...DEFAULT_PLAYLISTS }
  for (const role of PLAYLIST_ROLES) {
    const value = typeof given[role.id] === 'string' ? (given[role.id] as string).trim() : ''
    if (!value) continue
    if (PLAYLIST_ID.test(value)) result[role.id] = value
    else errors[`youtubePlaylists.${role.id}`] = 'Choose one of the channel’s playlists.'
  }
  return result
}

/** What the rules need to know of a song. */
export interface PlaylistSong {
  id: string
  title: string
  /** items.youtube_track: the Art Track's video id. */
  youtubeTrack: string | null
  /** Its published YouTube videos: visibility as YouTube last said, frame and length as YouTube reported (null: not read yet). */
  videos: Array<{ videoId: string; visibility: string | null; shape: { width: number | null; height: number | null; durationSeconds: number | null } | null }>
}

export interface PlaylistWant {
  role: PlaylistRole
  songId: string
  title: string
  videoId: string
}

/** A published video whose frame is not known yet: whether it is a Short cannot be told until YouTube is asked. */
export const shapeUnknown = (video: PlaylistSong['videos'][number]) => video.visibility === 'public' && isShort(video) === null

const isShort = (video: PlaylistSong['videos'][number]) => (video.shape ? isYoutubeShort({ name: '', ...video.shape }) : null)

/** Every video a role's playlist should hold, by the songs. */
export function playlistWants(songs: PlaylistSong[]): PlaylistWant[] {
  return songs.flatMap((song) => [
    // Public only: a private draft in a public playlist is hidden from viewers and only clutters its order.
    ...song.videos.filter((video) => video.visibility === 'public' && isShort(video) === false).map((video) => ({ role: 'musicVideos' as const, songId: song.id, title: song.title, videoId: video.videoId })),
    ...(song.youtubeTrack ? [{ role: 'discography' as const, songId: song.id, title: song.title, videoId: song.youtubeTrack }] : []),
  ])
}

/** The last sync (an internal settings key, not a SiteSettings field): per role, the playlist as it was read and added to. */
export interface PlaylistState {
  syncedAt: string
  playlists: Partial<Record<PlaylistRole, { id: string; title: string; videoIds: string[]; error?: string }>>
  /** `<role>/<videoId>` → why YouTube refused to add it. */
  failed: Record<string, string>
}

/** A video missing from its role's playlist, as of the last sync. */
export interface PlaylistGap extends PlaylistWant {
  playlist: string
  /** Why it is not there: YouTube refused it, or the playlist itself could not be read. Null: not added yet. */
  reason: string | null
}

/** The wants the last sync of the role's current playlist did not find there. A role with no sync of its playlist yet says nothing. */
export function playlistGaps(songs: PlaylistSong[], settings: PlaylistSettings, state: PlaylistState | null): PlaylistGap[] {
  if (!state) return []
  return playlistWants(songs).flatMap((want) => {
    const playlist = state.playlists[want.role]
    if (!settings[want.role] || !playlist || playlist.id !== settings[want.role] || playlist.videoIds.includes(want.videoId)) return []
    return [{ ...want, playlist: playlist.title, reason: playlist.error ?? state.failed[`${want.role}/${want.videoId}`] ?? null }]
  })
}

export interface PlaylistSyncResult {
  added: number
  failed: number
  /** Left for the next run (the run's limit). */
  left: number
  error: string | null
}

/** What choosing a playlist for a role would add, read before it is saved. */
export interface PlaylistPreview {
  role: PlaylistRole
  playlistId: string
  title: string
  /** Videos in the playlist now. */
  videos: number
  /** Videos that belong there by the songs. */
  belonging: number
  wouldAdd: PlaylistWant[]
}

export interface PlaylistStatusResponse {
  settings: PlaylistSettings
  state: PlaylistState | null
  gaps: PlaylistGap[]
}
