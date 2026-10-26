import { useEffect, useState } from 'react'
import { Button, Select, Switch, TextField, type SelectOption } from '@wesang/ui'
import type { FieldSpec } from '@wesang/shared'
import { api } from './api'

// Pieces of a platform tab: the platform's own fields and a copy button.

/** datetime-local value ↔ ISO (the input has no time zone; it is the browser's local time). */
const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toLocaleString('sv').slice(0, 16).replace(' ', 'T') : '')

/** Options from the connected account, loaded once per page (a failed load is asked again next time). */
const loaded: Partial<Record<NonNullable<FieldSpec['optionsFrom']>, Promise<SelectOption[]>>> = {}
const SOURCES: Record<NonNullable<FieldSpec['optionsFrom']>, () => Promise<SelectOption[]>> = { youtubePlaylists: api.youtubePlaylists }

function useAccountOptions(source: FieldSpec['optionsFrom']) {
  const [state, setState] = useState<{ options: SelectOption[]; error: string | null } | null>(null)
  useEffect(() => {
    if (!source) return
    let alive = true
    const request = (loaded[source] ??= SOURCES[source]())
    request
      .then((options) => alive && setState({ options, error: null }))
      .catch((error: Error) => {
        delete loaded[source]
        if (alive) setState({ options: [], error: error.message })
      })
    return () => {
      alive = false
    }
  }, [source])
  return state
}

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
  const account = useAccountOptions(field.optionsFrom)
  if (field.optionsFrom) {
    const current = typeof value === 'string' ? value : ''
    const options = [{ id: '', label: 'None' }, ...(account?.options ?? [])]
    // A chosen id the list does not have (yet): keep it visible.
    if (current && !options.some((option) => option.id === current)) options.push({ id: current, label: account ? 'A playlist not found on the channel' : 'Loading…' })
    return (
      <Select
        name={name}
        label={field.label}
        description={account?.error ? `Could not load: ${account.error}` : field.description}
        options={options}
        value={current}
        onChange={onChange}
      />
    )
  }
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
