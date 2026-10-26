// From the song package to a platform's post: the admin's half of the split
// (docs/song-package.md). The same rules as "Compose from template", plus the
// package's per-platform overrides.

import { renderDescription } from '../description.ts'
import { distributionPlatform, VIDEO_LANGUAGES, type OptionValues, type PostInput } from '../distribute.ts'
import type { SiteSettings } from '../settings.ts'
import type { SongPackage } from './song-package.ts'

export interface AssembleInput {
  pkg: SongPackage
  platform: string
  settings: SiteSettings
  /** The song's links, in display order (its own platform's are left out by the template). */
  links: Array<{ platform: string; url: string }>
  /** Platform id → display name. */
  labels: Record<string, string>
  /** The tab's current options (kept unless the package sets them); null = a new tab. */
  currentOptions: OptionValues | null
}

const language = (value: string | undefined) => (value && VIDEO_LANGUAGES.some((entry) => entry.id === value) ? value : null)

/** The post the package makes on one platform: title where it has one, the full text, tags where they are a field, options. */
export function assemblePost({ pkg, platform, settings, links, labels, currentOptions }: AssembleInput): PostInput {
  const spec = distributionPlatform(platform)
  if (!spec) throw new Error(`Unknown platform ${platform}.`)
  const own = pkg.posts?.[platform] ?? {}
  const title = own.title ?? pkg.song.title
  const tags = own.tags ?? pkg.song.tags ?? []
  const template = settings.templates[platform]
  const description =
    own.description ??
    renderDescription({
      template: template?.template ?? '{body}',
      linkLine: template?.linkLine ?? '{label}: {url}',
      title,
      body: pkg.song.description ?? '',
      links,
      labels,
      tags,
      target: platform,
    })

  const options: OptionValues = currentOptions ?? {
    ...Object.fromEntries(spec.fields.map((field) => [field.id, field.default ?? null])),
    ...settings.postDefaults[platform],
  }
  // The song's languages go where the platform has such fields.
  const has = (id: string) => spec.fields.some((field) => field.id === id)
  const text = language(pkg.song.language)
  const sung = language(pkg.song.audioLanguage) ?? text
  if (has('language') && text) options.language = text
  if (has('audioLanguage') && sung) options.audioLanguage = sung

  return {
    title: spec.text.title ? title : '',
    description,
    tags: spec.text.tags === 'field' ? tags : [],
    options: { ...options, ...own.options },
  }
}
