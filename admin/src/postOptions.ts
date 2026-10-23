import type { OptionValues, PlatformSpec } from '@wesang/shared'

export const optionDefaults = (spec: PlatformSpec): OptionValues =>
  Object.fromEntries(spec.fields.map((field) => [field.id, field.default ?? null]))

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
          ? (field.options?.find((option) => option.id === value)?.label ?? String(value))
          : field.type === 'datetime'
            ? new Date(String(value)).toLocaleString()
            : String(value)
    return [`${field.label}: ${shown}`]
  })
}
