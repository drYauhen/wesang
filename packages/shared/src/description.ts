// The description template: an editing tool only. assemblePost (Fill from the
// song, + Platform, Refresh drafts) builds a platform's text from the song's text,
// its links (minus the platform's own) and its tags; from then on the text is just
// the text — it is stored, sent and compared as it is, never rendered again.

/** Link platforms that are the same place as a distribution target. */
const SAME_PLACE: Record<string, string[]> = {
  youtube: ['youtube', 'youtube-shorts'],
}

/** Platform ids a link must not have to appear in `target`'s description. */
export const samePlace = (target: string): string[] => SAME_PLACE[target] ?? [target]

export const DESCRIPTION_LINK_LINE_DEFAULT = '{label}: {url}'

export interface DescriptionInput {
  /** Placeholders: {title}, {body}, {song}, {links}, {hashtags}, {more}. */
  template: string
  /** One line per link. Placeholders: {label}, {url}. */
  linkLine: string
  title: string
  body: string
  /** The item's links, already in display order. */
  links: Array<{ platform: string; url: string }>
  /** Platform id → display name ('youtube' → 'YouTube'); unknown ids show as they are. */
  labels: Record<string, string>
  /** For {hashtags}. */
  tags?: string[]
  /** For {more}: the closing line for what the clip is (Settings → Calls to action). */
  more?: string
  /** For {song}: the song on YouTube (its Art Track), as a link line labelled "Full song"; none = the line goes. */
  songUrl?: string | null
  /** Platform the description is for (its own links are left out); null = all links. */
  target: string | null
}

/**
 * Tags as hashtags, each word capitalised: "progressive rock" → #ProgressiveRock,
 * "70s fashion" → #70sFashion, "BMW cars" → #BMWCars. Hashtags match case-insensitively,
 * so it is the same tag as #progressiverock, only readable (and screen readers say the words).
 */
export const hashtags = (tags: string[]) =>
  tags
    .map(
      (tag) =>
        `#${tag
          .split(/[^\p{L}\p{N}]+/u)
          .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
          .join('')}`,
    )
    .filter((tag) => tag.length > 1)
    .join(' ')

/**
 * The title as the first line of a text: it ends like a sentence, so a feed that folds the lines
 * ("Starlight Some stars are…") still reads right. "Starlight" → "Starlight."; a title already ending
 * in . ! ? … (also before a closing quote or bracket) stays as it is.
 */
export const titleLine = (title: string) => {
  const text = title.trim()
  return !text || /[.!?…]["'”’»)\]]*$/u.test(text) ? text : `${text}.`
}

export function renderDescription({ template, linkLine, title, body, links, labels, tags = [], more = '', songUrl = null, target }: DescriptionInput): string {
  const own = target ? samePlace(target) : []
  const lines = links
    .filter((link) => !own.includes(link.platform))
    .map((link) => linkLine.replaceAll('{label}', labels[link.platform] ?? link.platform).replaceAll('{url}', link.url))
  return template
    .replaceAll('{title}', titleLine(title))
    .replaceAll('{body}', body.trim())
    .replaceAll('{song}', songUrl ? linkLine.replaceAll('{label}', 'Full song').replaceAll('{url}', songUrl) : '')
    .replaceAll('{links}', lines.join('\n'))
    .replaceAll('{hashtags}', hashtags(tags))
    .replaceAll('{more}', more.trim())
    // Empty parts leave blank lines behind.
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
