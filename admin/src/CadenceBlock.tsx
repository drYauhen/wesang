import { useState } from 'react'
import { Button, Form, TextField } from '@wesang/ui'
import { CADENCE_PLATFORMS, DEFAULT_CADENCE, type CadenceRule, type CadenceSettings, type SiteSettings } from '@wesang/shared'
import { api } from './api'

interface CadenceBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/** The form's text per number; '' in a platform's field = the default. */
interface Draft {
  remindAfterDays: string
  sameDayLimit: string
  snoozeHours: string
  platforms: Record<string, { remindAfterDays: string; sameDayLimit: string }>
}

const text = (value: number | undefined) => (value === undefined ? '' : String(value))

function draftOf(cadence: CadenceSettings): Draft {
  return {
    remindAfterDays: text(cadence.defaults.remindAfterDays),
    sameDayLimit: text(cadence.defaults.sameDayLimit),
    snoozeHours: text(cadence.snoozeHours),
    platforms: Object.fromEntries(
      CADENCE_PLATFORMS.map(({ id }) => [id, { remindAfterDays: text(cadence.platforms[id]?.remindAfterDays), sameDayLimit: text(cadence.platforms[id]?.sameDayLimit) }]),
    ),
  }
}

/** A typed number as sent: the server says what is wrong with anything else. */
const number = (value: string) => (value.trim() === '' ? Number.NaN : Number(value.trim()))

function cadenceOf(draft: Draft): CadenceSettings {
  const platforms: Record<string, Partial<CadenceRule>> = {}
  for (const [id, own] of Object.entries(draft.platforms)) {
    const rule: Partial<CadenceRule> = {}
    if (own.remindAfterDays.trim() !== '') rule.remindAfterDays = number(own.remindAfterDays)
    if (own.sameDayLimit.trim() !== '') rule.sameDayLimit = number(own.sameDayLimit)
    if (Object.keys(rule).length > 0) platforms[id] = rule
  }
  return {
    defaults: { remindAfterDays: number(draft.remindAfterDays), sameDayLimit: number(draft.sameDayLimit) },
    platforms,
    snoozeHours: number(draft.snoozeHours),
  }
}

const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Settings → Publishing reminders: when the admin reminds that a platform went quiet, or warns that too much went out
 * there today — one rule for all, a platform's own numbers where its rhythm differs. Why the defaults:
 * docs/posting-cadence.md.
 */
export function CadenceBlock({ settings, onSettingsChange }: CadenceBlockProps) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  if (!settings) return null
  // Edits over the saved rules; a save starts again from what is saved.
  const saved = draftOf(settings.cadence)
  const current = draft ?? saved

  const change = (name: string, next: Draft) => {
    setDraft(next)
    setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== name)))
  }

  async function save(cadence: CadenceSettings) {
    if (!settings) return
    setSaving(true)
    setError(null)
    try {
      onSettingsChange(await api.updateSettings({ ...settings, cadence }))
      setDraft(null)
      setErrors({})
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields && Object.keys(fields).length > 0) setErrors(Object.fromEntries(Object.entries(fields).map(([key, value]) => [key.replace(/^cadence\./, ''), value])))
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h2 className="settings-heading">Publishing reminders</h2>
      <p className="editor-hint">
        Across all songs, per platform: a bar at the top of the admin when nothing went out on a platform for too long, or too much went out there
        today. A platform says nothing until something was published there. 0 = off. Why these numbers: docs/posting-cadence.md.
      </p>
      <Form
        className="cadence-form"
        validationBehavior="aria"
        validationErrors={errors}
        onSubmit={(event) => {
          event.preventDefault()
          void save(cadenceOf(current))
        }}
      >
        <div className="cadence-defaults">
          <TextField
            name="defaults.remindAfterDays"
            label="Remind after (days)"
            description="Nothing published there for this long."
            inputMode="numeric"
            value={current.remindAfterDays}
            onChange={(value) => change('defaults.remindAfterDays', { ...current, remindAfterDays: value })}
          />
          <TextField
            name="defaults.sameDayLimit"
            label="At most a day"
            description="Warn above this many on one day."
            inputMode="numeric"
            value={current.sameDayLimit}
            onChange={(value) => change('defaults.sameDayLimit', { ...current, sameDayLimit: value })}
          />
          <TextField
            name="snoozeHours"
            label="Hide when closed (hours)"
            description="In the browser that closed it."
            inputMode="numeric"
            value={current.snoozeHours}
            onChange={(value) => change('snoozeHours', { ...current, snoozeHours: value })}
          />
        </div>

        <p className="editor-hint">A platform’s own rule — empty fields follow the ones above:</p>
        <div className="cadence-platforms">
          {CADENCE_PLATFORMS.map(({ id, label }) => {
            const own = current.platforms[id]
            const field = (key: keyof CadenceRule, name: string) => (
              <TextField
                name={`platforms.${id}.${key}`}
                label={name}
                inputMode="numeric"
                placeholder={key === 'remindAfterDays' ? current.remindAfterDays : current.sameDayLimit}
                value={own[key]}
                onChange={(value) => change(`platforms.${id}.${key}`, { ...current, platforms: { ...current.platforms, [id]: { ...own, [key]: value } } })}
              />
            )
            return (
              <div key={id} className="cadence-platform" role="group" aria-label={label}>
                <span className="cadence-platform-name">{label}</span>
                {field('remindAfterDays', 'Remind after (days)')}
                {field('sameDayLimit', 'At most a day')}
              </div>
            )
          })}
        </div>

        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isSaving || same(current, saved)}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
          {!same(current, draftOf(DEFAULT_CADENCE)) && (
            <Button variant="secondary" onPress={() => void save(DEFAULT_CADENCE)} isDisabled={isSaving}>
              Use the defaults
            </Button>
          )}
          {draft && (
            <Button variant="secondary" onPress={() => setDraft(null)} isDisabled={isSaving}>
              Cancel
            </Button>
          )}
        </div>
      </Form>
    </>
  )
}
