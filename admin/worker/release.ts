import { Hono } from 'hono'
import type { AdminItemResponse, ErrorResponse, ReleaseCheck, ReleaseStore } from '@wesang/shared'
import type { AccessVariables } from './access.ts'
import { loadItem } from './items.ts'

// A song's audio release (DistroKid): is it live in the stores? Asked of two public
// APIs without keys — Deezer by ISRC (the recording), Apple by UPC (the release;
// its lookup takes no ISRC) —, the answer (with each store's small cover) kept on
// the song, so its page shows it at once. Spotify needs keys for a code lookup.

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

export const release = new Hono<AdminEnv>()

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
