import { useState } from 'react'
import { Button, Select, Switch, TextField } from '@wesang/ui'
import type { FieldSpec } from '@wesang/shared'

// Pieces of a platform tab: the platform's own fields and the description preview.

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
      value={typeof value === 'string' ? value : ''}
      onChange={onChange}
    />
  )
}

/** What one platform will get: its rendered description, with the length against its limit. */
export function DescriptionPreview({ text, limit, copy }: { text: string; limit: number; copy?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <details className="distribute-preview">
      <summary>
        Description preview · {text.length}
        {limit > 0 && ` / ${limit}`} characters
      </summary>
      {limit > 0 && text.length > limit && <p className="editor-error">Too long for this platform.</p>}
      <pre className="description-preview">{text || '(empty)'}</pre>
      {copy && (
        <Button
          variant="secondary"
          onPress={() =>
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }
        >
          {copied ? 'Copied' : 'Copy caption'}
        </Button>
      )}
    </details>
  )
}
