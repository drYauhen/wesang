import { Hono } from 'hono'
import { settingsFromRows, type AdminItemResponse, type ErrorResponse, type ReleaseCandidate, type ReleaseCandidatesResponse, type ReleaseCheck, type ReleaseStore } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { loadItem } from './items.ts'

// A song's audio release (DistroKid): is it live in the stores? Asked of two public
// APIs without keys — Deezer by ISRC (the recording), Apple by UPC (the release;
// its lookup takes no ISRC) —, the answer (with each store's small cover) kept on
// the song, so its page shows it at once. Spotify needs keys for a code lookup.
// Find codes goes the other way: the song's title among our artist's releases on
// Deezer (its search does not find a new artist with a common name; the artist's
// album list does), each with its UPC and the track's ISRC.

type AdminEnv = { Bindings: Env; Variables: AccessVariables }

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`

const missing = (store: ReleaseStore['store'], by: ReleaseStore['by'], error?: string): ReleaseStore => ({
  store,
  by,
  found: false,
  title: null,
  artist: null,
  coverUrl: null,
  url: null,
  ...(error ? { error } : {}),
})

async function deezer(isrc: string): Promise<ReleaseStore> {
  try {
    const res = await fetch(`https://api.deezer.com/track/isrc:${encodeURIComponent(isrc)}`)
    const data = (await res.json()) as {
      error?: { code?: number; message?: string }
      title?: string
      link?: string
      artist?: { name?: string }
      album?: { cover_medium?: string; cover_small?: string }
    }
    // 800: no data — not (or not yet) on Deezer.
    if (data.error) return data.error.code === 800 ? missing('deezer', 'isrc') : missing('deezer', 'isrc', data.error.message ?? 'error')
    return {
      store: 'deezer',
      by: 'isrc',
      found: true,
      title: data.title ?? null,
      artist: data.artist?.name ?? null,
      coverUrl: data.album?.cover_medium ?? data.album?.cover_small ?? null,
      url: data.link ?? null,
    }
  } catch (error) {
    return missing('deezer', 'isrc', error instanceof Error ? error.message : String(error))
  }
}

async function apple(upc: string): Promise<ReleaseStore> {
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(upc)}&entity=song`)
    if (!res.ok) return missing('apple', 'upc', `HTTP ${res.status}`)
    const data = (await res.json()) as {
      results?: Array<{ wrapperType?: string; collectionName?: string; artistName?: string; artworkUrl100?: string; collectionViewUrl?: string }>
    }
    const release = data.results?.find((result) => result.wrapperType === 'collection') ?? data.results?.[0]
    if (!release) return missing('apple', 'upc')
    return {
      store: 'apple',
      by: 'upc',
      found: true,
      title: release.collectionName ?? null,
      artist: release.artistName ?? null,
      coverUrl: release.artworkUrl100 ?? null,
      url: release.collectionViewUrl ?? null,
    }
  } catch (error) {
    return missing('apple', 'upc', error instanceof Error ? error.message : String(error))
  }
}

/** 'Starlight (Radio Edit)!' → 'starlight radio edit': for comparing titles. */
const simple = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** A track of the song: the same title, or the title with a version after it ('Starlight (Acoustic)'). */
const sameSong = (track: string, song: string) => {
  const a = simple(track)
  const b = simple(song)
  return a === b || a.startsWith(`${b} `)
}

interface DeezerAlbum {
  id: number
  title: string
  record_type?: string
  release_date?: string
  link?: string
  cover_medium?: string
  upc?: string
  tracks?: { data?: Array<{ id: number; title: string }> }
}

const deezerGet = async <T>(path: string): Promise<T> => {
  const res = await fetch(`https://api.deezer.com/${path}`)
  const data = (await res.json()) as T & { error?: { message?: string } }
  if (!res.ok || data.error) throw new Error(data.error?.message ?? `HTTP ${res.status}`)
  return data
}

/**
 * The artist's releases with the song on them. Releases titled like the song come
 * first (a single); when none is, the newest few are opened to look for it as a track
 * (an EP, an album) — a bounded number of requests either way.
 */
async function findOnDeezer(artist: string, title: string): Promise<ReleaseCandidate[]> {
  const { data: albums = [] } = await deezerGet<{ data?: DeezerAlbum[] }>(`artist/${artist}/albums?limit=100`)
  const titled = albums.filter((album) => sameSong(album.title, title))
  const opened = titled.length > 0 ? titled.slice(0, 5) : [...albums].sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? '')).slice(0, 10)
  const candidates: ReleaseCandidate[] = []
  for (const summary of opened) {
    const album = await deezerGet<DeezerAlbum>(`album/${summary.id}`)
    for (const track of (album.tracks?.data ?? []).filter((candidate) => sameSong(candidate.title, title))) {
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
      })
    }
  }
  return candidates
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
    return c.json<ReleaseCandidatesResponse>({ candidates: await findOnDeezer(artist, row.title) })
  } catch (error) {
    return c.json<ErrorResponse>({ error: `Could not ask Deezer: ${error instanceof Error ? error.message : String(error)}` }, 502)
  }
})

/** Asks the stores about the song's ISRC / UPC (as saved), keeps and returns the answer with the song. */
release.post('/:id/release-check', async (c) => {
  const id = c.req.param('id')
  const db = c.env.DB
  const row = await db.prepare(`SELECT isrc, upc FROM items WHERE id = ? AND kind = 'song'`).bind(id).first<{ isrc: string | null; upc: string | null }>()
  if (!row) return c.json<ErrorResponse>({ error: 'No such song.' }, 404)
  if (!row.isrc && !row.upc) return c.json<ErrorResponse>({ error: 'Save the song’s ISRC or UPC first.' }, 409)
  const stores = await Promise.all([row.isrc ? deezer(row.isrc) : null, row.upc ? apple(row.upc) : null])
  const check: ReleaseCheck = { checkedAt: new Date().toISOString(), stores: stores.filter((store): store is ReleaseStore => store !== null) }
  await db.prepare(`UPDATE items SET release_check = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(check), id).run()
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})
