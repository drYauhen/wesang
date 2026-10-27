import { useState } from 'react'
import { Button, TextField } from '@wesang/ui'
import type { SiteSettings } from '@wesang/shared'
import { api } from './api'

interface StoresBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/** Settings → Stores: the project's artist on Deezer, where Find codes looks for a song's release. Keyed by the saved value. */
export function StoresBlock({ settings, onSettingsChange }: StoresBlockProps) {
  const saved = settings?.deezerArtist ?? ''
  const [value, setValue] = useState(saved)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)

  async function save() {
    if (!settings) return
    setSaving(true)
    setError(null)
    try {
      const next = await api.updateSettings({ ...settings, deezerArtist: value.trim() || null })
      // A link saved as the id it holds.
      setValue(next.deezerArtist ?? '')
      onSettingsChange(next)
    } catch (cause) {
      setError((cause as { fields?: Record<string, string> }).fields?.deezerArtist ?? (cause instanceof Error ? cause.message : 'Could not save.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <h2 className="settings-heading">Stores</h2>
      {settings && (
        <div className="settings-inline">
          <TextField
            name="deezerArtist"
            label="Deezer artist"
            description="Its link (deezer.com/artist/…) or id: open a released song on Deezer, then the artist. A song’s Find codes looks among its releases."
            value={value}
            onChange={(next) => {
              setValue(next)
              setError(null)
            }}
          />
          <Button className="editor-inline-action" onPress={() => void save()} isDisabled={isSaving || value.trim() === saved}>
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      )}
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
