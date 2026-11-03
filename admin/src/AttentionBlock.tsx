import { useState } from 'react'
import { Button, Form, TextField } from '@wesang/ui'
import { DEFAULT_ATTENTION, type SiteSettings } from '@wesang/shared'
import { api } from './api'

interface AttentionBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/** Settings → Attention: how long after the release was submitted a missing store or page becomes a problem. */
export function AttentionBlock({ settings, onSettingsChange }: AttentionBlockProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  if (!settings) return null
  const saved = String(settings.attention.graceDays)
  const current = draft ?? saved

  async function save(graceDays: number) {
    if (!settings) return
    setSaving(true)
    setError(null)
    try {
      onSettingsChange(await api.updateSettings({ ...settings, attention: { graceDays } }))
      setDraft(null)
      setErrors({})
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields?.['attention.graceDays']) setErrors({ graceDays: fields['attention.graceDays'] })
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h2 className="settings-heading">Attention</h2>
      <p className="editor-hint">
        A bar at the top of the admin for what should have happened by now and did not: a store still without the release, a HyperFollow page missing
        or unfinished, a page gone. Counted from the day the release was submitted (release.submittedOn in the song’s package), else the stores’ release
        date. Past this, the daily pass asks about a missing store or page weekly instead of daily.
      </p>
      <Form
        className="attention-form"
        validationBehavior="aria"
        validationErrors={errors}
        onSubmit={(event) => {
          event.preventDefault()
          void save(current.trim() === '' ? Number.NaN : Number(current.trim()))
        }}
      >
        <TextField
          name="graceDays"
          label="Wait (days)"
          description="After the submission, before a missing store or page is a problem."
          inputMode="numeric"
          value={current}
          onChange={(value) => {
            setDraft(value)
            setErrors({})
          }}
        />
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isSaving || current === saved}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
          {saved !== String(DEFAULT_ATTENTION.graceDays) && (
            <Button variant="secondary" onPress={() => void save(DEFAULT_ATTENTION.graceDays)} isDisabled={isSaving}>
              Use the default ({DEFAULT_ATTENTION.graceDays})
            </Button>
          )}
          {draft !== null && (
            <Button variant="secondary" onPress={() => setDraft(null)} isDisabled={isSaving}>
              Cancel
            </Button>
          )}
        </div>
      </Form>
    </>
  )
}
