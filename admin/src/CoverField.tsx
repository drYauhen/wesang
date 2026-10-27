import { useEffect, useMemo, useState } from 'react'
import { Button, DropZone, FileTrigger } from '@wesang/ui'
import { COVER_MAX_BYTES } from '@wesang/shared'
import { api, ApiError, mediaUrl, type AdminItem } from './api'
import type { PendingMedia } from './pendingMedia'

/** A local file shown before it is uploaded. */
export function useObjectUrl(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return url
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']

interface CoverFieldProps {
  /** null: a new item — the image waits in `pending` and is uploaded right after the first save. */
  item: AdminItem | null
  /** Remote preview image of the item's link, if one can be imported. */
  previewImageUrl: string | null
  onChange: (item: AdminItem) => void
  pending?: PendingMedia
  onPendingChange?: (pending: PendingMedia) => void
}

/** Cover image: square preview (covers are square, like the release's), upload (pick or drop), import from the link, remove. */
export function CoverField({ item, previewImageUrl, onChange, pending, onPendingChange }: CoverFieldProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pendingUrl = useObjectUrl(item ? null : (pending?.cover ?? null))

  async function run(label: string, action: () => Promise<AdminItem>) {
    setBusy(label)
    setError(null)
    try {
      onChange(await action())
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : 'Something went wrong.')
    } finally {
      setBusy(null)
    }
  }

  function upload(file: File | undefined) {
    if (!file) return
    if (file.size > COVER_MAX_BYTES) return setError('Image is larger than 5 MB.')
    setError(null)
    if (!item) return pending && onPendingChange?.({ ...pending, cover: file })
    void run('Uploading…', () => api.uploadCover(item.id, file))
  }

  // A new item: its own image, else the link's preview (imported on save).
  const shown = item ? (item.thumbnailKey ? mediaUrl(item.thumbnailKey) : null) : (pendingUrl ?? previewImageUrl)

  return (
    <fieldset className="cover-field">
      <legend className="field-group-legend">Cover</legend>
      <DropZone
        className="cover-drop"
        acceptedTypes={IMAGE_TYPES}
        onDropFiles={(files) => upload(files[0])}
        aria-label="Drop a cover image"
      >
        {shown ? (
          <img className="cover-image" src={shown} alt="" />
        ) : (
          <span className="cover-empty">Drop an image here</span>
        )}
      </DropZone>

      <div className="cover-actions">
        <FileTrigger acceptedFileTypes={IMAGE_TYPES} onSelect={(files) => upload(files?.[0])}>
          <Button variant="secondary" isDisabled={busy !== null}>
            Upload image
          </Button>
        </FileTrigger>
        {item && previewImageUrl && (
          <Button
            variant="secondary"
            isDisabled={busy !== null}
            onPress={() => run('Fetching…', () => api.importCover(item.id, previewImageUrl))}
          >
            Use link preview
          </Button>
        )}
        {item?.thumbnailKey && (
          <Button variant="secondary" isDisabled={busy !== null} onPress={() => run('Removing…', () => api.deleteCover(item.id))}>
            Remove
          </Button>
        )}
        {!item && pending?.cover && (
          <Button variant="secondary" onPress={() => onPendingChange?.({ ...pending, cover: null })}>
            Remove
          </Button>
        )}
      </div>

      <p className="editor-hint" role="status">
        {busy ??
          `${item ? '' : 'Uploaded when you save. '}Shown square, centred and cropped to fill. JPEG, PNG, WebP, GIF or AVIF, up to 5 MB.`}
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
