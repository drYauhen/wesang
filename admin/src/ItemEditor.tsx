import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BrandIcon, Button, Form, MenuItem, MoreMenu, Select, StickyActions, Switch, TextField } from '@wesang/ui'
import { folderProfile, VIDEO_LANGUAGES, validateItemInput, youtubeVideoId, type FieldErrors, type ItemInput, type ItemKind, type LinkInput, type Post } from '@wesang/shared'
import { api, ApiError, PREVIEWABLE_PLATFORMS, type AdminItem, type LinkPreview, type Platform } from './api'
import { CoverField } from './CoverField'
import { HoverPreviewField } from './HoverPreviewField'
import { PackageLoadModal } from './PackageLoad'
import { CommentsField } from './CommentsField'
import { HooksField } from './HooksField'
import { SongTagsField } from './SongTagsField'
import { tidyVideoTexts, VideoTextsField } from './VideoTextsField'
import { ReleaseField } from './ReleaseField'
import { coverIds, NO_PENDING_MEDIA, type PendingMedia } from './pendingMedia'
import { SongVideosField } from './SongVideosField'

interface ItemEditorProps {
  /** Existing item, or null to create one. */
  item: AdminItem | null
  defaultKind: ItemKind
  platforms: Platform[]
  /** Form saved (created or updated). */
  onSaved: (item: AdminItem) => void
  /** Item changed outside the form, e.g. its cover. */
  onItemChange: (item: AdminItem) => void
  onCancel: () => void
  /** Off inside the song page, whose tabs already say what this is. */
  showHeading?: boolean
  /** Told whether the form differs from the saved item (a song page marks its tab). */
  onDirtyChange?: (dirty: boolean) => void
  /** Posts the song got from here (Load from the package → its links): the song page adds them to its tabs. */
  onPostsChange?: (posts: Post[]) => void
}

const KIND_OPTIONS = [
  { id: 'song', label: 'Song' },
  { id: 'profile', label: 'Profile' },
]

function youtubeHint(preview: LinkPreview): string | null {
  if (preview.youtubeApi === 'no-key') return 'YouTube descriptions and dates need a YouTube API key (see README).'
  if (preview.youtubeApi === 'error') return 'The YouTube Data API refused the request: check YOUTUBE_API_KEY.'
  return null
}

const nothingShared = (preview: LinkPreview) => !preview.title && !preview.description && !preview.thumbnailUrl

function omit(errors: FieldErrors, fields: string[]): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([field]) => !fields.includes(field)))
}

function toDraft(item: AdminItem | null, kind: ItemKind): ItemInput {
  return item
    ? {
        kind: item.kind,
        isPublished: item.isPublished,
        title: item.title,
        description: item.description,
        publishedAt: item.publishedAt,
        tags: item.tags,
        links: item.links,
        language: item.language ?? null,
        audioLanguage: item.audioLanguage ?? null,
        isrc: item.isrc ?? null,
        upc: item.upc ?? null,
        youtubeTrack: item.youtubeTrack ?? null,
        hooks: item.hooks,
        videoTexts: item.videoTexts,
        comments: item.comments,
        profile: item.profile,
      }
    : {
        kind,
        isPublished: true,
        title: '',
        description: null,
        publishedAt: null,
        tags: [],
        links: [{ platform: '', url: '', sortOrder: null }],
        language: null,
        audioLanguage: null,
        isrc: null,
        upc: null,
        youtubeTrack: null,
        hooks: [],
        videoTexts: [],
        comments: [],
      }
}

export function ItemEditor({ item, defaultKind, platforms, onSaved, onItemChange, onCancel, showHeading = true, onDirtyChange, onPostsChange }: ItemEditorProps) {
  const [draft, setDraft] = useState(() => toDraft(item, defaultKind))

  // Links the server added meanwhile (a publish, a check that found a draft posted) go into the form too:
  // saving replaces all of a song's links, so a form holding the old list would drop them.
  const savedLinks = JSON.stringify(item?.links ?? [])
  const knownLinks = useRef(savedLinks)
  useEffect(() => {
    if (knownLinks.current === savedLinks) return
    const before = knownLinks.current
    knownLinks.current = savedLinks
    const now = JSON.parse(savedLinks) as LinkInput[]
    const known = JSON.parse(before) as LinkInput[]
    setDraft((current) => {
      // Links not touched here: simply the saved ones. Edited: the new platforms are added to the edits.
      if (JSON.stringify(current.links) === before) return { ...current, links: now }
      const added = now.filter((link) => !known.some((old) => old.platform === link.platform) && !current.links.some((mine) => mine.platform === link.platform))
      return added.length > 0 ? { ...current, links: [...current.links, ...added] } : current
    })
  }, [savedLinks])

  // Unsaved = the form fields differ from the item as saved (cover / frames save at once and do not count).
  const saved = toDraft(item, defaultKind)
  const isDirty = JSON.stringify(draft) !== JSON.stringify(saved)
  useEffect(() => {
    onDirtyChange?.(isDirty)
  }, [isDirty, onDirtyChange])
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)
  // Remote preview image found via "Fill from link"; imported after the first save of a new item.
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null)
  const [previewStatus, setPreviewStatus] = useState<string | null>(null)
  // A new item's cover, preview video and Drive videos: applied right after the first save.
  const [pending, setPending] = useState<PendingMedia>(NO_PENDING_MEDIA)
  const [isLoadingPackage, setLoadingPackage] = useState(false)

  const platformOptions = useMemo(
    () => platforms.map((p) => ({ id: p.id, label: p.label, icon: <BrandIcon brand={p.id} /> })),
    [platforms],
  )
  const previewableLink = draft.links.find((link) => PREVIEWABLE_PLATFORMS.includes(link.platform) && link.url)
  const youtubeLink = draft.links.find((link) => youtubeVideoId(link.url))

  // Editing a field clears its error; the rest stay until the next submit.
  const clearErrors = (...fields: string[]) =>
    setErrors((current) => (fields.some((field) => field in current) ? omit(current, fields) : current))

  const update = (patch: Partial<ItemInput>) => {
    setDraft((current) => ({ ...current, ...patch }))
    clearErrors(...Object.keys(patch))
  }
  const updateLink = (index: number, patch: Partial<LinkInput>) => {
    setDraft((current) => ({
      ...current,
      links: current.links.map((link, i) => (i === index ? { ...link, ...patch } : link)),
    }))
    clearErrors(...Object.keys(patch).map((field) => `links.${index}.${field}`))
  }

  /** Fills the empty fields (title, description, date) and finds a cover. */
  async function fillFromLink() {
    if (!previewableLink) return
    setPreviewStatus('Asking the platform…')
    try {
      const preview = await api.linkPreview(previewableLink.url)
      const filled: string[] = []
      const patch: Partial<ItemInput> = {}
      if (!draft.title.trim() && preview.title) {
        patch.title = preview.title
        filled.push('title')
      }
      if (!draft.description?.trim() && preview.description) {
        patch.description = preview.description
        filled.push('description')
      }
      if (!draft.publishedAt && preview.publishedAt) {
        patch.publishedAt = preview.publishedAt
        filled.push('date')
      }
      if (filled.length > 0) update(patch)
      setPreviewImageUrl(preview.thumbnailUrl)

      const cover = preview.thumbnailUrl
        ? item
          ? 'Cover preview found: use it below.'
          : 'Cover preview found: it becomes the cover when you save.'
        : 'No cover preview for this link.'
      setPreviewStatus(
        nothingShared(preview)
          ? 'The platform shared no details for this link (TikTok no longer does).'
          : [filled.length > 0 ? `Filled ${filled.join(', ')}.` : 'No empty fields to fill.', cover, youtubeHint(preview)]
              .filter(Boolean)
              .join(' '),
      )
    } catch (error) {
      setPreviewStatus(error instanceof Error ? error.message : 'Could not read the link.')
    }
  }

  const [descriptionStatus, setDescriptionStatus] = useState<string | null>(null)
  const [titleStatus, setTitleStatus] = useState<string | null>(null)

  /** Replaces the title with the link's one. */
  async function fetchTitle() {
    if (!previewableLink) return
    setTitleStatus('Asking the platform…')
    try {
      const preview = await api.linkPreview(previewableLink.url)
      if (preview.title) {
        update({ title: preview.title })
        setTitleStatus('Title taken from the link. Save to keep it.')
      } else {
        setTitleStatus(nothingShared(preview) ? 'The platform shared no details for this link (TikTok no longer does).' : 'This link has no title.')
      }
    } catch (error) {
      setTitleStatus(error instanceof Error ? error.message : 'Could not read the link.')
    }
  }

  /** Replaces the description with the link's one. */
  async function fetchDescription() {
    if (!previewableLink) return
    setDescriptionStatus('Asking the platform…')
    try {
      const preview = await api.linkPreview(previewableLink.url)
      if (preview.description) {
        update({ description: preview.description })
        setDescriptionStatus(`Description taken from ${previewableLink.url}. Save to keep it.`)
      } else {
        setDescriptionStatus(
          youtubeHint(preview) ??
            (nothingShared(preview) ? 'The platform shared no details for this link (TikTok no longer does).' : 'This link has no description.'),
        )
      }
    } catch (error) {
      setDescriptionStatus(error instanceof Error ? error.message : 'Could not read the link.')
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const input = { ...draft, ...(draft.videoTexts ? { videoTexts: tidyVideoTexts(draft.videoTexts) } : {}) }
    const result = validateItemInput(input)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      let saved = item ? await api.updateItem(item.id, result.value) : await api.createItem(result.value)
      // A new item gets what was chosen before it had an id (its own cover over the link's preview), and any
      // item with a YouTube link but no frames gets its hover frames; failures here are not fatal.
      if (!item) {
        const created = saved
        if (pending.cover) saved = await api.uploadCover(saved.id, pending.cover).catch(() => created)
        else if (previewImageUrl) saved = await api.importCover(saved.id, previewImageUrl).catch(() => created)
        const withCover = saved
        if (pending.previewVideo) saved = await api.uploadPreviewVideo(saved.id, pending.previewVideo).catch(() => withCover)
        if (pending.videos && saved.kind === 'song') {
          await api.bindSongVideos(saved.id, pending.videos.folder.id, pending.videos.fileIds, coverIds(pending.videos.covers)).catch(() => undefined)
        }
      }
      if (youtubeLink && saved.frameKeys.length === 0) {
        saved = await api.importFrames(saved.id, youtubeLink.url).catch(() => saved)
      }
      onSaved(saved)
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) setErrors(error.fields)
      else setFormError(error instanceof Error ? error.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Form
      className="editor"
      // One set of rules: the shared validation, not native browser checks.
      validationBehavior="aria"
      validationErrors={errors as Record<string, string>}
      onSubmit={onSubmit}
      aria-label={item ? `Edit ${item.title}` : 'New item'}
    >
      {showHeading && (
        <h2 className="editor-heading">
          {item ? 'Edit' : 'New'} {draft.kind}
        </h2>
      )}

      {item?.kind === 'song' && (
        // The song's secondary actions; more will come here.
        <div className="editor-more">
          <MoreMenu aria-label="Song actions" onAction={(key) => key === 'load-package' && setLoadingPackage(true)}>
            <MenuItem id="load-package" textValue="Load from the package">
              Load from the package…
            </MenuItem>
          </MoreMenu>
          <PackageLoadModal
            isOpen={isLoadingPackage}
            onOpenChange={setLoadingPackage}
            songId={item.id}
            current={{
              title: draft.title,
              description: draft.description,
              tags: draft.tags,
              language: draft.language ?? null,
              audioLanguage: draft.audioLanguage ?? null,
              hooks: draft.hooks ?? [],
              videoTexts: draft.videoTexts ?? [],
              comments: draft.comments ?? [],
              profile: draft.profile ?? null,
            }}
            onFill={(fields) => {
              update({ title: fields.title, description: fields.description, tags: fields.tags, language: fields.language, audioLanguage: fields.audioLanguage, hooks: fields.hooks, videoTexts: fields.videoTexts, comments: fields.comments, profile: fields.profile })
            }}
            onLinksApplied={(posts) => onPostsChange?.(posts)}
          />
        </div>
      )}

      <div className="editor-title-row">
        <TextField name="title" label="Title" value={draft.title} onChange={(title) => update({ title })} autoFocus />
        <Button variant="secondary" isDisabled={!previewableLink} onPress={fetchTitle} className="editor-inline-action">
          Fetch from link
        </Button>
        <Select
          name="kind"
          label="Type"
          options={KIND_OPTIONS}
          value={draft.kind}
          onChange={(kind) => update({ kind: kind as ItemKind })}
        />
        {titleStatus && (
          <p className="editor-hint editor-title-status" role="status">
            {titleStatus}
          </p>
        )}
      </div>
      {draft.kind === 'song' && (
        <p className="editor-hint">
          Profile: {folderProfile(draft.profile)?.name ?? draft.profile} — what the folder is (its package’s song.profile; the registry: docs/profiles.md).
        </p>
      )}

      <Switch isSelected={draft.isPublished} onChange={(isPublished) => update({ isPublished })}>
        Published on the site
      </Switch>

      <div className="editor-field-with-action">
        <TextField
          name="description"
          label="Description"
          multiline
          value={draft.description ?? ''}
          onChange={(description) => update({ description })}
        />
        <div className="editor-actions">
          <Button variant="secondary" isDisabled={!previewableLink} onPress={fetchDescription}>
            Fetch from link
          </Button>
          <span className="editor-hint" role="status">
            {descriptionStatus ?? (previewableLink ? 'Replaces the text with the link’s description.' : 'Add a YouTube, TikTok or Vimeo link first.')}
          </span>
        </div>
      </div>

      <div className="editor-row">
        <TextField
          name="publishedAt"
          label="Published"
          type="date"
          value={draft.publishedAt ?? ''}
          onChange={(publishedAt) => update({ publishedAt })}
        />
      </div>

      <SongTagsField
        value={draft.tags}
        errorMessage={errors.tags}
        onChange={(tags) => {
          update({ tags })
          clearErrors('tags')
        }}
      />

      {draft.kind === 'song' && (
        <div className="editor-row">
          <Select
            name="language"
            label="Language"
            description="Of the title and text. Platforms take it where they have such a field (YouTube)."
            options={VIDEO_LANGUAGES}
            value={draft.language ?? ''}
            onChange={(language) => update({ language: language || null })}
          />
          <Select
            name="audioLanguage"
            label="Audio language"
            description="What is sung; Not set = the same as the text."
            options={VIDEO_LANGUAGES}
            value={draft.audioLanguage ?? ''}
            onChange={(audioLanguage) => update({ audioLanguage: audioLanguage || null })}
          />
        </div>
      )}

      {draft.kind === 'song' && (
        <HooksField
          hooks={draft.hooks ?? []}
          onChange={(hooks) => setDraft((current) => ({ ...current, hooks }))}
          onRowsChange={() => setErrors((current) => omit(current, Object.keys(current).filter((field) => field.startsWith('hooks'))))}
        />
      )}

      {draft.kind === 'song' && (
        <CommentsField
          comments={draft.comments ?? []}
          onChange={(comments) => setDraft((current) => ({ ...current, comments }))}
          onRowsChange={() => setErrors((current) => omit(current, Object.keys(current).filter((field) => field.startsWith('comments'))))}
        />
      )}

      {draft.kind === 'song' && (
        <VideoTextsField
          texts={draft.videoTexts ?? []}
          onChange={(videoTexts) => setDraft((current) => ({ ...current, videoTexts }))}
          errors={errors}
          onRowsChange={() => setErrors((current) => omit(current, Object.keys(current).filter((field) => field.startsWith('videoTexts'))))}
        />
      )}

      {draft.kind === 'song' && (
        <ReleaseField
          item={item}
          isrc={draft.isrc ?? null}
          upc={draft.upc ?? null}
          youtubeTrack={draft.youtubeTrack ?? null}
          onChange={(patch) => {
            update(patch)
            clearErrors(...Object.keys(patch))
          }}
          onItemChange={onItemChange}
        />
      )}

      <fieldset className="editor-links">
        <legend className="field-group-legend">Links</legend>
        <p className="editor-hint">Order on the site follows the global platform priority.</p>
        {draft.links.map((link, index) => (
          <div className="editor-link" key={index}>
            <Select
              name={`links.${index}.platform`}
              label="Platform"
              options={platformOptions}
              value={link.platform || null}
              onChange={(platform) => updateLink(index, { platform })}
            />
            <TextField
              name={`links.${index}.url`}
              label="URL"
              type="url"
              placeholder="https://"
              value={link.url}
              onChange={(url) => updateLink(index, { url })}
            />
            <Button
              variant="secondary"
              aria-label={`Remove link ${index + 1}`}
              onPress={() => {
                update({ links: draft.links.filter((_, i) => i !== index) })
                // Indexes shift: link errors no longer point at the right rows.
                setErrors((current) => omit(current, Object.keys(current).filter((field) => field.startsWith('links.'))))
              }}
            >
              Remove
            </Button>
          </div>
        ))}
        <div className="editor-actions">
          <Button
            variant="secondary"
            onPress={() => update({ links: [...draft.links, { platform: '', url: '', sortOrder: null }] })}
          >
            Add link
          </Button>
          <Button variant="secondary" isDisabled={!previewableLink} onPress={fillFromLink}>
            Fill from link
          </Button>
        </div>
        <p className="editor-hint" role="status">
          {previewStatus ?? 'Fill from link: empty title, description and date, plus the cover, from the first YouTube, TikTok or Vimeo link.'}
        </p>
      </fieldset>

      {/* The same blocks for a new item: what is chosen waits and is applied right after the first save. */}
      <CoverField item={item} previewImageUrl={previewImageUrl} onChange={onItemChange} pending={pending} onPendingChange={setPending} />
      <HoverPreviewField item={item} youtubeUrl={youtubeLink?.url ?? null} onChange={onItemChange} pending={pending} onPendingChange={setPending} />
      {draft.kind === 'song' && <SongVideosField song={item} title={draft.title} pending={pending} onPendingChange={setPending} />}

      {formError && (
        <p className="editor-error" role="alert">
          {formError}
        </p>
      )}

      <StickyActions>
        <Button type="submit" isDisabled={isSaving} isDirty={isDirty && !isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onPress={onCancel}>
          {item ? 'Close' : 'Cancel'}
        </Button>
      </StickyActions>
    </Form>
  )
}
