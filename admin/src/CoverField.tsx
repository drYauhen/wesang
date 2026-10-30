import { useEffect, useMemo, useState } from 'react'
import { Button, DropZone, FileTrigger, Icon, MenuItem, Modal, MoreMenu } from '@wesang/ui'
import { COVER_MAX_BYTES } from '@wesang/shared'
import { api, ApiError, mediaUrl, type AdminItem } from './api'
import { ConfirmModal } from './ConfirmModal'
import { COVER_SIZE, shrinkCover } from './coverImage'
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

/** The stored file's weight, asked of the server (HEAD). */
function useFileSize(url: string | null) {
  const [size, setSize] = useState<{ url: string; bytes: number } | null>(null)
  useEffect(() => {
    if (!url) return
    let current = true
    fetch(url, { method: 'HEAD' })
      .then((res) => Number(res.headers.get('content-length') ?? 0))
      .then((bytes) => current && bytes > 0 && setSize({ url, bytes }))
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [url])
  return size?.url === url ? size.bytes : null
}

/** The stored cover as it is: its own size, the pixels and the weight. */
function CoverView({ url, item, onClose }: { url: string; item: AdminItem; onClose: () => void }) {
  const bytes = useFileSize(url)
  const pixels = item.thumbnailWidth && item.thumbnailHeight ? `${item.thumbnailWidth} × ${item.thumbnailHeight} px` : null
  return (
    <Modal title="Cover" size="lg" isOpen onOpenChange={(isOpen) => !isOpen && onClose()}>
      {({ close }) => (
        <div className="cover-view">
          <img className="cover-view-image" src={url} alt="" />
          <p className="editor-hint">{[pixels, bytes !== null && `${Math.round(bytes / 1024)} KB`].filter(Boolean).join(' · ')}</p>
          <div className="editor-actions cover-view-actions">
            <Button variant="secondary" onPress={close}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

/**
 * Cover image (the song's own, square like the release's in the stores): preview (click
 * opens it as stored), upload (pick or drop; brought to COVER_SIZE), import from the link, remove.
 */
export function CoverField({ item, previewImageUrl, onChange, pending, onPendingChange }: CoverFieldProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isViewing, setViewing] = useState(false)
  const [isRemoving, setRemoving] = useState(false)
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

  async function upload(picked: File | undefined) {
    if (!picked) return
    setError(null)
    const file = await shrinkCover(picked)
    if (file.size > COVER_MAX_BYTES) return setError('Image is larger than 5 MB.')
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
        onDropFiles={(files) => void upload(files[0])}
        aria-label="Drop a cover image"
      >
        {shown && item?.thumbnailKey ? (
          // A native button: the whole preview opens the stored cover.
          <button type="button" className="cover-open" onClick={() => setViewing(true)} aria-label="Open the cover as stored">
            <img className="cover-image" src={shown} alt="" />
          </button>
        ) : shown ? (
          <img className="cover-image" src={shown} alt="" />
        ) : (
          <span className="cover-empty">Drop an image here</span>
        )}
      </DropZone>

      <div className="cover-actions">
        <FileTrigger acceptedFileTypes={IMAGE_TYPES} onSelect={(files) => void upload(files?.[0])}>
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
        {(item?.thumbnailKey || (!item && pending?.cover)) && (
          <MoreMenu aria-label="Cover actions" disabledKeys={busy !== null ? ['remove'] : []} onAction={(key) => key === 'remove' && setRemoving(true)}>
            <MenuItem id="remove" textValue="Remove the cover" isDanger>
              <Icon name="trash" />
              Remove the cover…
            </MenuItem>
          </MoreMenu>
        )}
      </div>

      <p className="editor-hint" role="status">
        {busy ??
          `${item ? '' : 'Uploaded when you save. '}Square, centred and cropped to fill. Stored at most ${COVER_SIZE} px (a larger image is brought to it). JPEG, PNG, WebP, GIF or AVIF.`}
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      <ConfirmModal
        title="Remove the cover?"
        isOpen={isRemoving}
        onOpenChange={setRemoving}
        action="Remove"
        onConfirm={() => {
          if (item) void run('Removing…', () => api.deleteCover(item.id))
          else if (pending) onPendingChange?.({ ...pending, cover: null })
        }}
      >
        {item ? 'The image is deleted; the site shows the song without a cover until a new one is uploaded.' : 'The chosen image is dropped; nothing was uploaded yet.'}
      </ConfirmModal>
      {isViewing && item && shown && <CoverView url={shown} item={item} onClose={() => setViewing(false)} />}
    </fieldset>
  )
}
