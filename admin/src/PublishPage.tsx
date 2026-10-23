import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BrandIcon, Button, Checkbox, DropZone, FileTrigger, Form, LinkButton, ProgressBar, Select, Switch, TextField } from '@wesang/ui'
import {
  DISTRIBUTION_PLATFORMS,
  instagramCaption,
  renderDescription,
  samePlace,
  validateRelease,
  type Connection,
  type FieldErrors,
  type FieldSpec,
  type PlatformSpec,
  type Release,
  type SiteSettings,
} from '@wesang/shared'
import { api, ApiError, type AdminItem, type Platform } from './api'
import { deliver, type Progress } from './deliver'
import { ReleaseHistory } from './ReleaseHistory'

type Values = Record<string, string | boolean | null>

const defaults = (spec: PlatformSpec): Values => Object.fromEntries(spec.fields.map((field) => [field.id, field.default ?? null]))

const size = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`)

/** datetime-local value ↔ ISO (the input has no time zone; it is the browser's local time). */
const toLocalInput = (iso: string | null) => (iso ? new Date(iso).toLocaleString('sv').slice(0, 16).replace(' ', 'T') : '')

function PlatformField({
  platform,
  field,
  value,
  onChange,
}: {
  platform: string
  field: FieldSpec
  value: string | boolean | null
  onChange: (value: string | boolean | null) => void
}) {
  const name = `targets.${platform}.${field.id}`
  if (field.type === 'boolean') {
    return (
      <Switch isSelected={value === true} onChange={onChange}>
        {field.label}
      </Switch>
    )
  }
  if (field.type === 'select') {
    return (
      <Select
        name={name}
        label={field.label}
        description={field.description}
        options={field.options ?? []}
        value={typeof value === 'string' ? value : null}
        onChange={onChange}
      />
    )
  }
  if (field.type === 'datetime') {
    return (
      <TextField
        name={name}
        label={field.label}
        description={field.description}
        type="datetime-local"
        value={toLocalInput(typeof value === 'string' ? value : null)}
        onChange={(local) => onChange(local ? new Date(local).toISOString() : null)}
      />
    )
  }
  return (
    <TextField
      name={name}
      label={field.label}
      description={field.description}
      multiline={field.type === 'textarea'}
      value={typeof value === 'string' ? value : ''}
      onChange={onChange}
    />
  )
}

/** What one platform will get: its rendered description, with the length against its limit. */
function DescriptionPreview({ text, limit, copy }: { text: string; limit: number; copy?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <details className="distribute-preview">
      <summary>
        Description preview · {text.length}
        {limit > 0 && ` / ${limit}`} characters
      </summary>
      {limit > 0 && text.length > limit && <p className="editor-error">Too long for this platform.</p>}
      <pre className="description-preview">{text || '(empty)'}</pre>
      {copy && (
        <Button
          variant="secondary"
          onPress={() =>
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            })
          }
        >
          {copied ? 'Copied' : 'Copy caption'}
        </Button>
      )}
    </details>
  )
}

interface PublishPageProps {
  song: AdminItem
  platforms: Platform[]
  /** The song after publishing (new links). */
  onSongChange: (song: AdminItem) => void
}

/**
 * Publish one song's video to platforms. Title, description and tags come from
 * the song (edited there); here: the file, the platforms and their own fields.
 * Each publish is its own upload, so every platform may get a different file.
 */
export function PublishPage({ song, platforms, onSongChange }: PublishPageProps) {
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [values, setValues] = useState<Record<string, Values>>(() =>
    Object.fromEntries(DISTRIBUTION_PLATFORMS.map((spec) => [spec.id, defaults(spec)])),
  )
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [progress, setProgress] = useState<Record<string, Progress>>({})
  const [history, setHistory] = useState<Release[]>([])
  const isBusy = Object.values(progress).some((p) => p.state === 'uploading' || p.state === 'waiting')
  const body = song.description ?? ''

  /** Where the song already is: platform → its link. */
  const existing = useMemo(
    () =>
      new Map(
        DISTRIBUTION_PLATFORMS.flatMap((spec) => {
          const link = song.links.find((candidate) => samePlace(spec.id).includes(candidate.platform))
          return link ? [[spec.id, link.url] as const] : []
        }),
      ),
    [song.links],
  )

  useEffect(() => {
    Promise.all([api.connections(), api.releases(song.id)])
      .then(([list, releases]) => {
        setConnections(list)
        setHistory(releases)
        // Chosen by default: connected platforms the song is not on yet (no link, no finished upload such as a TikTok draft).
        const sent = new Set(releases.flatMap((release) => release.targets).filter((target) => target.status === 'done').map((target) => target.platform))
        setChosen(new Set(list.map((connection) => connection.platform).filter((platform) => !existing.has(platform) && !sent.has(platform))))
      })
      .catch((error: Error) => setFormError(error.message))
    api.settings().then(setSettings).catch(() => undefined)
    // Re-runs when the song gets new links (after a publish): the defaults follow.
  }, [song.id, existing])

  // Leaving the page would cut an upload.
  useEffect(() => {
    if (!isBusy) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isBusy])

  const connected = useMemo(() => new Set(connections?.map((connection) => connection.platform)), [connections])
  const labels = useMemo(() => Object.fromEntries(platforms.map((platform) => [platform.id, platform.label])), [platforms])

  const previewFor = (platform: string) => {
    const text = settings
      ? renderDescription({
          template: settings.descriptionTemplate,
          linkLine: settings.descriptionLinkLine,
          title: song.title,
          body,
          links: song.links,
          labels,
          target: platform,
        })
      : body
    return platform === 'instagram' ? instagramCaption(text, song.tags) : text
  }

  async function publish(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const result = validateRelease({
      title: song.title,
      description: body,
      tags: song.tags,
      targets: Object.fromEntries([...chosen].map((id) => [id, values[id]])),
      itemId: song.id,
    })
    if (!result.ok || !file) {
      setErrors(result.ok ? {} : result.errors)
      const songFields = result.ok ? [] : ['title', 'description', 'tags'].filter((field) => result.errors[field])
      setFormError(
        !file
          ? 'Choose a video file.'
          : songFields.length > 0
            ? `Fix the song first: ${songFields.map((field) => result.ok ? '' : result.errors[field]).join(' ')}`
            : 'Check the platform fields.',
      )
      return
    }
    setErrors({})

    let release: Release
    try {
      release = (await api.createRelease(result.value)).release
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) setErrors(error.fields)
      setFormError(error instanceof Error ? error.message : 'Could not start.')
      return
    }
    setProgress(Object.fromEntries(release.targets.map((target) => [target.platform, { state: 'waiting', fraction: 0 }])))
    await deliver(release, file, (platform, patch) =>
      setProgress((current) => ({ ...current, [platform]: { ...current[platform], ...patch } })),
    )

    api.releases(song.id).then(setHistory).catch(() => undefined)
    // New links (YouTube, Instagram…) were added to the song.
    const fresh = (await api.items().catch(() => [])).find((candidate) => candidate.id === song.id)
    if (fresh) onSongChange(fresh)
  }

  return (
    <section className="page">
      <Form className="editor distribute" validationBehavior="aria" validationErrors={errors as Record<string, string>} onSubmit={publish}>
        <h2>Publish “{song.title}”</h2>

        <div className="publish-song">
          <p className="editor-hint">
            Title, description and tags come from the song; the links are added per platform (see the previews).
          </p>
          {song.tags.length > 0 && <p className="editor-hint">Tags: {song.tags.join(', ')}</p>}
          <LinkButton variant="secondary" href={`/items/${song.id}`} isDisabled={isBusy}>
            Edit the song
          </LinkButton>
        </div>

        <DropZone
          className="distribute-file"
          acceptedTypes={['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-msvideo']}
          onDropFiles={(files) => setFile(files[0])}
          aria-label="Drop the video file"
        >
          {file ? (
            <span>
              <strong>{file.name}</strong> · {size(file.size)}
            </span>
          ) : (
            <span className="editor-hint">Drop the video file here</span>
          )}
          <FileTrigger acceptedFileTypes={['video/*']} onSelect={(files) => files?.[0] && setFile(files[0])}>
            <Button variant="secondary" isDisabled={isBusy}>
              {file ? 'Choose another file' : 'Choose a file'}
            </Button>
          </FileTrigger>
        </DropZone>

        <fieldset className="editor-links">
          <legend>Platforms</legend>
          {errors.targets && <p className="editor-error">{errors.targets}</p>}
          {DISTRIBUTION_PLATFORMS.map((spec) => {
            const isConnected = connected.has(spec.id)
            const isOn = chosen.has(spec.id)
            const available = spec.status === 'available'
            const already = existing.get(spec.id)
            return (
              <div key={spec.id} className="distribute-platform" data-planned={available ? undefined : ''}>
                <Checkbox
                  isSelected={isOn}
                  isDisabled={!available || !isConnected || isBusy}
                  onChange={(on) =>
                    setChosen((current) => {
                      const next = new Set(current)
                      if (on) next.add(spec.id)
                      else next.delete(spec.id)
                      return next
                    })
                  }
                >
                  <BrandIcon brand={spec.id} /> {spec.label}
                </Checkbox>
                {already && (
                  <span className="editor-hint">
                    Already there:{' '}
                    <a href={already} target="_blank" rel="noreferrer">
                      {already}
                    </a>
                  </span>
                )}
                <span className="editor-hint">
                  {!available ? `Planned. ${spec.note ?? ''}` : isConnected ? spec.note : 'Connect it in Settings first.'}
                </span>
                {isOn && spec.fields.length > 0 && (
                  <div className="distribute-fields">
                    {spec.fields.map((field) => (
                      <PlatformField
                        key={field.id}
                        platform={spec.id}
                        field={field}
                        value={values[spec.id][field.id] ?? null}
                        onChange={(value) => setValues((current) => ({ ...current, [spec.id]: { ...current[spec.id], [field.id]: value } }))}
                      />
                    ))}
                  </div>
                )}
                {isOn && (
                  <DescriptionPreview
                    text={previewFor(spec.id)}
                    limit={spec.id === 'instagram' ? 2200 : spec.limits.description}
                    // TikTok drafts take no caption: paste it in the app.
                    copy={spec.id === 'tiktok'}
                  />
                )}
                {progress[spec.id] && (
                  <div className="distribute-progress" data-state={progress[spec.id].state}>
                    <ProgressBar
                      label={progress[spec.id].message ?? 'Waiting…'}
                      value={Math.round(progress[spec.id].fraction * 100)}
                      isIndeterminate={progress[spec.id].state === 'waiting'}
                    />
                    {progress[spec.id].url && (
                      <a href={progress[spec.id].url!} target="_blank" rel="noreferrer">
                        Open on {spec.label} ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </fieldset>

        {formError && (
          <p className="editor-error" role="alert">
            {formError}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isBusy || chosen.size === 0}>
            {isBusy ? 'Publishing…' : 'Publish'}
          </Button>
          <LinkButton variant="secondary" href={`/items/${song.id}`} isDisabled={isBusy}>
            Back to the song
          </LinkButton>
        </div>
      </Form>

      <ReleaseHistory releases={history} />
    </section>
  )
}
