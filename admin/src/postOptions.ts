import type { OptionValues, PlatformSpec, Post, SiteSettings } from '@wesang/shared'

/** How a post is named among the song's posts on its platform: its label, else its number there. */
export const postName = (post: Post, index: number) => post.label || `#${index + 1}`

/** What a new tab starts with: the platform's defaults, then the ones chosen in Settings → Platforms → ⚙. */
export const optionDefaults = (spec: PlatformSpec, settings?: SiteSettings | null): OptionValues => ({
  ...Object.fromEntries(spec.fields.map((field) => [field.id, field.default ?? null])),
  ...settings?.postDefaults[spec.id],
})

/** "Visibility: Private" — a published post's options, read-only. */
export function optionSummary(spec: PlatformSpec, options: OptionValues): string[] {
  return spec.fields.flatMap((field) => {
    const value = options[field.id]
    if (value === null || value === undefined || value === '') return []
    const shown =
      field.type === 'boolean'
        ? value
          ? 'yes'
          : 'no'
        : field.type === 'select'
          ? field.optionsFrom
            ? 'yes'
            : (field.options?.find((option) => option.id === value)?.label ?? String(value))
          : field.type === 'datetime'
            ? new Date(String(value)).toLocaleString()
            : String(value)
    return [`${field.label}: ${shown}`]
  })
}
