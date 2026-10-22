import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BrandIcon, Button, Checkbox, DropZone, FileTrigger, Form, ProgressBar, Select, Switch, TextField } from '@wesang/ui'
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
import { chunkedUpload } from './chunkedUpload'
import { resumableUpload } from './resumableUpload'

type Values = Record<string, string | boolean | null>

interface Progress {
  state: 'waiting' | 'uploading' | 'done' | 'failed'
  fraction: number
  message?: string
  url?: string | null
}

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

interface DistributePageProps {
  items: AdminItem[]
  platforms: Platform[]
  onItemCreated: (item: AdminItem) => void
}

/** Upload one video once, create it on the chosen platforms. */
export function DistributePage({ items, platforms, onItemCreated }: DistributePageProps) {
  const [connections, setConnections] = useState<Connection[] | null>(null)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  /** The clip this video belongs to: its links go into the descriptions, new links are added to it. */
  const [startFrom, setStartFrom] = useState<AdminItem | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [values, setValues] = useState<Record<string, Values>>(() =>
    Object.fromEntries(DISTRIBUTION_PLATFORMS.map((spec) => [spec.id, defaults(spec)])),
  )
  const [createItem, setCreateItem] = useState(true)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [progress, setProgress] = useState<Record<string, Progress>>({})
  const [history, setHistory] = useState<Release[]>([])
  const isBusy = Object.values(progress).some((p) => p.state === 'uploading' || p.state === 'waiting')

  useEffect(() => {
    api
      .connections()
      .then((list) => {
        setConnections(list)
        // Every connected platform is chosen by default.
        setChosen(new Set(list.map((connection) => connection.platform)))
      })
      .catch((error: Error) => setFormError(error.message))
    api.releases().then(setHistory).catch(() => undefined)
    api.settings().then(setSettings).catch(() => undefined)
  }, [])

  // Leaving the page would cut an upload.
  useEffect(() => {
    if (!isBusy) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isBusy])

  const connected = useMemo(() => new Set(connections?.map((connection) => connection.platform)), [connections])
  const labels = useMemo(() => Object.fromEntries(platforms.map((platform) => [platform.id, platform.label])), [platforms])
  const clips = useMemo(
    () => items.filter((item) => item.kind === 'clip').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [items],
  )

  /** Fills the form from a clip; chooses the connected platforms it is not on yet. */
  function chooseStart(id: string) {
    const item = clips.find((candidate) => candidate.id === id) ?? null
    setStartFrom(item)
    if (!item) return
    setTitle(item.title)
    setDescription(item.description ?? '')
    setTagsText(item.tags.join(', '))
    const linked = new Set(item.links.map((link) => link.platform))
    setChosen(new Set([...connected].filter((platform) => !samePlace(platform).some((id) => linked.has(id)))))
  }

  const describeFor = (platform: string) =>
    settings
      ? renderDescription({
          template: settings.descriptionTemplate,
          linkLine: settings.descriptionLinkLine,
          title,
          body: description,
          links: startFrom?.links ?? [],
          labels,
          target: platform,
        })
      : description

  async function distribute(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const input = {
      title,
      description,
      tags: tagsText.split(','),
      targets: Object.fromEntries([...chosen].map((id) => [id, values[id]])),
      createItem,
      itemId: startFrom?.id ?? null,
    }
    const result = validateRelease(input)
    const fileError = file ? {} : { file: 'Choose a video file.' }
    if (!result.ok || !file) {
      setErrors({ ...(result.ok ? {} : result.errors), ...fileError })
      if (!file) setFormError('Choose a video file.')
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

    const toYoutube = async (update: (patch: Partial<Progress>) => void) => {
      const { uploadUrl } = await api.youtubeSession(release.id, file.size, file.type)
      update({ state: 'uploading', message: 'Uploading…' })
      const { body } = await resumableUpload(uploadUrl, file, (fraction) => update({ fraction }))
      if (!body.id) throw new Error('YouTube did not return a video id.')
      const done = await api.releaseResult(release.id, 'youtube', { remoteId: body.id, createItem })
      const remote = done.release.targets.find((t) => t.platform === 'youtube')
      update({ state: 'done', fraction: 1, url: remote?.remoteUrl, message: 'Uploaded. YouTube is processing it.' })
    }

    const toTiktok = async (update: (patch: Partial<Progress>) => void) => {
      const plan = await api.tiktokSession(release.id, file.size)
      update({ state: 'uploading', message: 'Uploading…' })
      await chunkedUpload(
        {
          ...plan,
          request: (_index, start, end) => ({
            url: `/api/releases/${release.id}/tiktok/chunk`,
            headers: {
              'content-type': file.type || 'video/mp4',
              'content-range': `bytes ${start}-${end - 1}/${file.size}`,
              'x-upload-url': plan.uploadUrl,
            },
          }),
        },
        file,
        (fraction) => update({ fraction }),
      )
      update({ message: 'TikTok is processing it…' })
      // TikTok processes the file, then puts the draft in the inbox (usually seconds).
      for (let poll = 0; poll < 40; poll++) {
        await new Promise((resolve) => setTimeout(resolve, 3000))
        const { status, failReason } = await api.tiktokStatus(release.id)
        if (status === 'FAILED') throw new Error(`TikTok: ${failReason ?? 'failed'}`)
        if (status === 'SEND_TO_USER_INBOX' || status === 'PUBLISH_COMPLETE') {
          update({ state: 'done', fraction: 1, message: 'In the TikTok inbox. Open TikTok → notifications to post it.' })
          return
        }
      }
      update({ state: 'done', fraction: 1, message: 'Uploaded; TikTok is still processing. Check the inbox in a few minutes.' })
    }

    const toInstagram = async (update: (patch: Partial<Progress>) => void) => {
      const plan = await api.instagramUpload(release.id, file.size, file.type)
      update({ state: 'uploading', message: 'Uploading…' })
      const answers = await chunkedUpload(
        {
          ...plan,
          request: (index) => ({
            url: `/api/releases/${release.id}/instagram/part?${new URLSearchParams({ key: plan.key, uploadId: plan.uploadId, part: String(index + 1) })}`,
          }),
        },
        file,
        (fraction) => update({ fraction }),
      )
      const parts = answers.map((text) => JSON.parse(text) as { partNumber: number; etag: string })
      await api.instagramContainer(release.id, { key: plan.key, uploadId: plan.uploadId, parts })
      update({ message: 'Instagram is processing it…' })
      // Instagram fetches and transcodes the video (usually under a minute), then we publish.
      for (let poll = 0; poll < 60; poll++) {
        await new Promise((resolve) => setTimeout(resolve, 5000))
        const { status, url } = await api.instagramStatus(release.id, createItem)
        if (status === 'PUBLISHED') {
          update({ state: 'done', fraction: 1, url, message: 'Published on Instagram.' })
          return
        }
      }
      throw new Error('Instagram is still processing after 5 minutes. Check the account; the Reel was not published.')
    }

    for (const target of release.targets) {
      const update = (patch: Partial<Progress>) =>
        setProgress((current) => ({ ...current, [target.platform]: { ...current[target.platform], ...patch } }))
      try {
        if (target.platform === 'youtube') await toYoutube(update)
        else if (target.platform === 'tiktok') await toTiktok(update)
        else if (target.platform === 'instagram') await toInstagram(update)
        else throw new Error('Not supported yet.')
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Upload failed.'
        update({ state: 'failed', message })
        await api.releaseResult(release.id, target.platform, { error: message }).catch(() => undefined)
      }
    }
    const latest = await api.releases().catch(() => null)
    if (latest) setHistory(latest)
    // Any platform with a public link may have created the We Sang clip.
    const itemId = latest?.find((candidate) => candidate.id === release.id)?.itemId
    if (itemId) {
      const item = (await api.items().catch(() => [])).find((candidate) => candidate.id === itemId)
      if (item) onItemCreated(item)
    }
  }

  return (
    <section className="page">
      <Form className="editor distribute" validationBehavior="aria" validationErrors={errors as Record<string, string>} onSubmit={distribute}>
        <h2>Distribute a video</h2>

        <div className="settings-field">
          <Select
            name="itemId"
            label="Start from"
            description="An existing clip: fills the form, and its links (YouTube, Suno…) go into the descriptions. New links are added to it."
            placeholder="New video"
            options={[{ id: '', label: 'New video' }, ...clips.map((clip) => ({ id: clip.id, label: clip.title }))]}
            value={startFrom?.id ?? null}
            onChange={chooseStart}
            isDisabled={isBusy}
          />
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

        <TextField name="title" label="Title" value={title} onChange={setTitle} />
        <TextField
          name="description"
          label="Description"
          description="Your text ({body} of the template in Settings). The links are added per platform: see the preview under each one."
          multiline
          value={description}
          onChange={setDescription}
        />
        <TextField name="tags" label="Tags" description="Comma separated" value={tagsText} onChange={setTagsText} />

        <fieldset className="editor-links">
          <legend>Platforms</legend>
          {errors.targets && <p className="editor-error">{errors.targets}</p>}
          {DISTRIBUTION_PLATFORMS.map((spec) => {
            const isConnected = connected.has(spec.id)
            const isOn = chosen.has(spec.id)
            const available = spec.status === 'available'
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
                    text={spec.id === 'instagram' ? instagramCaption(describeFor(spec.id), tagsText.split(',').map((tag) => tag.trim()).filter(Boolean)) : describeFor(spec.id)}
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

        {startFrom ? (
          <p className="editor-hint">New links are added to “{startFrom.title}”.</p>
        ) : (
          <Switch isSelected={createItem} onChange={setCreateItem}>
            Also create a hidden clip in We Sang
          </Switch>
        )}

        {formError && (
          <p className="editor-error" role="alert">
            {formError}
          </p>
        )}
        <div className="editor-actions">
          <Button type="submit" isDisabled={isBusy || chosen.size === 0}>
            {isBusy ? 'Distributing…' : 'Distribute'}
          </Button>
        </div>
      </Form>

      {history.length > 0 && (
        <>
          <h2 className="settings-heading">Recent</h2>
          <ul className="import-list">
            {history.map((release) => (
              <li key={release.id}>
                <span className="import-text">
                  <span className="row-title">{release.title}</span>
                  <span className="editor-hint">{new Date(release.createdAt).toLocaleString()}</span>
                </span>
                {release.targets.map((target) => (
                  <span key={target.id} className="row-badge" title={target.error ?? undefined}>
                    <BrandIcon brand={target.platform} />{' '}
                    {target.remoteUrl ? (
                      <a href={target.remoteUrl} target="_blank" rel="noreferrer">
                        {target.status}
                      </a>
                    ) : (
                      target.status
                    )}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
