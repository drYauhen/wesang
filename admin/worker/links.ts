import type { LinkPlatformSpec } from '@wesang/shared'

// Is a link platform's page there? Asked as ourselves: a page that refuses us says nothing about the page (`unknown`),
// and we never dress up as a browser to get past it.

const USER_AGENT = 'WeSangLinkCheck/1.0'
const TIMEOUT_MS = 10_000

export type PageState = { state: 'alive' } | { state: 'gone'; reason: string } | { state: 'unknown'; reason: string }

export async function pageState(spec: LinkPlatformSpec, url: string): Promise<PageState> {
  const asked = spec.check === 'oembed' ? `https://${spec.hosts[0]}/oembed?format=json&url=${encodeURIComponent(url)}` : url
  let response: Response
  try {
    response = await fetch(asked, { redirect: 'manual', headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (error) {
    return { state: 'unknown', reason: error instanceof Error ? error.message : String(error) }
  }
  await response.body?.cancel()
  const { status } = response
  if (status === 200) return { state: 'alive' }
  if (status === 404 || status === 410) return { state: 'gone', reason: `${spec.label} answers ${status}.` }
  if (spec.check === 'page' && status >= 300 && status < 400) {
    // A missing page sends to the home page; anywhere else proves nothing.
    const to = URL.canParse(response.headers.get('location') ?? '', asked) ? new URL(response.headers.get('location') ?? '', asked).pathname : null
    if (to === '/') return { state: 'gone', reason: `${spec.label} sends it to its home page.` }
    if (to?.startsWith(spec.pathPrefix)) return { state: 'alive' }
  }
  return { state: 'unknown', reason: `${spec.label} answered ${status}.` }
}
