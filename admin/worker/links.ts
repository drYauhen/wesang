import { normalizeLink, type LinkPlatformSpec, type PageReading } from '@wesang/shared'

// Is a link platform's page there? Asked as ourselves: a page that refuses us says nothing about the page (`unknown`),
// and we never dress up as a browser to get past it.

const USER_AGENT = 'WeSangLinkCheck/1.0'
const TIMEOUT_MS = 10_000
/** A release page is ~55–75 KB; anything far larger is not one. */
const MAX_PAGE_BYTES = 512 * 1024

export type PageState =
  | { state: 'alive'; reading?: PageReading }
  | { state: 'gone'; reason: string }
  /** refused: the platform turned us away (403, 429) — asking more pages now only gets more refusals. */
  | { state: 'unknown'; reason: string; refused?: boolean }

export async function pageState(spec: LinkPlatformSpec, url: string): Promise<PageState> {
  // A link stored in another address of the platform is asked at ours.
  if (spec.check === 'none') return { state: 'unknown', reason: `${spec.label} cannot be asked whether a post is there.` }
  const page = normalizeLink(spec, url) ?? url
  const asked = spec.check === 'oembed' ? `${spec.oembed ?? `https://${spec.hosts[0]}/oembed`}?format=json&omit_script=1&url=${encodeURIComponent(page)}` : page
  let response: Response
  try {
    response = await fetch(asked, { redirect: 'manual', headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (error) {
    return { state: 'unknown', reason: error instanceof Error ? error.message : String(error) }
  }
  const { status } = response
  if (status === 200 && spec.reads) {
    const html = await cappedText(response)
    if (html === null) return { state: 'unknown', reason: `${spec.label} sent more than a release page.` }
    const reading = readPage(spec, html)
    return reading ? { state: 'alive', reading } : { state: 'unknown', reason: `The ${spec.label} page is there, but its format changed: video and bio could not be read.` }
  }
  await response.body?.cancel()
  if (status === 200) return { state: 'alive' }
  if (status === 404 || status === 410) return { state: 'gone', reason: `${spec.label} answers ${status}.` }
  if (spec.check === 'page' && status >= 300 && status < 400) {
    // A missing page sends to the home page; anywhere else proves nothing.
    const to = response.headers.get('location') ?? ''
    if (URL.canParse(to, asked) && new URL(to, asked).pathname === '/') return { state: 'gone', reason: `${spec.label} sends it to its home page.` }
  }
  return { state: 'unknown', reason: `${spec.label} answered ${status}.`, refused: status === 403 || status === 429 }
}

/** The body as text, or null past MAX_PAGE_BYTES (read no further). */
async function cappedText(response: Response): Promise<string | null> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_PAGE_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rarr: '→' }
const decode = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, code: string) =>
    code[0] === '#' ? String.fromCodePoint(code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))) : (ENTITIES[code.toLowerCase()] ?? entity),
  )

const BIO_CHARS = 300

/**
 * A HyperFollow release page (seen 2026-11-01): the video is `<div class="… youtubeEmbed …"><iframe src=
 * "https://www.youtube.com/embed/<id>…">`, the bio `<div class="bioContainer">…</div>`, each store link calls
 * `hfKinesisClick('dsp-click', …, {store:'<name>'…});" … href="<link>"` on its `<a>`. Every page has the CSS rule
 * `.youtubeEmbed iframe`, with a video or without: no rule = the format changed, and nothing read is trusted (null).
 * A store linked twice — two buttons (DistroKid's `amazon` beside a hand-added `amazon music`), or two buttons to one
 * address — is kept in `doubled`.
 */
export function readPage(spec: LinkPlatformSpec, html: string): PageReading | null {
  if (!html.includes('.youtubeEmbed iframe')) return null
  const videoId = /class="[^"]*\byoutubeEmbed\b[^"]*"[^>]*>\s*<iframe\b[^>]*\bsrc="https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/.exec(html)?.[1] ?? null
  const bioHtml = /<div class="bioContainer">([\s\S]*?)<\/div>/.exec(html)?.[1]
  const bioText = bioHtml === undefined ? '' : decode(bioHtml.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim()
  const stores = new Set<string>()
  const doubled = new Set<string>()
  const targets = new Map<string, string>()
  for (const [, raw, href] of html.matchAll(/hfKinesisClick\('dsp-click'[^{]*\{[^}]*?store:'([^']*)'[^"]*"[^>]*?\bhref="([^"]*)"/g)) {
    const name = decode(raw).toLowerCase().replace(/[^a-z0-9]/g, '')
    if (!name) continue
    const id = spec.reads?.stores.find((store) => store.id === name || store.aliases?.includes(name))?.id ?? name
    // One address with or without https / www (Apple Music and iTunes differ by their query: kept).
    const target = decode(href).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
    if (stores.has(id)) doubled.add(id)
    const same = targets.get(target)
    if (same !== undefined) doubled.add(same)
    else targets.set(target, id)
    stores.add(id)
  }
  return {
    readAt: new Date().toISOString(),
    videoId,
    bio: bioText ? (bioText.length > BIO_CHARS ? `${bioText.slice(0, BIO_CHARS - 1)}…` : bioText) : null,
    stores: [...stores],
    storesSeen: {},
    doubled: [...doubled],
  }
}
