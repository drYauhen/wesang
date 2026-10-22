import { useEffect, useState } from 'react'
import { Button, Form, Select, TextField } from '@wesang/ui'
import { FRAME_SPEEDS, type FrameSpeedId, type SiteSettings } from '@wesang/shared'
import { api, type Platform } from './api'
import { ConnectionsBlock } from './ConnectionsBlock'
import { PlatformOrderBlock } from './PlatformOrderBlock'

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
  const [channel, setChannel] = useState('')
  const [channelError, setChannelError] = useState<string | null>(null)

  useEffect(() => {
    api
      .settings()
      .then((loaded) => {
        setSettings(loaded)
        setChannel(loaded.youtubeChannel ?? '')
      })
      .catch((cause: Error) => setError(cause.message))
  }, [])

  async function save(next: SiteSettings) {
    const previous = settings
    setSettings(next)
    setStatus('Saving…')
    setError(null)
    setChannelError(null)
    try {
      const saved = await api.updateSettings(next)
      setSettings(saved)
      setChannel(saved.youtubeChannel ?? '')
      setStatus('Saved. The site uses it on the next page load.')
    } catch (cause) {
      setSettings(previous)
      setStatus(null)
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields?.youtubeChannel) setChannelError(fields.youtubeChannel)
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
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

      <PlatformOrderBlock platforms={platforms} onPlatformsChange={onPlatformsChange} />

      <ConnectionsBlock connectResult={connectResult} />

      <h2 className="settings-heading">YouTube import</h2>
      {settings && (
        <Form
          className="settings-field"
          validationBehavior="aria"
          validationErrors={channelError ? { youtubeChannel: channelError } : {}}
          onSubmit={(event) => {
            event.preventDefault()
            void save({ ...settings, youtubeChannel: channel.trim() || null })
          }}
        >
          <TextField
            name="youtubeChannel"
            label="Channel for the import"
            description="Handle (@wesang), channel link or channel id (UC…)."
            placeholder="@wesang"
            value={channel}
            onChange={(value) => {
              setChannel(value)
              setChannelError(null)
            }}
          />
          <Button type="submit" variant="secondary">
            Save channel
          </Button>
        </Form>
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
