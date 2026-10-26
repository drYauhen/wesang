import { useState } from 'react'
import { Button, Select, Switch, TextField } from '@wesang/ui'
import type { FieldSpec } from '@wesang/shared'

// Pieces of a platform tab: the platform's own fields and a copy button.

/** datetime-local value ↔ ISO (the input has no time zone; it is the browser's local time). */
const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toLocaleString('sv').slice(0, 16).replace(' ', 'T') : '')

export function PlatformField({
  platform,
  field,
  value,
  onChange,
}: {
  platform: string
  field: FieldSpec
  value: string | boolean | null
  onChange: (value: string | boolean | null) => void
}) {
  const name = `targets.${platform}.${field.id}`
  if (field.type === 'boolean') {
    return (
      <Switch isSelected={value === true} onChange={onChange}>
        {field.label}
      </Switch>
    )
  }
  if (field.type === 'select') {
    return (
      <Select
        name={name}
        label={field.label}
        description={field.description}
        options={field.options ?? []}
        value={typeof value === 'string' ? value : null}
        onChange={onChange}
      />
    )
  }
  if (field.type === 'datetime') {
    return (
      <TextField
        name={name}
        label={field.label}
        description={field.description}
        type="datetime-local"
        value={toLocalInput(typeof value === 'string' ? value : null)}
        onChange={(local) => onChange(local ? new Date(local).toISOString() : null)}
      />
    )
  }
  return (
    <TextField
      name={name}
      label={field.label}
      description={field.description}
      multiline={field.type === 'textarea'}
      inputMode={field.type === 'seconds' ? 'decimal' : undefined}
      value={typeof value === 'string' ? value : ''}
      onChange={onChange}
    />
  )
}

/** Copies a text to the clipboard (e.g. a TikTok caption: the inbox takes none). */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      onPress={() =>
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        })
      }
    >
      {copied ? 'Copied' : label}
    </Button>
  )
}
