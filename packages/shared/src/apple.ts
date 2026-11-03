import { missingStore, type ReleaseStore } from './admin.ts'

// Apple's lookup by UPC. Asked from the browser by Check the stores: it takes any origin,
// and it answers 403 past a limit it does not publish (around 20 calls a minute). The
// Worker got that 403 where a call from the browser got 200, likely Cloudflare's shared
// addresses; the daily pass still tries it from the Worker and keeps the last answer when refused.
export async function askApple(upc: string): Promise<ReleaseStore> {
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(upc)}&entity=song`)
    if (!res.ok) return missingStore('apple', 'upc', `HTTP ${res.status}`)
    const data = (await res.json()) as {
      results?: Array<{
        wrapperType?: string
        collectionName?: string
        artistName?: string
        artworkUrl100?: string
        collectionViewUrl?: string
        copyright?: string
        primaryGenreName?: string
        releaseDate?: string
        trackTimeMillis?: number
        collectionExplicitness?: string
      }>
    }
    const release = data.results?.find((result) => result.wrapperType === 'collection') ?? data.results?.[0]
    if (!release) return missingStore('apple', 'upc')
    // The release's songs come after it; a single's one song has the length.
    const track = data.results?.find((result) => result.wrapperType === 'track')
    return {
      store: 'apple',
      by: 'upc',
      found: true,
      title: release.collectionName ?? null,
      artist: release.artistName ?? null,
      coverUrl: release.artworkUrl100 ?? null,
      url: release.collectionViewUrl ?? null,
      copyright: release.copyright ?? null,
      releaseTitle: release.collectionName ?? null,
      releaseDate: release.releaseDate?.slice(0, 10) ?? null,
      genre: release.primaryGenreName ?? null,
      durationMs: track?.trackTimeMillis ?? null,
      explicit: release.collectionExplicitness ? release.collectionExplicitness === 'explicit' : null,
    }
  } catch (error) {
    return missingStore('apple', 'upc', error instanceof Error ? error.message : String(error))
  }
}
