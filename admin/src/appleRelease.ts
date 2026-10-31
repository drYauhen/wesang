import { missingStore, type ReleaseStore } from '@wesang/shared'

// Apple is asked from the browser, not the Worker: its lookup takes any origin, and
// it answers 403 past a limit it does not publish (around 20 calls a minute). The
// Worker got that 403 where a call from here got 200, likely Cloudflare's shared addresses.
export async function askApple(upc: string): Promise<ReleaseStore> {
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(upc)}&entity=song`)
    if (!res.ok) return missingStore('apple', 'upc', `HTTP ${res.status}`)
    const data = (await res.json()) as {
      results?: Array<{ wrapperType?: string; collectionName?: string; artistName?: string; artworkUrl100?: string; collectionViewUrl?: string; copyright?: string }>
    }
    const release = data.results?.find((result) => result.wrapperType === 'collection') ?? data.results?.[0]
    if (!release) return missingStore('apple', 'upc')
    return {
      store: 'apple',
      by: 'upc',
      found: true,
      title: release.collectionName ?? null,
      artist: release.artistName ?? null,
      coverUrl: release.artworkUrl100 ?? null,
      url: release.collectionViewUrl ?? null,
      copyright: release.copyright ?? null,
    }
  } catch (error) {
    return missingStore('apple', 'upc', error instanceof Error ? error.message : String(error))
  }
}
