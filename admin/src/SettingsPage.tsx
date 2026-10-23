import { useEffect, useState } from 'react'
import { Button, Form, Select, TextField } from '@wesang/ui'
import { FRAME_SPEEDS, renderDescription, type FrameSpeedId, type SiteSettings } from '@wesang/shared'
import { api, type Platform } from './api'
import { ConnectionsBlock } from './ConnectionsBlock'
import { PlatformOrderBlock } from './PlatformOrderBlock'

const SPEED_OPTIONS = FRAME_SPEEDS.map((speed) => ({
  id: speed.id,
  label: `${speed.label} — ${(speed.intervalMs / 1000).toFixed(1)} s per frame`,
}))

/** Shown under the template: what Instagram would get for a song with these links. */
const EXAMPLE = {
  title: 'Neon Rain',
  body: 'A song about a city that never sleeps.',
  tags: ['synthwave', 'neon rain'],
  links: [
    { platform: 'youtube', url: 'https://www.youtube.com/watch?v=…' },
    { platform: 'suno', url: 'https://suno.com/song/…' },
    { platform: 'instagram', url: 'https://www.instagram.com/reel/…' },
  ],
}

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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [channel, setChannel] = useState('')
  const [template, setTemplate] = useState('')
  const [linkLine, setLinkLine] = useState('')

  function show(loaded: SiteSettings) {
    setSettings(loaded)
    setChannel(loaded.youtubeChannel ?? '')
    setTemplate(loaded.descriptionTemplate)
    setLinkLine(loaded.descriptionLinkLine)
  }

  useEffect(() => {
    api
      .settings()
      .then(show)
      .catch((cause: Error) => setError(cause.message))
  }, [])

  async function save(next: SiteSettings) {
    const previous = settings
    setSettings(next)
    setStatus('Saving…')
    setError(null)
    setFieldErrors({})
    try {
      show(await api.updateSettings(next))
      setStatus('Saved.')
    } catch (cause) {
      setSettings(previous)
      setStatus(null)
      const fields = (cause as { fields?: Record<string, string> }).fields
      if (fields && Object.keys(fields).length > 0) setFieldErrors(fields)
      else setError(cause instanceof Error ? cause.message : 'Could not save.')
    }
  }

  const clearError = (key: string) =>
    setFieldErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== key)))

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

      <h2 className="settings-heading">Description template</h2>
      <p className="editor-hint">
        A writing aid: “Compose from template” in a platform tab builds a new text from it — the song's text, its links
        (never the platform's own: Instagram gets the YouTube link, YouTube the Instagram one) and its tags. After that the
        text is just text: it is sent and compared as it is, never rendered again.
      </p>
      {settings && (
        <Form
          className="settings-field settings-template"
          validationBehavior="aria"
          validationErrors={fieldErrors}
          onSubmit={(event) => {
            event.preventDefault()
            void save({ ...settings, descriptionTemplate: template, descriptionLinkLine: linkLine })
          }}
        >
          <TextField
            name="descriptionTemplate"
            label="Template"
            description="{body}: the song's text (We Sang tab). {links}: one line per link of the song. {hashtags}: its tags as #hashtags. {title}: the title."
            multiline
            value={template}
            onChange={(value) => {
              setTemplate(value)
              clearError('descriptionTemplate')
            }}
          />
          <TextField
            name="descriptionLinkLine"
            label="Link line"
            description="{label}: the platform name. {url}: the link."
            value={linkLine}
            onChange={(value) => {
              setLinkLine(value)
              clearError('descriptionLinkLine')
            }}
          />
          <div>
            <p className="editor-hint">Example for Instagram (a song with YouTube, Suno and Instagram links, tags “synthwave, neon rain”):</p>
            <pre className="description-preview">
              {renderDescription({
                template,
                linkLine,
                ...EXAMPLE,
                labels: Object.fromEntries(platforms.map((platform) => [platform.id, platform.label])),
                target: 'instagram',
              })}
            </pre>
          </div>
          <Button type="submit" variant="secondary">
            Save template
          </Button>
        </Form>
      )}

      <h2 className="settings-heading">YouTube import</h2>
      {settings && (
        <Form
          className="settings-field"
          validationBehavior="aria"
          validationErrors={fieldErrors.youtubeChannel ? { youtubeChannel: fieldErrors.youtubeChannel } : {}}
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
              clearError('youtubeChannel')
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
