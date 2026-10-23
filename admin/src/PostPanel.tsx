import { useEffect, useState } from 'react'
import { BrandIcon, Button, DropZone, FileTrigger, Form, MenuButton, MenuItem, ProgressBar, TextField } from '@wesang/ui'
import {
  distributionPlatform,
  instagramCaption,
  parseTags,
  renderDescription,
  validateRelease,
  type FieldErrors,
  type OptionValues,
  type Post,
  type Release,
  type SiteSettings,
} from '@wesang/shared'
import { api, ApiError, type AdminItem } from './api'
import { deliver, type Progress } from './deliver'
import { DescriptionPreview, PlatformField } from './platformFields'
import { optionDefaults, optionSummary } from './postOptions'
import { ReleaseHistory } from './ReleaseHistory'

const size = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`)
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : '')

/** Where the text of another tab comes from, for "Copy from". */
export interface TextSource {
  id: string
  label: string
  title: string
  description: string
  tags: string[]
}

interface PostPanelProps {
  song: AdminItem
  post: Post
  /** Other tabs (posts, the We Sang song) to copy text from. */
  sources: TextSource[]
  labels: Record<string, string>
  settings: SiteSettings | null
  isConnected: boolean
  onPostChange: (post: Post) => void
  onSongChange: (song: AdminItem) => void
  onRemoved: () => void
}

/**
 * One song on one platform. A draft: its own text and options, a preview,
 * the file and Publish. Sent / published: what went out, read-only where the
 * platform cannot change it any more.
 */
export function PostPanel({ song, post, sources, labels, settings, isConnected, onPostChange, onSongChange, onRemoved }: PostPanelProps) {
  const spec = distributionPlatform(post.platform)!
  const isDraft = post.status === 'draft'
  const [title, setTitle] = useState(post.title)
  const [description, setDescription] = useState(post.description)
  const [tagsText, setTagsText] = useState(post.tags.join(', '))
  const [options, setOptions] = useState<OptionValues>(() => ({ ...optionDefaults(spec), ...post.options }))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [history, setHistory] = useState<Release[]>([])
  const [historyVersion, setHistoryVersion] = useState(0)
  const [remoteUrl, setRemoteUrl] = useState('')
  const isBusy = progress?.state === 'uploading' || progress?.state === 'waiting'

  // This platform's uploads of the song; reloaded after a publish.
  useEffect(() => {
    api
      .releases(song.id)
      .then((all) => setHistory(all.filter((release) => release.targets.some((target) => target.platform === post.platform))))
      .catch(() => undefined)
  }, [song.id, post.platform, historyVersion])

  const tags = parseTags(tagsText)
  const previewText = settings
    ? renderDescription({
        template: settings.descriptionTemplate,
        linkLine: settings.descriptionLinkLine,
        title: title || song.title,
        body: description,
        links: song.links,
        labels,
        target: post.platform,
      })
    : description
  const preview = post.platform === 'instagram' ? instagramCaption(previewText, tags) : previewText

  function copyFrom(source: TextSource) {
    if (spec.text.title) setTitle(source.title)
    setDescription(source.description)
    setTagsText(source.tags.join(', '))
    setMessage(`Copied from ${source.label}. Save to keep it.`)
  }

  async function save(): Promise<Post | null> {
    setMessage(null)
    try {
      const saved = await api.savePost(song.id, post.platform, { title, description, tags, options })
      setErrors({})
      onPostChange(saved)
      return saved
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not save.')
      return null
    }
  }

  async function publish() {
    if (!file) {
      setMessage('Choose the video file for this platform.')
      return
    }
    const result = validateRelease({
      // Platforms without a title (TikTok, Instagram) still log the song's.
      title: spec.text.title ? title : song.title,
      description,
      tags,
      targets: { [post.platform]: options },
      itemId: song.id,
    })
    if (!result.ok) {
      // Keys match the field names (title, description, targets.<platform>.<field>).
      setErrors(result.errors)
      setMessage('Check the fields above.')
      return
    }
    if (!(await save())) return

    let release: Release
    try {
      release = (await api.createRelease(result.value)).release
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not start.')
      return
    }
    setProgress({ state: 'waiting', fraction: 0 })
    await deliver(release, file, (_platform, patch) => setProgress((current) => ({ ...(current ?? { state: 'waiting', fraction: 0 }), ...patch })))

    // The post (status, link) and the song (its new link) changed on the server.
    const [posts, items] = await Promise.all([api.posts(song.id).catch(() => []), api.items().catch(() => [])])
    const fresh = posts.find((candidate) => candidate.platform === post.platform)
    if (fresh) onPostChange(fresh)
    const freshSong = items.find((candidate) => candidate.id === song.id)
    if (freshSong) onSongChange(freshSong)
    setHistoryVersion((version) => version + 1)
  }

  async function saveLink() {
    try {
      onPostChange(await api.savePost(song.id, post.platform, { remoteUrl }))
      const freshSong = (await api.items().catch(() => [])).find((candidate) => candidate.id === song.id)
      if (freshSong) onSongChange(freshSong)
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setMessage(error instanceof Error ? error.message : 'Could not save the link.')
    }
  }

  async function remove() {
    try {
      await api.deletePost(song.id, post.platform)
      onRemoved()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not remove.')
    }
  }

  return (
    <Form className="editor post-panel" validationBehavior="aria" validationErrors={errors as Record<string, string>} onSubmit={(event) => event.preventDefault()}>
      <div className="post-status" data-status={post.status}>
        <BrandIcon brand={post.platform} />
        {post.status === 'published' && (
          <span>
            Published {day(post.publishedAt)}
            {post.remoteUrl && (
              <>
                {' · '}
                <a href={post.remoteUrl} target="_blank" rel="noreferrer">
                  Open on {spec.label} ↗
                </a>
              </>
            )}
          </span>
        )}
        {post.status === 'sent' && <span>Draft sent to the TikTok inbox {day(post.publishedAt)}. Post it in the app.</span>}
        {post.status === 'draft' && <span>Not published yet.</span>}
      </div>

      {!isDraft && (
        <p className="editor-hint">
          {spec.editableAfterPublish
            ? `What went out to ${spec.label}. Updating it from here comes next.`
            : `What went out to ${spec.label}. It cannot be changed there through the API.`}
        </p>
      )}

      {isDraft && sources.length > 0 && (
        <div className="editor-actions">
          <MenuButton
            label="Copy from"
            onAction={(key) => {
              const source = sources.find((candidate) => candidate.id === key)
              if (source) copyFrom(source)
            }}
          >
            {sources.map((source) => (
              <MenuItem key={source.id} id={source.id} textValue={source.label}>
                {source.id !== 'site' && <BrandIcon brand={source.id} />} {source.label}
              </MenuItem>
            ))}
          </MenuButton>
          <span className="editor-hint">Title, text and tags of another tab.</span>
        </div>
      )}

      {spec.text.title && <TextField name="title" label="Title" value={title} onChange={setTitle} isReadOnly={!isDraft} />}
      <TextField
        name="description"
        label={spec.text.body}
        description={isDraft ? 'Your text. The links of the song are added by the template (see the preview).' : undefined}
        multiline
        value={description}
        onChange={setDescription}
        isReadOnly={!isDraft}
      />
      <TextField
        name="tags"
        label="Tags"
        description={spec.text.tags === 'hashtags' ? 'Comma separated; added to the caption as #hashtags.' : 'Comma separated.'}
        value={tagsText}
        onChange={setTagsText}
        isReadOnly={!isDraft}
      />

      {spec.fields.length > 0 &&
        (isDraft ? (
          <div className="distribute-fields">
            {spec.fields.map((field) => (
              <PlatformField
                key={field.id}
                platform={post.platform}
                field={field}
                value={options[field.id] ?? null}
                onChange={(value) => setOptions((current) => ({ ...current, [field.id]: value }))}
              />
            ))}
          </div>
        ) : (
          <ul className="post-options">
            {optionSummary(spec, post.options).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ))}

      <DescriptionPreview text={preview} limit={spec.limits.description} copy={post.platform === 'tiktok'} />

      {post.status === 'sent' && (
        <div className="editor-field-with-action">
          <TextField
            name="remoteUrl"
            label={`${spec.label} link`}
            description="Posted it in the app? Paste the link: the song links to it on the site."
            placeholder="https://www.tiktok.com/@…/video/…"
            value={remoteUrl}
            onChange={setRemoteUrl}
          />
          <div className="editor-actions">
            <Button variant="secondary" isDisabled={!remoteUrl.trim()} onPress={saveLink}>
              Save link
            </Button>
          </div>
        </div>
      )}

      {isDraft && (
        <>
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
              <span className="editor-hint">The video for {spec.label}: drop it here</span>
            )}
            <FileTrigger acceptedFileTypes={['video/*']} onSelect={(files) => files?.[0] && setFile(files[0])}>
              <Button variant="secondary" isDisabled={isBusy}>
                {file ? 'Choose another file' : 'Choose a file'}
              </Button>
            </FileTrigger>
          </DropZone>
          {spec.note && <p className="editor-hint">{spec.note}</p>}
          {!isConnected && <p className="editor-error">Connect {spec.label} in Settings first.</p>}
        </>
      )}

      {progress && (
        <div className="distribute-progress" data-state={progress.state}>
          <ProgressBar
            label={progress.message ?? 'Waiting…'}
            value={Math.round(progress.fraction * 100)}
            isIndeterminate={progress.state === 'waiting'}
          />
          {progress.url && (
            <a href={progress.url} target="_blank" rel="noreferrer">
              Open on {spec.label} ↗
            </a>
          )}
        </div>
      )}

      {message && (
        <p className="editor-hint" role="status">
          {message}
        </p>
      )}

      {isDraft && (
        <div className="editor-actions">
          <Button onPress={publish} isDisabled={isBusy || !isConnected}>
            {isBusy ? 'Publishing…' : `Publish on ${spec.label}`}
          </Button>
          <Button variant="secondary" onPress={() => void save().then((saved) => saved && setMessage('Saved.'))} isDisabled={isBusy}>
            Save draft
          </Button>
          <Button variant="secondary" onPress={remove} isDisabled={isBusy}>
            Remove tab
          </Button>
        </div>
      )}

      <ReleaseHistory releases={history} />
    </Form>
  )
}
