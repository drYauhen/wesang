// YouTube link parsing, shared by the admin UI and Workers.

/** Video id from a watch / youtu.be / shorts / embed / live link, or null (e.g. a channel link). */
export function youtubeVideoId(link: string | URL): string | null {
  let url: URL
  try {
    url = typeof link === 'string' ? new URL(link) : link
  } catch {
    return null
  }
  if (!/(^|\.)youtube\.com$|^youtu\.be$/.test(url.hostname)) return null
  const id =
    url.hostname === 'youtu.be'
      ? url.pathname.slice(1).split('/')[0]
      : (url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1] ?? url.searchParams.get('v'))
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

/**
 * A YouTube video link as the app keeps it: `https://www.youtube.com/watch?v=<id>`, or `/shorts/<id>` for a Short's
 * link — no playlist, mix (`&list=RD…`), time or tracking. Any other link comes back as it is (trimmed).
 */
export function cleanVideoLink(link: string): string {
  const text = link.trim()
  const id = youtubeVideoId(text)
  if (!id) return text
  return /^\/shorts\//.test(new URL(text).pathname) ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`
}
