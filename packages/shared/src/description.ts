// Descriptions for Distribute: one template (Settings) + the text written for the
// video + the item's links, rendered per target platform. A platform never gets
// a link to itself: Instagram gets the YouTube link, YouTube gets the Instagram one.

/** Link platforms that are the same place as a distribution target. */
const SAME_PLACE: Record<string, string[]> = {
  youtube: ['youtube', 'youtube-shorts'],
}

/** Platform ids a link must not have to appear in `target`'s description. */
export const samePlace = (target: string): string[] => SAME_PLACE[target] ?? [target]

export const DESCRIPTION_TEMPLATE_DEFAULT = '{body}\n\n{links}'
export const DESCRIPTION_LINK_LINE_DEFAULT = '{label}: {url}'

export interface DescriptionInput {
  /** Placeholders: {title}, {body}, {links}. */
  template: string
  /** One line per link. Placeholders: {label}, {url}. */
  linkLine: string
  title: string
  body: string
  /** The item's links, already in display order. */
  links: Array<{ platform: string; url: string }>
  /** Platform id → display name ('youtube' → 'YouTube'); unknown ids show as they are. */
  labels: Record<string, string>
  /** Platform the description is for (its own links are left out); null = all links. */
  target: string | null
}

export function renderDescription({ template, linkLine, title, body, links, labels, target }: DescriptionInput): string {
  const own = target ? samePlace(target) : []
  const lines = links
    .filter((link) => !own.includes(link.platform))
    .map((link) => linkLine.replaceAll('{label}', labels[link.platform] ?? link.platform).replaceAll('{url}', link.url))
  return template
    .replaceAll('{title}', title)
    .replaceAll('{body}', body.trim())
    .replaceAll('{links}', lines.join('\n'))
    // Empty parts leave blank lines behind.
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A rendered link line as a pattern: {label} matches any name, {url} one of `urls`. */
function linkLinePattern(linkLine: string, urls: string[]): string {
  const url = urls.length > 0 ? `(?:${urls.map((value) => `${escapeRegExp(value)}\\/?`).join('|')})` : '(?!)'
  return linkLine
    .split(/(\{label\}|\{url\})/)
    .map((part) => (part === '{label}' ? '[^\\n]+?' : part === '{url}' ? url : escapeRegExp(part)))
    .join('')
}

/**
 * The reverse of renderDescription: the body inside a description rendered with
 * this template (e.g. read back from YouTube). Lines that look like link lines
 * and point to one of the song's links are dropped as well (the template adds
 * them again), also when the text was edited on the platform and no longer fits.
 */
export function extractBody(
  description: string,
  { template, linkLine, title, links }: Pick<DescriptionInput, 'template' | 'linkLine' | 'title'> & { links: Array<{ url: string }> },
): string {
  const text = description.replace(/\r\n/g, '\n').trim()
  const known = links.map((link) => link.url.replace(/\/+$/, ''))
  const line = linkLinePattern(linkLine, known)
  const pattern = template
    .trim()
    .split(/(\{body\}|\{links\}|\{title\})/)
    .map((part) => {
      if (part === '{body}') return '([\\s\\S]*?)'
      if (part === '{links}') return `(?:${line}(?:\\n${line})*)?`
      if (part === '{title}') return escapeRegExp(title)
      // Rendering collapses blank lines and trims: any whitespace run may shrink.
      return part
        .split(/\s+/)
        .map(escapeRegExp)
        .join('\\s*')
    })
    .join('')
  const match = template.includes('{body}') ? new RegExp(`^\\s*${pattern}\\s*$`).exec(text) : null
  const body = match ? match[1] : text

  const isOwnLinkLine = new RegExp(`^${line}$`)
  return body
    .split('\n')
    .filter((row) => !isOwnLinkLine.test(row.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
