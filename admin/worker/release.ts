import { Hono } from 'hono'
import { askApple, folderProfile, isOverdue, missingStore, normalizeIsrc, normalizeUpc, sameTitle, settingsFromRows, songSlug, type AdminItemResponse, type ErrorResponse, type ReleaseCandidate, type ReleaseCandidatesResponse, type ReleaseCheck, type ReleaseStore, withFirstSeen } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { attentionSettings } from './attention.ts'
import { NotConnectedError, youtubeAccessToken } from './distribute/google.ts'
import { loadItem } from './items.ts'

// A song's audio release (DistroKid): is it live in the stores? Asked of two public
// APIs without keys — Deezer by ISRC (the recording), here; Apple by UPC (the release;
// its lookup takes no ISRC), in the browser (askApple of @wesang/shared), which sends its
// answer along —, the answer (with each store's small cover) kept on the song, so its page
// shows it at once; the daily pass asks too (checkReleases). Spotify needs keys for a code lookup.
// Find codes goes the other way: the song's title among our artist's releases on
// Deezer (its search does not find a new artist with a common name; the artist's
// album list does), each with its UPC and the track's ISRC. The daily pass and a song
// created by an agent do it by themselves (findMissingCodes), taking only one answer.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

async function deezer(isrc: string): Promise<ReleaseStore> {
  try {
    const res = await fetch(`https://api.deezer.com/track/isrc:${encodeURIComponent(isrc)}`)
    const data = (await res.json()) as {
      error?: { code?: number; message?: string }
      title?: string
      link?: string
      duration?: number
      explicit_lyrics?: boolean
      release_date?: string
      artist?: { name?: string }
      album?: { id?: number; title?: string; cover_medium?: string; cover_small?: string }
    }
    // 800: no data — not (or not yet) on Deezer.
    if (data.error) return data.error.code === 800 ? missingStore('deezer', 'isrc') : missingStore('deezer', 'isrc', data.error.message ?? 'error')
    // The label, the type and the genre live on the album; without it the track is still found.
    const album = data.album?.id
      ? await deezerGet<{ label?: string; record_type?: string; genres?: { data?: Array<{ name?: string }> } }>(`album/${data.album.id}`).catch(() => null)
      : null
    return {
      store: 'deezer',
      by: 'isrc',
      found: true,
      title: data.title ?? null,
      artist: data.artist?.name ?? null,
      coverUrl: data.album?.cover_medium ?? data.album?.cover_small ?? null,
      url: data.link ?? null,
      copyright: album?.label ?? null,
      releaseTitle: data.album?.title ?? null,
      recordType: album?.record_type ?? null,
      releaseDate: data.release_date ?? null,
      genre: album?.genres?.data?.[0]?.name ?? null,
      durationMs: data.duration ? data.duration * 1000 : null,
      explicit: data.explicit_lyrics ?? null,
    }
  } catch (error) {
    return missingStore('deezer', 'isrc', error instanceof Error ? error.message : String(error))
  }
}

interface DeezerAlbum {
  id: number
  title: string
  record_type?: string
  release_date?: string
  link?: string
  cover_medium?: string
  upc?: string
  label?: string
  tracks?: { data?: Array<{ id: number; title: string }> }
}

const deezerGet = async <T>(path: string): Promise<T> => {
  const res = await fetch(`https://api.deezer.com/${path}`)
  const data = (await res.json()) as T & { error?: { message?: string } }
  if (!res.ok || data.error) throw new Error(data.error?.message ?? `HTTP ${res.status}`)
  return data
}

const artistAlbums = async (artist: string) => (await deezerGet<{ data?: DeezerAlbum[] }>(`artist/${artist}/albums?limit=100`)).data ?? []

/**
 * The artist's releases with the song on them. Releases titled like the song come
 * first (a single); when none is, the newest few are opened to look for it as a track
 * (an EP, an album), unless `scan` is off — a bounded number of requests either way.
 */
async function findOnDeezer(albums: DeezerAlbum[], title: string, scan = true): Promise<ReleaseCandidate[]> {
  const titled = albums.filter((album) => sameTitle(album.title, title))
  const opened = titled.length > 0 ? titled.slice(0, 5) : scan ? [...albums].sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? '')).slice(0, 10) : []
  const candidates: ReleaseCandidate[] = []
  for (const summary of opened) {
    const album = await deezerGet<DeezerAlbum>(`album/${summary.id}`)
    for (const track of (album.tracks?.data ?? []).filter((candidate) => sameTitle(candidate.title, title))) {
      const full = await deezerGet<{ isrc?: string }>(`track/${track.id}`)
      candidates.push({
        title: track.title,
        album: album.title,
        recordType: album.record_type ?? null,
        releaseDate: album.release_date ?? null,
        isrc: full.isrc ?? null,
        upc: album.upc ?? null,
        coverUrl: album.cover_medium ?? null,
        url: album.link ?? null,
        copyright: album.label ?? null,
      })
    }
  }
  return candidates
}

/** The stores' answers as the song's new check, with the days each store first had it. */
function newCheck(last: string | null, stores: Array<ReleaseStore | null>): ReleaseCheck {
  const checkedAt = new Date().toISOString()
  const asked = stores.filter((store): store is ReleaseStore => store !== null)
  return { checkedAt, stores: withFirstSeen(last ? (JSON.parse(last) as ReleaseCheck) : null, asked, checkedAt) }
}

export const release = new Hono<AdminEnv>()

/** The song among our artist's releases on Deezer (Settings → Stores): candidates with their codes, nothing saved. */
release.post('/:id/release-find', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const row = await db.prepare(`SELECT title FROM items WHERE id = ? AND kind = 'song'`).bind(id).first<{ title: string }>()
  if (!row) return c.json<ErrorResponse>({ error: 'No such song.' }, 404)
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const artist = settingsFromRows(results).deezerArtist
  if (!artist) return c.json<ErrorResponse>({ error: 'Set the project’s Deezer artist first: Settings → Stores.' }, 409)
  try {
    return c.json<ReleaseCandidatesResponse>({ candidates: await findOnDeezer(await artistAlbums(artist), row.title) })
  } catch (error) {
    return c.json<ErrorResponse>({ error: `Could not ask Deezer: ${error instanceof Error ? error.message : String(error)}` }, 502)
  }
})

/** Asks the stores about the song's ISRC / UPC (as saved), keeps and returns the answer with the song. */
release.post('/:id/release-check', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const row = await db
    .prepare(`SELECT isrc, upc, release_check FROM items WHERE id = ? AND kind = 'song'`)
    .bind(id)
    .first<{ isrc: string | null; upc: string | null; release_check: string | null }>()
  if (!row) return c.json<ErrorResponse>({ error: 'No such song.' }, 404)
  if (!row.isrc && !row.upc) return c.json<ErrorResponse>({ error: 'Save the song’s ISRC or UPC first.' }, 409)
  const { apple } = ((await c.req.json().catch(() => null)) ?? {}) as { apple?: ReleaseStore }
  const stores = [row.isrc ? await deezer(row.isrc) : null, row.upc ? (apple ?? missingStore('apple', 'upc', 'The browser sent no answer.')) : null]
  const check = newCheck(row.release_check, stores)
  await db.prepare(`UPDATE items SET release_check = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(check), id).run()
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})

/** How long a release found in every store it was asked of waits before it is asked again. */
const FOUND_DAYS = 30
/** Past the grace period (Attention), a store still missing is asked about this often: daily asking found nothing. */
const OVERDUE_DAYS = 7

type ReleaseRow = { id: string; isrc: string | null; upc: string | null; release_check: string | null }

/** Asks the stores about one song's codes and keeps the answer; Apple's refusal keeps its last answer. */
async function checkRelease(env: Env, row: ReleaseRow) {
  const last = row.release_check ? (JSON.parse(row.release_check) as ReleaseCheck) : null
  const apple = row.upc ? await askApple(row.upc) : null
  const stores = [row.isrc ? await deezer(row.isrc) : null, apple && !apple.found && apple.error ? (last?.stores.find((entry) => entry.store === 'apple') ?? apple) : apple]
  const check = newCheck(row.release_check, stores)
  await env.DB.prepare(`UPDATE items SET release_check = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(check), row.id).run()
}

/**
 * Once a day (cron): the songs with codes, asked of the stores while a store has not got the release yet (DistroKid
 * delivers over days), then once a month; weekly once the store is late (past Attention's grace period). Apple from
 * the Worker may be refused: its last answer is kept then.
 */
export async function checkReleases(env: Env): Promise<void> {
  const { results } = await env.DB
    .prepare(`SELECT id, isrc, upc, release_check, release_submitted_on FROM items WHERE kind = 'song' AND (COALESCE(isrc, '') <> '' OR COALESCE(upc, '') <> '')`)
    .all<ReleaseRow & { release_submitted_on: string | null }>()
  const settings = await attentionSettings(env.DB)
  const now = Date.now()
  let checked = 0
  for (const row of results) {
    const last = row.release_check ? (JSON.parse(row.release_check) as ReleaseCheck) : null
    const lastOf = (store: ReleaseStore['store']) => last?.stores.find((entry) => entry.store === store)
    const allFound = (!row.isrc || lastOf('deezer')?.found) && (!row.upc || lastOf('apple')?.found)
    const age = last ? now - Date.parse(last.checkedAt) : Infinity
    if (allFound && age < FOUND_DAYS * 86_400_000) continue
    if (!allFound && age < OVERDUE_DAYS * 86_400_000 && isOverdue({ submittedOn: row.release_submitted_on, releaseCheck: last }, settings, new Date(now))) continue
    await checkRelease(env, row)
    checked++
  }
  console.log(JSON.stringify({ message: 'Releases checked', checked, songs: results.length }))
}

/** Codes taken per run: each costs about seven subrequests (Deezer, Apple, D1) of the invocation's 50. */
const CODES_PER_RUN = 5

export interface CodesFound {
  /** Songs whose codes were taken (and their stores asked). */
  found: string[]
  /** Songs with several pairs of codes among their releases: Find codes in the app, Eugene picks. */
  ambiguous: string[]
  /** Songs not on Deezer yet (no release titled like them), or Deezer did not answer. */
  notYet: string[]
}

/**
 * Find codes without a person (a queue job: the daily pass, a song an agent created): the songs that are out — a day
 * submitted to DistroKid or a HyperFollow page — with no ISRC and no UPC, looked for among the artist's releases
 * titled like them (no scan of the newest: a single is the rule). Taken only when one pair of codes answers; then the
 * stores are asked, as Check the stores does. `ids`: only these songs, out or not (asked for by name: an agent's
 * find_codes, a song just created).
 */
/** A song whose profile expects a release (a video folder's never comes: no codes, no Art Track to look for). */
const isReleased = (song: { profile: string | null }) => folderProfile(song.profile)?.release !== 'never'

export async function findMissingCodes(env: Env, ids?: string[]): Promise<CodesFound> {
  const result: CodesFound = { found: [], ambiguous: [], notYet: [] }
  const { results: settingRows } = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const artist = settingsFromRows(settingRows).deezerArtist
  if (!artist) return result
  const out = ids ? '' : `AND (i.release_submitted_on IS NOT NULL OR EXISTS (SELECT 1 FROM posts p WHERE p.item_id = i.id AND p.platform = 'hyperfollow'))`
  const { results } = await env.DB
    .prepare(`SELECT i.id, i.title, i.profile FROM items i WHERE i.kind = 'song' AND COALESCE(i.isrc, '') = '' AND COALESCE(i.upc, '') = '' ${out} ORDER BY i.created_at DESC`)
    .all<{ id: string; title: string; profile: string | null }>()
  const songs = (ids ? results.filter((song) => ids.includes(song.id)) : results).filter(isReleased)
  if (songs.length === 0) return result
  const albums = await artistAlbums(artist)
  for (const song of songs) {
    if (result.found.length + result.ambiguous.length >= CODES_PER_RUN) break
    const candidates = await findOnDeezer(albums, song.title, false).catch((error: unknown) => {
      console.log(JSON.stringify({ message: 'Codes not looked for', song: song.title, error: String(error) }))
      return []
    })
    const pairs = new Map(candidates.flatMap((candidate) => {
      const isrc = candidate.isrc && normalizeIsrc(candidate.isrc)
      const upc = candidate.upc && normalizeUpc(candidate.upc)
      return isrc && upc ? [[`${isrc}|${upc}`, { isrc, upc }] as const] : []
    }))
    if (pairs.size === 0) {
      result.notYet.push(song.title)
      continue
    }
    if (pairs.size > 1) {
      result.ambiguous.push(song.title)
      continue
    }
    const [{ isrc, upc }] = pairs.values()
    await env.DB.prepare(`UPDATE items SET isrc = ?, upc = ?, release_check = NULL, updated_at = ${NOW} WHERE id = ?`).bind(isrc, upc, song.id).run()
    await checkRelease(env, { id: song.id, isrc, upc, release_check: null })
    result.found.push(song.title)
  }
  console.log(JSON.stringify({ message: 'Codes looked for', ...result }))
  return result
}

/** Songs looked for on YouTube per run: a search costs 100 of the day's 10,000 quota units. */
const TRACKS_PER_RUN = 3

export interface TracksFound {
  /** Songs whose YouTube song (Art Track) was found and kept. */
  found: string[]
  /** Several videos of the Topic channel carry the title: nothing kept, pasted by hand. */
  ambiguous: string[]
  /** None there yet. */
  notYet: string[]
}

/** YouTube's search answer: titles come HTML-escaped. */
const unescape = (text: string) =>
  text.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/** The YouTube Data API's search, as the connected channel, else with the API key. */
async function youtubeSearch(env: Env, params: Record<string, string>) {
  let auth: { headers?: HeadersInit; key?: string }
  try {
    auth = { headers: { authorization: `Bearer ${(await youtubeAccessToken(env)).accessToken}` } }
  } catch (error) {
    const key = (env as { YOUTUBE_API_KEY?: string }).YOUTUBE_API_KEY
    if (!(error instanceof NotConnectedError) || !key) throw error
    auth = { key }
  }
  const query = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '10', ...params, ...(auth.key ? { key: auth.key } : {}) })
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${query}`, { headers: auth.headers })
  const data = (await res.json()) as { items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string } }>; error?: { message?: string } }
  if (!res.ok) throw new Error(`YouTube: ${data.error?.message ?? `HTTP ${res.status}`}`)
  return data.items ?? []
}

/**
 * The song on YouTube by itself (a queue job: after the daily pass and a song an agent created; find_codes): the songs
 * that are out — a submission day or a HyperFollow page — without one, looked for by title among the Topic channel's
 * videos (Settings → Stores), where YouTube puts the releases DistroKid delivers. Kept only when exactly one video is
 * titled like the song (an Art Track carries the release's title). `ids`: only these songs, out or not.
 */
export async function findMissingTracks(env: Env, ids?: string[]): Promise<TracksFound> {
  const result: TracksFound = { found: [], ambiguous: [], notYet: [] }
  const { results: settingRows } = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  const channelId = settingsFromRows(settingRows).youtubeTopicChannel
  if (!channelId) return result
  const out = ids ? '' : `AND (i.release_submitted_on IS NOT NULL OR EXISTS (SELECT 1 FROM posts p WHERE p.item_id = i.id AND p.platform = 'hyperfollow'))`
  const { results } = await env.DB
    .prepare(`SELECT i.id, i.title, i.profile FROM items i WHERE i.kind = 'song' AND COALESCE(i.youtube_track, '') = '' AND i.title <> '' ${out} ORDER BY i.created_at DESC`)
    .all<{ id: string; title: string; profile: string | null }>()
  const songs = (ids ? results.filter((song) => ids.includes(song.id)) : results).filter(isReleased).slice(0, TRACKS_PER_RUN)
  for (const song of songs) {
    let videos: Awaited<ReturnType<typeof youtubeSearch>>
    try {
      videos = await youtubeSearch(env, { channelId, q: song.title })
    } catch (error) {
      console.log(JSON.stringify({ message: 'Song on YouTube not looked for', song: song.title, error: String(error) }))
      break
    }
    const titled = [...new Set(videos.filter((video) => video.id?.videoId && songSlug(unescape(video.snippet?.title ?? '')) === songSlug(song.title)).map((video) => video.id!.videoId!))]
    if (titled.length === 0) result.notYet.push(song.title)
    else if (titled.length > 1) result.ambiguous.push(song.title)
    else {
      await env.DB.prepare(`UPDATE items SET youtube_track = ?, updated_at = ${NOW} WHERE id = ?`).bind(titled[0], song.id).run()
      result.found.push(song.title)
    }
  }
  console.log(JSON.stringify({ message: 'Songs looked for on YouTube', ...result }))
  return result
}

/** Find on YouTube (the Release block): this song's Art Track by its title; the song as it is now. */
release.post('/:id/youtube-track-find', async (c) => {
  const id = c.req.param('id')
  const { results } = await c.env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  if (!settingsFromRows(results).youtubeTopicChannel) return c.json<ErrorResponse>({ error: 'Set the YouTube Topic channel first: Settings → Stores.' }, 409)
  const result = await findMissingTracks(c.env, [id])
  const item = await loadItem(c.env.DB, id)
  if (!item) return c.json<ErrorResponse>({ error: 'No such song.' }, 404)
  return c.json<AdminItemResponse & { result: TracksFound }>({ item, result })
})
