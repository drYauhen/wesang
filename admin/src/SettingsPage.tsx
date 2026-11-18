import { useEffect, useState } from 'react'
import { Select } from '@wesang/ui'
import { FRAME_SPEEDS, type FrameSpeedId, type SiteSettings } from '@wesang/shared'
import { api, type Platform } from './api'
import { AttentionBlock } from './AttentionBlock'
import { CadenceBlock } from './CadenceBlock'
import { ClosingLinesBlock } from './ClosingLinesBlock'
import { DriveBlock } from './DriveBlock'
import { PlatformsBlock } from './PlatformsBlock'
import { PlaylistsBlock } from './PlaylistsBlock'
import { StatsBlock } from './StatsBlock'
import { StoresBlock } from './StoresBlock'

const SPEED_OPTIONS = FRAME_SPEEDS.map((speed) => ({
  id: speed.id,
  label: `${speed.label} — ${(speed.intervalMs / 1000).toFixed(1)} s per frame`,
}))

/** Site settings; the public site picks them up without a redeploy. */
interface SettingsPageProps {
  platforms: Platform[]
  onPlatformsChange: (platforms: Platform[]) => void
  connectResult?: string | null
}

export function SettingsPage({ platforms, onPlatformsChange, connectResult = null }: SettingsPageProps) {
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
      setStatus('Saved.')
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

      <PlatformsBlock
        platforms={platforms}
        onPlatformsChange={onPlatformsChange}
        connectResult={connectResult}
        settings={settings}
        onSettingsChange={setSettings}
      />

      {/* A placeholder on purpose (Eugene, 2026-10-30): the item kind `profile` is not listed any more; its job comes here. */}
      <h2 className="settings-heading">Profiles</h2>
      <p className="editor-hint">
        Not built yet. Here will go the links to We Sang’s own accounts (the YouTube channel, TikTok, Instagram, Suno…), shown on
        the site as a row of icons — not as tiles among the songs. Until then the database still knows the item kind{' '}
        <code className="package-code">profile</code> (no such items exist). See docs/ideas.md → Profiles.
      </p>

      <ClosingLinesBlock settings={settings} onSettingsChange={setSettings} />

      <CadenceBlock settings={settings} onSettingsChange={setSettings} />

      <AttentionBlock settings={settings} onSettingsChange={setSettings} />

      <DriveBlock settings={settings} onSettingsChange={setSettings} />

      <StoresBlock settings={settings} onSettingsChange={setSettings} />

      <PlaylistsBlock settings={settings} onSettingsChange={setSettings} />

      <StatsBlock />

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
