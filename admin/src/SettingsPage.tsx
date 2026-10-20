import { useEffect, useState } from 'react'
import { Select } from '@wesang/ui'
import { FRAME_SPEEDS, type FrameSpeedId, type SiteSettings } from '@wesang/shared'
import { api } from './api'

const SPEED_OPTIONS = FRAME_SPEEDS.map((speed) => ({
  id: speed.id,
  label: `${speed.label} — ${(speed.intervalMs / 1000).toFixed(1)} s per frame`,
}))

/** Site settings; the public site picks them up without a redeploy. */
export function SettingsPage() {
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .settings()
      .then(setSettings)
      .catch((cause: Error) => setError(cause.message))
  }, [])

  async function save(next: SiteSettings) {
    const previous = settings
    setSettings(next)
    setStatus('Saving…')
    setError(null)
    try {
      setSettings(await api.updateSettings(next))
      setStatus('Saved. The site uses it on the next page load.')
    } catch (cause) {
      setSettings(previous)
      setStatus(null)
      setError(cause instanceof Error ? cause.message : 'Could not save.')
    }
  }

  return (
    <section className="page">
      <h2 className="settings-heading">Wall</h2>
      {settings ? (
        <div className="settings-field">
          <Select
            label="Hover preview speed"
            description="How long each frame stays. The first change always comes right after the pointer arrives."
            options={SPEED_OPTIONS}
            value={settings.wallFrameSpeed}
            onChange={(id) => void save({ ...settings, wallFrameSpeed: id as FrameSpeedId })}
          />
        </div>
      ) : (
        !error && <p>Loading…</p>
      )}
      {status && (
        <p className="editor-hint" role="status">
          {status}
        </p>
      )}
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
