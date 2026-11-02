import { Hono } from 'hono'
import { missingStore, sameTitle, settingsFromRows, type AdminItemResponse, type ErrorResponse, type ReleaseCandidate, type ReleaseCandidatesResponse, type ReleaseCheck, type ReleaseStore } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { loadItem } from './items.ts'

// A song's audio release (DistroKid): is it live in the stores? Asked of two public
// APIs without keys — Deezer by ISRC (the recording), here; Apple by UPC (the release;
// its lookup takes no ISRC), in the browser (appleRelease.ts), which sends its answer
// along —, the answer (with each store's small cover) kept on the song, so its page
// shows it at once. Spotify needs keys for a code lookup.
// Find codes goes the other way: the song's title among our artist's releases on
// Deezer (its search does not find a new artist with a common name; the artist's
// album list does), each with its UPC and the track's ISRC.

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

/**
 * The artist's releases with the song on them. Releases titled like the song come
 * first (a single); when none is, the newest few are opened to look for it as a track
 * (an EP, an album) — a bounded number of requests either way.
 */
async function findOnDeezer(artist: string, title: string): Promise<ReleaseCandidate[]> {
  const { data: albums = [] } = await deezerGet<{ data?: DeezerAlbum[] }>(`artist/${artist}/albums?limit=100`)
  const titled = albums.filter((album) => sameTitle(album.title, title))
  const opened = titled.length > 0 ? titled.slice(0, 5) : [...albums].sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? '')).slice(0, 10)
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
  const { apple } = ((await c.req.json().catch(() => null)) ?? {}) as { apple?: ReleaseStore }
  const stores = [row.isrc ? await deezer(row.isrc) : null, row.upc ? (apple ?? missingStore('apple', 'upc', 'The browser sent no answer.')) : null]
  const check: ReleaseCheck = { checkedAt: new Date().toISOString(), stores: stores.filter((store): store is ReleaseStore => store !== null) }
  await db.prepare(`UPDATE items SET release_check = ?, updated_at = ${NOW} WHERE id = ?`).bind(JSON.stringify(check), id).run()
  return c.json<AdminItemResponse>({ item: (await loadItem(db, id))! })
})
