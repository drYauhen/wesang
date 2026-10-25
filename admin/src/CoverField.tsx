import { useState } from 'react'
import { Button, DropZone, FileTrigger } from '@wesang/ui'
import { COVER_MAX_BYTES } from '@wesang/shared'
import { api, ApiError, mediaUrl, type AdminItem } from './api'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']

interface CoverFieldProps {
  item: AdminItem
  /** Remote preview image of the item's link, if one can be imported. */
  previewImageUrl: string | null
  onChange: (item: AdminItem) => void
}

/** Cover image: 3:4 preview, upload (pick or drop), import from the link, remove. */
export function CoverField({ item, previewImageUrl, onChange }: CoverFieldProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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
    void run('Uploading…', () => api.uploadCover(item.id, file))
  }

  return (
    <fieldset className="cover-field">
      <legend className="field-group-legend">Cover</legend>
      <DropZone
        className="cover-drop"
        acceptedTypes={IMAGE_TYPES}
        onDropFiles={(files) => upload(files[0])}
        aria-label="Drop a cover image"
      >
        {item.thumbnailKey ? (
          <img className="cover-image" src={mediaUrl(item.thumbnailKey)} alt="" />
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
        {previewImageUrl && (
          <Button
            variant="secondary"
            isDisabled={busy !== null}
            onPress={() => run('Fetching…', () => api.importCover(item.id, previewImageUrl))}
          >
            Use link preview
          </Button>
        )}
        {item.thumbnailKey && (
          <Button variant="secondary" isDisabled={busy !== null} onPress={() => run('Removing…', () => api.deleteCover(item.id))}>
            Remove
          </Button>
        )}
      </div>

      <p className="editor-hint" role="status">
        {busy ?? 'Shown 3:4 vertical, centred and cropped to fill. JPEG, PNG, WebP, GIF or AVIF, up to 5 MB.'}
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
