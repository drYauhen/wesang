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
