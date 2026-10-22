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
