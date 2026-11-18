import { Hono } from 'hono'
import {
  PLAYLIST_ROLES,
  playlistGaps,
  playlistWants,
  settingsFromRows,
  shapeUnknown,
  youtubeVideoId,
  type ErrorResponse,
  type PlaylistPreview,
  type PlaylistRole,
  type PlaylistSettings,
  type PlaylistSong,
  type PlaylistState,
  type PlaylistStatusResponse,
  type PlaylistSyncResult,
  type RemoteVideo,
} from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { youtubeAccessToken } from './distribute/google.ts'
import { youtubeShape, type VideoResource } from './distribute/youtube-upload.ts'
import { playlistVideoIds } from './youtube-api.ts'

// YouTube playlists by role (docs/publishing.md → YouTube playlists): the sync reads each role's playlist and adds
// what the songs say belongs there and is missing. It never removes or reorders: the order is the playlist's own
// sorting in Studio. Run by the queue (job `playlists`) after whatever may change what belongs: a statistics run (a
// video turned public), an Art Track found or pasted, a YouTube post checked; and the daily pass.

/** The last sync (settings key, internal: not a SiteSettings field). */
const STATE = 'youtubePlaylistState'

/** Videos added per run, each one subrequest of the invocation's 50 (Workers Free) and 50 quota units. */
const ADDS_PER_RUN = 15

const API = 'https://www.googleapis.com/youtube/v3'

export async function readPlaylistState(db: D1Database): Promise<PlaylistState | null> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(STATE).first<{ value: string }>()
  return row ? (JSON.parse(row.value) as PlaylistState) : null
}

/** The songs as the rules read them: their Art Tracks and published YouTube videos. */
export async function playlistSongs(db: D1Database): Promise<Array<PlaylistSong & { postIds: Record<string, string> }>> {
  const [{ results: songs }, { results: videos }] = (await db.batch([
    db.prepare(`SELECT id, title, youtube_track FROM items WHERE kind = 'song' ORDER BY sort_order, created_at`),
    db.prepare(`SELECT id, item_id, remote_id, remote_url, visibility, remote_video FROM posts WHERE status = 'published' AND platform = 'youtube'`),
  ])) as [
    D1Result<{ id: string; title: string; youtube_track: string | null }>,
    D1Result<{ id: string; item_id: string; remote_id: string | null; remote_url: string | null; visibility: string | null; remote_video: string | null }>,
  ]
  return songs.map((song) => {
    const own = videos.flatMap((video) => {
      const videoId = video.item_id === song.id ? (video.remote_id ?? (video.remote_url ? youtubeVideoId(video.remote_url) : null)) : null
      return videoId ? [{ postId: video.id, videoId, visibility: video.visibility, shape: video.remote_video ? (JSON.parse(video.remote_video) as RemoteVideo) : null }] : []
    })
    return {
      id: song.id,
      title: song.title,
      youtubeTrack: song.youtube_track,
      videos: own.map(({ videoId, visibility, shape }) => ({ videoId, visibility, shape })),
      postIds: Object.fromEntries(own.map((video) => [video.videoId, video.postId])),
    }
  })
}

async function playlistSettings(db: D1Database): Promise<PlaylistSettings> {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return settingsFromRows(results).youtubePlaylists
}

async function youtubeCall<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' } })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error(body?.error?.message ?? `YouTube: HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

/** The songs' YouTube gaps as of the last sync: Settings → YouTube playlists and Attention. */
export async function currentPlaylistGaps(db: D1Database, songs?: PlaylistSong[]) {
  const [settings, state, list] = await Promise.all([playlistSettings(db), readPlaylistState(db), songs ?? playlistSongs(db)])
  return { settings, state, gaps: playlistGaps(list, settings, state) }
}

/** Short or not: YouTube's own frame and length, asked once for public videos the app never read them for (1 unit per 50). */
async function readShapes(db: D1Database, token: string, songs: Awaited<ReturnType<typeof playlistSongs>>) {
  const unread = songs.flatMap((song) => song.videos.filter(shapeUnknown).map((video) => ({ song, video })))
  if (unread.length === 0) return
  const data = await youtubeCall<{ items?: VideoResource[] }>(token, `videos?part=contentDetails,fileDetails&id=${unread.slice(0, 50).map((entry) => entry.video.videoId).join(',')}`)
  const shapes = (data.items ?? []).flatMap((video) => {
    const shape = youtubeShape(video)
    const entry = unread.find((candidate) => candidate.video.videoId === video.id)
    return shape && entry ? [{ entry, shape }] : []
  })
  for (const { entry, shape } of shapes) entry.video.shape = shape
  if (shapes.length > 0) await db.batch(shapes.map(({ entry, shape }) => db.prepare('UPDATE posts SET remote_video = ? WHERE id = ?').bind(JSON.stringify(shape), entry.song.postIds[entry.video.videoId])))
}

export async function syncPlaylists(env: Env): Promise<PlaylistSyncResult> {
  const db = env.DB
  const result: PlaylistSyncResult = { added: 0, failed: 0, left: 0, error: null }
  const settings = await playlistSettings(db)
  const roles = PLAYLIST_ROLES.filter((role) => settings[role.id])
  if (roles.length === 0) return result
  try {
    const { accessToken: token } = await youtubeAccessToken(env)
    const songs = await playlistSongs(db)

    await readShapes(db, token, songs)

    // The channel's playlists: a role's one still there, and its title now.
    const own = await youtubeCall<{ items?: Array<{ id: string; snippet: { title: string } }> }>(token, `playlists?part=snippet&mine=true&maxResults=50`)
    const previous = await readPlaylistState(db)
    const state: PlaylistState = { syncedAt: new Date().toISOString(), playlists: {}, failed: {} }
    for (const role of roles) {
      const id = settings[role.id]!
      const kept = previous?.playlists[role.id]?.id === id ? previous.playlists[role.id]! : null
      const found = (own.items ?? []).find((item) => item.id === id)
      if (!found) {
        state.playlists[role.id] = { id, title: kept?.title ?? id, videoIds: kept?.videoIds ?? [], error: 'The playlist is not on the channel any more: choose another in Settings → YouTube playlists.' }
        continue
      }
      try {
        state.playlists[role.id] = { id, title: found.snippet.title, videoIds: await playlistVideoIds(id, { token }, 1000) }
      } catch (error) {
        state.playlists[role.id] = { id, title: found.snippet.title, videoIds: kept?.videoIds ?? [], error: `YouTube did not give the playlist: ${String(error instanceof Error ? error.message : error)}` }
      }
    }

    // Add what is missing, oldest songs first; a refusal is kept (Attention) and tried again next run.
    const missing = playlistWants(songs).filter((want) => {
      const playlist = state.playlists[want.role]
      return playlist && !playlist.error && !playlist.videoIds.includes(want.videoId)
    })
    for (const want of missing.slice(0, ADDS_PER_RUN)) {
      const playlist = state.playlists[want.role]!
      try {
        await youtubeCall(token, 'playlistItems?part=snippet', {
          method: 'POST',
          body: JSON.stringify({ snippet: { playlistId: playlist.id, resourceId: { kind: 'youtube#video', videoId: want.videoId } } }),
        })
        playlist.videoIds.push(want.videoId)
        result.added++
        console.log(JSON.stringify({ message: 'Added to playlist', role: want.role, playlist: playlist.title, song: want.songId, videoId: want.videoId }))
      } catch (error) {
        state.failed[`${want.role}/${want.videoId}`] = error instanceof Error ? error.message : String(error)
        result.failed++
      }
    }
    result.left = Math.max(0, missing.length - ADDS_PER_RUN)
    await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(STATE, JSON.stringify(state)).run()
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error)
  }
  return result
}

/** What a sync would add to this playlist in this role, nothing written but the videos' frames (a playlist chosen in Settings, before it is saved). */
export async function previewPlaylist(env: Env, role: PlaylistRole, playlistId: string): Promise<PlaylistPreview> {
  const db = env.DB
  const { accessToken: token } = await youtubeAccessToken(env)
  const songs = await playlistSongs(db)
  await readShapes(db, token, songs)
  const own = await youtubeCall<{ items?: Array<{ id: string; snippet: { title: string } }> }>(token, `playlists?part=snippet&mine=true&maxResults=50`)
  const found = (own.items ?? []).find((item) => item.id === playlistId)
  if (!found) throw new Error('This playlist is not on the channel.')
  const videoIds = await playlistVideoIds(playlistId, { token }, 1000)
  const wants = playlistWants(songs).filter((want) => want.role === role)
  return { role, playlistId, title: found.snippet.title, videos: videoIds.length, belonging: wants.length, wouldAdd: wants.filter((want) => !videoIds.includes(want.videoId)) }
}

export const playlists = new Hono<{ Bindings: Env; Variables: AccessVariables }>()

playlists.get('/', async (c) => c.json<PlaylistStatusResponse>(await currentPlaylistGaps(c.env.DB)))

/** Body: { role, playlistId } — what choosing this playlist would add (Settings → YouTube playlists). */
playlists.post('/preview', async (c) => {
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { role?: unknown; playlistId?: unknown }
  const role = PLAYLIST_ROLES.find((entry) => entry.id === body.role)?.id
  if (!role || typeof body.playlistId !== 'string' || !body.playlistId) return c.json<ErrorResponse>({ error: 'Expected { role, playlistId }.' }, 422)
  try {
    return c.json<{ preview: PlaylistPreview }>({ preview: await previewPlaylist(c.env, role, body.playlistId) })
  } catch (error) {
    return c.json<ErrorResponse>({ error: error instanceof Error ? error.message : String(error) }, 502)
  }
})

/** Sync now (Settings → YouTube playlists): the same run as the queue's, answered with the status after it. */
playlists.post('/sync', async (c) => {
  const result = await syncPlaylists(c.env)
  console.log(JSON.stringify({ message: 'Playlists synced', ...result, by: c.get('email') }))
  return c.json<PlaylistStatusResponse & { result: PlaylistSyncResult }>({ ...(await currentPlaylistGaps(c.env.DB)), result })
})
