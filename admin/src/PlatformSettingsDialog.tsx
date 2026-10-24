import { useState } from 'react'
import { Button, Form, TextField } from '@wesang/ui'
import type { SiteSettings } from '@wesang/shared'
import { api } from './api'

// Settings → Platforms → ⚙: what one platform needs to know. A new platform
// setting = a branch here, its id in platformSettings.ts, the field in SiteSettings.

interface PlatformSettingsDialogProps {
  platform: string
  settings: SiteSettings
  onSaved: (settings: SiteSettings) => void
  close: () => void
}

export function PlatformSettingsDialog({ platform, settings, onSaved, close }: PlatformSettingsDialogProps) {
  const [channel, setChannel] = useState(settings.youtubeChannel ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      onSaved(await api.updateSettings({ ...settings, youtubeChannel: channel.trim() || null }))
      close()
    } catch (cause) {
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields && Object.keys(fields).length > 0) setErrors(fields)
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  if (platform !== 'youtube') return null
  return (
    <Form
      className="settings-field"
      validationBehavior="aria"
      validationErrors={errors}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <TextField
        name="youtubeChannel"
        label="Project channel"
        description="Handle (@we_sang), channel link or id (UC…). Only this channel can be connected; New song from YouTube lists it when YouTube is not connected."
        placeholder="@we_sang"
        value={channel}
        onChange={(value) => {
          setChannel(value)
          setErrors({})
        }}
        autoFocus
      />
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      <div className="editor-actions">
        <Button type="submit" isDisabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={isSaving}>
          Cancel
        </Button>
      </div>
    </Form>
  )
}
