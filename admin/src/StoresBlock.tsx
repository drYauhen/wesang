import { useState } from 'react'
import { Button, TextField } from '@wesang/ui'
import type { SiteSettings } from '@wesang/shared'
import { api } from './api'

interface StoresBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

type StoreKey = 'deezerArtist' | 'youtubeTopicChannel'

/** One setting of the block: a link or an id, saved as the id it holds. Keyed by the saved value. */
function StoreSetting({ settings, field, label, description, onSettingsChange }: { settings: SiteSettings; field: StoreKey; label: string; description: string; onSettingsChange: (settings: SiteSettings) => void }) {
  const saved = settings[field] ?? ''
  const [value, setValue] = useState(saved)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const next = await api.updateSettings({ ...settings, [field]: value.trim() || null })
      setValue(next[field] ?? '')
      onSettingsChange(next)
    } catch (cause) {
      setError((cause as { fields?: Record<string, string> }).fields?.[field] ?? (cause instanceof Error ? cause.message : 'Could not save.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="settings-inline">
        <TextField
          name={field}
          label={label}
          description={description}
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
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

/** Settings → Stores: where a song's release is looked for — the artist on Deezer (its codes), the "- Topic" channel on YouTube (the song there). */
export function StoresBlock({ settings, onSettingsChange }: StoresBlockProps) {
  return (
    <>
      <h2 className="settings-heading">Stores</h2>
      {settings && (
        <>
          <StoreSetting
            key={`deezer-${settings.deezerArtist ?? ''}`}
            settings={settings}
            field="deezerArtist"
            label="Deezer artist"
            description="Its link (deezer.com/artist/…) or id: open a released song on Deezer, then the artist. A song’s Find codes looks among its releases."
            onSettingsChange={onSettingsChange}
          />
          <StoreSetting
            key={`topic-${settings.youtubeTopicChannel ?? ''}`}
            settings={settings}
            field="youtubeTopicChannel"
            label="YouTube Topic channel"
            description="The artist’s “- Topic” channel (youtube.com/channel/UC…), where YouTube puts the songs DistroKid delivers: open a released song on YouTube, then its channel. A song is found there by its title."
            onSettingsChange={onSettingsChange}
          />
        </>
      )}
    </>
  )
}
