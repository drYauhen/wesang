// From the song to a platform's post. The song (its We Sang tab) is the master
// record: platforms are filled from it, never from the package directly (the
// package only fills the song). The one mechanism behind Fill from the song,
// + Platform and Refresh drafts.

import { renderDescription } from '../description.ts'
import { distributionPlatform, VIDEO_LANGUAGES, type OptionValues, type PostInput } from '../distribute.ts'
import { requirementsFor } from '../requirements.ts'
import { DEFAULT_CLIP_KIND, type ClipKind } from '../clip.ts'
import { postHook, renderTitle, TITLE_TEMPLATE_DEFAULT, type SongHook } from '../hooks.ts'
import { templateKey, type SiteSettings } from '../settings.ts'
import { youtubeTrackUrl } from '../admin.ts'

/** What a post is made of: the song as saved. */
export interface PostSource {
  title: string
  description: string | null
  tags: string[]
  /** The song's links, in display order (the platform's own are left out by the template). */
  links: Array<{ platform: string; url: string }>
  language?: string | null
  audioLanguage?: string | null
  /** The song's hooks (the first is the default). */
  hooks?: SongHook[]
  /** The song on YouTube (its Art Track's id), for {song}. */
  youtubeTrack?: string | null
}

export interface AssembleInput {
  song: PostSource
  platform: string
  settings: SiteSettings
  /** Platform id → display name. */
  labels: Record<string, string>
  /** The tab's current options (kept); null = a new tab (the platform's defaults). */
  currentOptions: OptionValues | null
  /** The post's video is a YouTube Short (`isYoutubeShort`): YouTube's Shorts template. */
  short?: boolean
  /** What the clip is: the closing line ({more}); none = the whole song. */
  clipKind?: ClipKind | null
  /** The post's hook: a kind, `none`, or null = the song's first. */
  hook?: string | null
}

const known = (value: string | null | undefined) => (value && VIDEO_LANGUAGES.some((entry) => entry.id === value) ? value : null)

/** The post the song makes on one platform: title where it has one, the template's text, tags where they are a field, options. */
export function assemblePost({ song, platform, settings, labels, currentOptions, short, clipKind, hook }: AssembleInput): PostInput {
  const spec = distributionPlatform(platform)
  if (!spec) throw new Error(`Unknown platform ${platform}.`)
  const template = settings.templates[templateKey(platform, short)]
  // The title with the post's hook: YouTube's title field, or {title} at the top of a caption.
  const title = renderTitle(template?.title ?? TITLE_TEMPLATE_DEFAULT, song.title, postHook(song.hooks ?? [], hook))
  // Hashtags in the text: no more than the platform takes (the first ones — tags are ordered by importance).
  const hashtagLimit = requirementsFor(platform)?.text.hashtags?.value
  const description = renderDescription({
    template: template?.template ?? '{body}',
    linkLine: template?.linkLine ?? '{label}: {url}',
    title,
    body: song.description ?? '',
    links: song.links,
    labels,
    tags: hashtagLimit === undefined ? song.tags : song.tags.slice(0, hashtagLimit),
    more: settings.closingLines[clipKind ?? DEFAULT_CLIP_KIND],
    songUrl: song.youtubeTrack ? youtubeTrackUrl(song.youtubeTrack) : null,
    target: platform,
  })

  const options: OptionValues = {
    ...(currentOptions ?? {
      ...Object.fromEntries(spec.fields.map((field) => [field.id, field.default ?? null])),
      ...settings.postDefaults[platform],
    }),
  }
  // The song's languages go where the platform has such fields.
  const has = (id: string) => spec.fields.some((field) => field.id === id)
  const text = known(song.language)
  const sung = known(song.audioLanguage) ?? text
  if (has('language') && text) options.language = text
  if (has('audioLanguage') && sung) options.audioLanguage = sung

  return { title: spec.text.title ? title : '', description, tags: spec.text.tags === 'field' ? song.tags : [], options }
}
