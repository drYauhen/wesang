import { useState } from 'react'
import { Button, Form, TextField } from '@wesang/ui'
import { CLIP_KINDS, DEFAULT_CLOSING_LINES, type ClipKind, type SiteSettings } from '@wesang/shared'
import { api } from './api'

interface ClosingLinesBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

const same = (a: Record<ClipKind, string>, b: Record<ClipKind, string>) => CLIP_KINDS.every((kind) => a[kind.id].trim() === b[kind.id])

/**
 * Settings → Calls to action: the closing line ({more} in a template) by what a post's clip is — the whole
 * song, a teaser of the song, a teaser of the full video. Where links are not clickable it is the text's last line.
 */
export function ClosingLinesBlock({ settings, onSettingsChange }: ClosingLinesBlockProps) {
  const [lines, setLines] = useState<Record<ClipKind, string> | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  if (!settings) return null
  // Edits over the saved lines; a save starts again from what is saved.
  const current = lines ?? settings.closingLines

  async function save() {
    if (!settings) return
    setSaving(true)
    setError(null)
    try {
      onSettingsChange(await api.updateSettings({ ...settings, closingLines: current }))
      setLines(null)
      setErrors({})
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields && Object.keys(fields).length > 0) setErrors(Object.fromEntries(Object.entries(fields).map(([key, value]) => [key.replace(/^closingLines\./, ''), value])))
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h2 className="settings-heading">Calls to action</h2>
      <p className="editor-hint">
        The last line of a text where links are not clickable (TikTok, Instagram, Facebook, YouTube Shorts): {'{more}'} in a platform’s template. Each post
        says what its clip is; the song’s own text never does.
      </p>
      <Form
        className="closing-lines"
        validationBehavior="aria"
        validationErrors={errors}
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        {CLIP_KINDS.map((kind) => (
          <TextField
            key={kind.id}
            name={kind.id}
            label={kind.label}
            value={current[kind.id]}
            onChange={(value) => {
              setLines({ ...current, [kind.id]: value })
              setErrors((now) => Object.fromEntries(Object.entries(now).filter(([name]) => name !== kind.id)))
            }}
          />
        ))}
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isSaving || same(current, settings.closingLines)}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
          {!same(current, DEFAULT_CLOSING_LINES) && (
            <Button variant="secondary" onPress={() => setLines({ ...DEFAULT_CLOSING_LINES })} isDisabled={isSaving}>
              Use the defaults
            </Button>
          )}
        </div>
      </Form>
    </>
  )
}
