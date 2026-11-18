import type {
  AdminItem,
  AttentionResponse,
  KnownAttention,
  CadenceFacts,
  ClipKind,
  HookKind,
  AdminItemListResponse,
  AdminItemResponse,
  ErrorResponse,
  FieldErrors,
  ItemInput,
  LinkLogEntry,
  LinkGuess,
  LinkPage,
  LinkPreview,
  LinkPreviewResponse,
  Platform,
  PlatformListResponse,
  ReleaseCandidatesResponse,
  SettingsResponse,
  SiteSettings,
  SourceListResponse,
  DriveStatus,
  DriveSongFolder,
  DriveFolderCoversResponse,
  PostReach,
  DriveFolderContents,
  DriveImage,
  DriveVideo,
  SongVideosResponse,
  Connection,
  Post,
  PostCandidate,
  PostCheck,
  PostInput,
  Release,
  ReleaseInput,
  SongStatsResponse,
  SongPackageResponse,
  SongsRegistryResult,
  LibraryTag,
  TagInput,
  TagLibraryDiff,
  TagLibraryResponse,
  PlaylistPreview,
  PlaylistRole,
  PlaylistStatusResponse,
  PlaylistSyncResult,
} from '@wesang/shared'
import { askApple, type PostCommentState } from '@wesang/shared'
import { API_HEADERS, isSessionEnd, sessionEnded } from './session'

export class ApiError extends Error {
  readonly status: number
  readonly fields: FieldErrors

  constructor(status: number, body: ErrorResponse | null) {
    super(body?.error ?? `HTTP ${status}`)
    this.status = status
    this.fields = body?.fields ?? {}
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { ...API_HEADERS, ...(typeof init?.body === 'string' ? { 'content-type': 'application/json' } : init?.headers) },
    // Our API never redirects: a redirect is Access sending us to its login page.
    redirect: 'manual',
  })
  if (isSessionEnd(res.status, res.type)) {
    sessionEnded()
    throw new ApiError(401, { error: 'Your session has ended: sign in again.' })
  }
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null))
  return (res.status === 204 ? undefined : await res.json()) as T
}

const json = (body: unknown) => JSON.stringify(body)

/** Per platform: posts to collect, collected, what went wrong. */
export type StatsSummary = Record<string, { posts: number; collected: number; withoutId: number; error: string | null }>

export interface StatsStatus {
  lastRun: { startedAt: string; finishedAt: string | null; trigger: string; summary: StatsSummary } | null
  stored: { snapshots: number; days: number; first: string | null }
}

/** A post's comment after a change (PostComment). */
export interface PostCommentAnswer {
  comment: string | null
  commentState: PostCommentState | null
}

export const api = {
  statsStatus: () => request<StatsStatus>('/stats/status'),
  collectStats: () => request<{ summary: StatsSummary }>('/stats/collect', { method: 'POST' }),
  songStats: async (id: string) => (await request<SongStatsResponse>(`/stats/items/${id}`)).posts,
  me: () => request<{ email: string }>('/me'),

  items: async () => (await request<AdminItemListResponse>('/items')).items,
  item: async (id: string) => (await request<AdminItemResponse>(`/items/${id}`)).item,
  writeSongsRegistry: () => request<SongsRegistryResult>('/drive/songs-registry', { method: 'POST' }),
  createItem: async (input: ItemInput) =>
    (await request<AdminItemResponse>('/items', { method: 'POST', body: json(input) })).item,
  updateItem: async (id: string, input: ItemInput) =>
    (await request<AdminItemResponse>(`/items/${id}`, { method: 'PUT', body: json(input) })).item,
  deleteItem: (id: string) => request<void>(`/items/${id}`, { method: 'DELETE' }),
  setPublished: async (id: string, isPublished: boolean) =>
    (await request<AdminItemResponse>(`/items/${id}/published`, { method: 'PUT', body: json({ isPublished }) })).item,
  reorderItems: (ids: string[]) => request<void>('/items/order', { method: 'PUT', body: json({ ids }) }),

  uploadCover: async (id: string, file: File) =>
    (await request<AdminItemResponse>(`/items/${id}/cover`, { method: 'PUT', body: file, headers: { 'content-type': file.type } }))
      .item,
  importCover: async (id: string, url: string) =>
    (await request<AdminItemResponse>(`/items/${id}/cover/import`, { method: 'POST', body: json({ url }) })).item,
  deleteCover: async (id: string) => (await request<AdminItemResponse>(`/items/${id}/cover`, { method: 'DELETE' })).item,
  importFrames: async (id: string, url: string) =>
    (await request<AdminItemResponse>(`/items/${id}/frames/import`, { method: 'POST', body: json({ url }) })).item,
  deleteFrames: async (id: string) => (await request<AdminItemResponse>(`/items/${id}/frames`, { method: 'DELETE' })).item,
  uploadPreviewVideo: async (id: string, file: File) =>
    (
      await request<AdminItemResponse>(`/items/${id}/preview-video`, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      })
    ).item,
  deletePreviewVideo: async (id: string) =>
    (await request<AdminItemResponse>(`/items/${id}/preview-video`, { method: 'DELETE' })).item,
  backfillFrames: () => request<{ candidates: number; filled: number }>('/frames/backfill', { method: 'POST' }),
  postReach: async () => (await request<{ posts: PostReach[] }>('/post-reach')).posts,
  /** The platform's videos that may be this draft or sent post, published there by hand. */
  findPost: (itemId: string, postId: string) => request<{ candidates: PostCandidate[]; note: string | null }>(`/items/${itemId}/posts/${postId}/find`),
  linkPages: async () => (await request<{ pages: LinkPage[] }>('/link-pages')).pages,
  cadence: () => request<CadenceFacts>('/cadence'),
  /** What should have happened by now and did not (the rules: attention.ts of @wesang/shared). */
  attention: () => request<AttentionResponse>('/attention'),
  /** Marks a notice's keys known: it is not shown again. */
  markAttentionKnown: (keys: string[]) => request<AttentionResponse>('/attention/known', { method: 'POST', body: json({ keys }) }),
  /** The keys marked known (Settings → Attention). */
  knownAttention: async () => (await request<{ known: KnownAttention[] }>('/attention/known')).known,
  /** Show again: the keys are no longer known. */
  showAttentionAgain: (keys: string[]) => request<AttentionResponse>('/attention/unknown', { method: 'POST', body: json({ keys }) }),
  backfillSmallCovers: () => request<{ candidates: number; filled: number }>('/small-covers/backfill', { method: 'POST' }),
  linkPreview: async (url: string) =>
    (await request<LinkPreviewResponse>('/link-preview', { method: 'POST', body: json({ url }) })).preview,

  sources: (platform: string) => request<SourceListResponse>(`/sources/${platform}`),
  createFromSource: async (platform: string, remoteId: string) =>
    (await request<AdminItemResponse>(`/sources/${platform}/${encodeURIComponent(remoteId)}`, { method: 'POST' })).item,
  posts: async (itemId: string) => (await request<{ posts: Post[] }>(`/items/${itemId}/posts`)).posts,
  /** A new draft of the song on a platform (one more, if there are posts there already). */
  createPost: async (itemId: string, platform: string, input: PostInput) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts`, { method: 'POST', body: json({ ...input, platform }) })).post,
  savePost: async (itemId: string, postId: string, input: PostInput | { remoteUrl: string; remoteId?: string; caption?: string } | { label: string } | { status: 'draft' } | { clipKind?: ClipKind | null; hook?: string | null }) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts/${postId}`, { method: 'PUT', body: json(input) })).post,
  /** Deletes the published post's video on the platform (YouTube) for good; the post comes back a draft. */
  deleteRemotePost: async (itemId: string, postId: string) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts/${postId}/delete-remote`, { method: 'POST' })).post,
  savePostComment: (itemId: string, postId: string, comment: string | null) =>
    request<PostCommentAnswer>(`/items/${itemId}/posts/${postId}/comment`, { method: 'PUT', body: JSON.stringify({ comment }) }),
  markPostComment: (itemId: string, postId: string, posted: boolean) =>
    request<PostCommentAnswer>(`/items/${itemId}/posts/${postId}/comment/posted`, { method: 'POST', body: JSON.stringify({ posted }) }),
  sendPostComment: (itemId: string, postId: string) => request<PostCommentAnswer>(`/items/${itemId}/posts/${postId}/comment/send`, { method: 'POST' }),
  showOnSite: (itemId: string, postId: string) => request<void>(`/items/${itemId}/posts/${postId}/site-link`, { method: 'POST' }),
  /** Asks the stores about the song's saved ISRC / UPC (Apple from here, Deezer from the Worker); the song comes back with the answer. */
  checkRelease: async (item: AdminItem) => {
    const apple = item.upc ? await askApple(item.upc) : undefined
    return (await request<{ item: AdminItem }>(`/items/${item.id}/release-check`, { method: 'POST', body: JSON.stringify({ apple }) })).item
  },
  /** The song among the artist's releases on Deezer: candidates with their codes (nothing is saved). */
  /** The song on YouTube by its title (the Topic channel); the song as it is now, and what was found. */
  findYoutubeTrack: (itemId: string) =>
    request<{ item: AdminItem; result: { found: string[]; ambiguous: string[]; notYet: string[] } }>(`/items/${itemId}/youtube-track-find`, { method: 'POST' }),
  findRelease: async (itemId: string) => (await request<ReleaseCandidatesResponse>(`/items/${itemId}/release-find`, { method: 'POST' })).candidates,
  remotePost: (itemId: string, postId: string) =>
    request<{ title: string; description: string; tags: string[]; options: Record<string, string | boolean | null>; unknown?: string[] }>(
      `/items/${itemId}/posts/${postId}/remote`,
    ),
  checkPost: async (itemId: string, postId: string) =>
    (await request<{ check: PostCheck }>(`/items/${itemId}/posts/${postId}/check`)).check,
  adoptPost: async (itemId: string, postId: string) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts/${postId}/adopt`, { method: 'POST' })).post,
  updatePost: async (itemId: string, postId: string, input: PostInput) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts/${postId}/update`, { method: 'POST', body: json(input) })).post,
  /** A link platform's page made elsewhere. */
  guessLink: (itemId: string, platform: string) => request<LinkGuess>(`/items/${itemId}/links/guess?platform=${encodeURIComponent(platform)}`),
  addLink: async (itemId: string, platform: string, url: string, label?: string) =>
    (await request<{ post: Post }>(`/items/${itemId}/links`, { method: 'POST', body: json({ platform, url, label }) })).post,
  changeLink: async (itemId: string, postId: string, url: string) =>
    (await request<{ post: Post }>(`/items/${itemId}/posts/${postId}/link`, { method: 'PUT', body: json({ url }) })).post,
  linkLog: async (itemId: string, postId: string) => (await request<{ log: LinkLogEntry[] }>(`/items/${itemId}/posts/${postId}/link-log`)).log,
  /** A draft; `forget`: a post that went out (it stays on the platform). */
  deletePost: (itemId: string, postId: string, forget = false) =>
    request<void>(`/items/${itemId}/posts/${postId}${forget ? '?forget=1' : ''}`, { method: 'DELETE' }),
  releases: async (itemId?: string) =>
    (await request<{ releases: Release[] }>(itemId ? `/releases?itemId=${encodeURIComponent(itemId)}` : '/releases')).releases,
  createRelease: (input: ReleaseInput) => request<{ release: Release }>('/releases', { method: 'POST', body: json(input) }),
  youtubeSession: (releaseId: string, size: number, type: string) =>
    request<{ uploadUrl: string }>(`/releases/${releaseId}/youtube/session`, { method: 'POST', body: json({ size, type }) }),
  tiktokSession: (releaseId: string, size: number) =>
    request<{ publishId: string; uploadUrl: string; chunkSize: number; chunkCount: number }>(`/releases/${releaseId}/tiktok/session`, {
      method: 'POST',
      body: json({ size }),
    }),
  tiktokStatus: (releaseId: string) =>
    request<{ status: string; failReason: string | null }>(`/releases/${releaseId}/tiktok/status`, { method: 'POST' }),
  facebookSession: (releaseId: string, size: number, type: string) =>
    request<{ key: string; uploadId: string; chunkSize: number; chunkCount: number }>(`/releases/${releaseId}/facebook/session`, {
      method: 'POST',
      body: json({ size, type }),
    }),
  facebookTransfer: (releaseId: string, body: { key: string; uploadId: string; parts: Array<{ partNumber: number; etag: string }> }) =>
    request<{ ok: true }>(`/releases/${releaseId}/facebook/transfer`, { method: 'POST', body: json(body) }),
  facebookStatus: (releaseId: string) =>
    request<{ state: 'uploading' | 'processing' | 'draft' | 'scheduled' | 'published'; url?: string | null }>(`/releases/${releaseId}/facebook/status`, {
      method: 'POST',
    }),
  instagramUpload: (releaseId: string, size: number, type: string) =>
    request<{ key: string; uploadId: string; chunkSize: number; chunkCount: number }>(`/releases/${releaseId}/instagram/upload`, {
      method: 'POST',
      body: json({ size, type }),
    }),
  youtubeDriveChunk: (releaseId: string, body: { uploadUrl: string; fileId: string; start: number; end: number; total: number }) =>
    request<{ next: number } | { done: true; id: string | null }>(`/releases/${releaseId}/youtube/drive-chunk`, { method: 'POST', body: json(body) }),
  tiktokDriveChunk: (releaseId: string, body: { uploadUrl: string; fileId: string; start: number; end: number; total: number }) =>
    request<{ status: number }>(`/releases/${releaseId}/tiktok/drive-chunk`, { method: 'POST', body: json(body) }),
  /** A part of the temporary R2 file Instagram / Facebook fetch, read from Drive by the Worker. */
  drivePart: (releaseId: string, platform: 'instagram' | 'facebook', body: { key: string; uploadId: string; part: number; fileId: string; start: number; end: number }) =>
    request<{ partNumber: number; etag: string }>(`/releases/${releaseId}/${platform}/drive-part`, { method: 'POST', body: json(body) }),
  instagramContainer: (releaseId: string, body: { key: string; uploadId: string; parts: Array<{ partNumber: number; etag: string }> }) =>
    request<{ containerId: string }>(`/releases/${releaseId}/instagram/container`, { method: 'POST', body: json(body) }),
  instagramStatus: (releaseId: string) =>
    request<{ status: string; url?: string | null }>(`/releases/${releaseId}/instagram/status`, { method: 'POST' }),
  releaseResult: (releaseId: string, platform: string, result: { remoteId?: string; error?: string }) =>
    request<{ release: Release; warning?: string }>(`/releases/${releaseId}/${platform}/result`, { method: 'POST', body: json(result) }),
  playlistStatus: () => request<PlaylistStatusResponse>('/playlists'),
  previewPlaylist: async (role: PlaylistRole, playlistId: string) =>
    (await request<{ preview: PlaylistPreview }>('/playlists/preview', { method: 'POST', body: JSON.stringify({ role, playlistId }) })).preview,
  syncPlaylists: () => request<PlaylistStatusResponse & { result: PlaylistSyncResult }>('/playlists/sync', { method: 'POST' }),
  youtubePlaylists: async () => (await request<{ options: Array<{ id: string; label: string }> }>('/connections/youtube/playlists')).options,
  driveSongFolders: async () => (await request<{ folders: DriveSongFolder[] }>('/drive/song-folders')).folders,
  driveFolderCovers: async () => (await request<DriveFolderCoversResponse>('/drive/song-folders/covers')).covers,
  /** A folder's videos and video covers, live (the binding dialog). */
  driveFolderVideos: (folderId: string) => request<{ videos: DriveVideo[]; covers: DriveImage[] }>(`/drive/folders/${encodeURIComponent(folderId)}/videos`),
  songVideos: (itemId: string) => request<SongVideosResponse>(`/items/${itemId}/videos`),
  /** `covers`: exactly these covers of each video (video file id → cover file ids; a kept video keeps its own without it). */
  bindSongVideos: (itemId: string, folderId: string, fileIds: string[], covers?: Record<string, string[]>) =>
    request<{ ok: true }>(`/items/${itemId}/videos`, { method: 'PUT', body: json({ folderId, fileIds, covers }) }),
  songPackage: (itemId: string) => request<SongPackageResponse>(`/items/${itemId}/package`),
  /** The package's links into the song (read again from Drive by the server); `replace`: the changed ones confirmed. */
  applyPackageLinks: async (itemId: string, replace: string[]) =>
    (await request<{ posts: Post[] }>(`/items/${itemId}/package-links`, { method: 'POST', body: json({ replace }) })).posts,
  driveFolderContents: (folderId: string) => request<DriveFolderContents>(`/drive/folders/${encodeURIComponent(folderId)}/contents`),
  /** A cover picture of the song's bound folder, as a file (to shrink and upload). */
  driveCoverFile: async (itemId: string, cover: { fileId: string; name: string; mimeType: string }) => {
    const res = await fetch(`/api/items/${itemId}/drive-cover/${encodeURIComponent(cover.fileId)}`, { headers: API_HEADERS, redirect: 'manual' })
    if (isSessionEnd(res.status, res.type)) {
      sessionEnded()
      throw new ApiError(401, { error: 'Your session has ended: sign in again.' })
    }
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null))
    return new File([await res.blob()], cover.name, { type: cover.mimeType })
  },
  hookKinds: () => request<{ kinds: HookKind[] | null; error?: string }>('/drive/hook-kinds'),
  unbindSongVideos: (itemId: string) => request<void>(`/items/${itemId}/videos`, { method: 'DELETE' }),
  driveStatus: async () => (await request<{ status: DriveStatus }>('/drive/status')).status,
  connections: async () => (await request<{ connections: Connection[] }>('/connections')).connections,
  disconnect: (platform: string) => request<void>(`/connections/${platform}`, { method: 'DELETE' }),

  settings: async () => (await request<SettingsResponse>('/settings')).settings,
  updateSettings: async (settings: SiteSettings) =>
    (await request<SettingsResponse>('/settings', { method: 'PUT', body: json(settings) })).settings,

  tagLibrary: () => request<TagLibraryResponse>('/tags'),
  /** The text of a tags.json file, checked against the library: what an import would change. */
  previewTagImport: async (file: string) => (await request<{ diff: TagLibraryDiff }>('/tags/import/preview', { method: 'POST', body: file })).diff,
  importTags: (file: string) => request<TagLibraryResponse>('/tags/import', { method: 'POST', body: file }),
  restoreTags: () => request<TagLibraryResponse>('/tags/restore', { method: 'POST' }),
  addTag: (tag: TagInput) => request<LibraryTag>('/tags', { method: 'POST', body: json(tag) }),
  updateTag: (key: string, tag: TagInput) => request<LibraryTag>(`/tags/${encodeURIComponent(key)}`, { method: 'PUT', body: json(tag) }),
  removeTag: (key: string) => request<void>(`/tags/${encodeURIComponent(key)}`, { method: 'DELETE' }),

  platforms: async () => (await request<PlatformListResponse>('/platforms')).platforms,
  reorderPlatforms: (ids: string[]) => request<void>('/platforms/order', { method: 'PUT', body: json({ ids }) }),
}

/** `/media/<key>` URL for an R2 key (same rule as the Workers). */
export function mediaUrl(key: string): string {
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`
}

/** The picture before an item's title in lists: the cover's small copy, else the cover itself, else none. */
/** Drive's small picture of a file (a folder's cover before it is a song), changing with the file. */
export const driveThumbnailUrl = (cover: { fileId: string; modifiedTime: string }) =>
  `/api/drive/thumbnails/${encodeURIComponent(cover.fileId)}?v=${encodeURIComponent(cover.modifiedTime)}`

export const smallCoverUrl = (item: Pick<AdminItem, 'coverSmallKey' | 'thumbnailKey'>) => {
  const key = item.coverSmallKey ?? item.thumbnailKey
  return key ? mediaUrl(key) : null
}

/** Platforms whose links can describe themselves (oEmbed). */
export const PREVIEWABLE_PLATFORMS = ['youtube', 'youtube-shorts', 'youtube-music', 'tiktok', 'vimeo']

export type { AdminItem, LinkPreview, Platform }

/** An item's title as shown in the admin: a new song may have none yet. */
export const titleOf = (item: Pick<AdminItem, 'title' | 'kind'>) => item.title.trim() || (item.kind === 'song' ? 'Untitled song' : 'Untitled')
