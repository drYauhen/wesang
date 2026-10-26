import { useState } from 'react'
import { Button, FileTrigger } from '@wesang/ui'
import { PREVIEW_VIDEO_MAX_BYTES } from '@wesang/shared'
import { api, mediaUrl, type AdminItem } from './api'
import { useObjectUrl } from './CoverField'
import type { PendingMedia } from './pendingMedia'

const VIDEO_TYPES = ['video/mp4', 'video/webm']

interface HoverPreviewFieldProps {
  /** null: a new item — frames come from the YouTube link on save, an own video waits in `pending`. */
  item: AdminItem | null
  /** A YouTube link of the item, if any: source of the default frames. */
  youtubeUrl: string | null
  onChange: (item: AdminItem) => void
  pending?: PendingMedia
  onPendingChange?: (pending: PendingMedia) => void
}

/** What plays on hover in the wall: three YouTube stills by default, an own video overrides them. */
export function HoverPreviewField({ item, youtubeUrl, onChange, pending, onPendingChange }: HoverPreviewFieldProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pendingUrl = useObjectUrl(item ? null : (pending?.previewVideo ?? null))

  async function run(label: string, action: () => Promise<AdminItem>) {
    setBusy(label)
    setError(null)
    try {
      onChange(await action())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.')
    } finally {
      setBusy(null)
    }
  }

  function upload(file: File | undefined) {
    if (!file) return
    if (file.size > PREVIEW_VIDEO_MAX_BYTES) return setError('Video is larger than 20 MB.')
    setError(null)
    if (!item) return pending && onPendingChange?.({ ...pending, previewVideo: file })
    void run('Uploading video…', () => api.uploadPreviewVideo(item.id, file))
  }

  const videoUrl = item ? (item.previewVideoKey ? mediaUrl(item.previewVideoKey) : null) : pendingUrl
  const hasVideo = Boolean(videoUrl)
  const frameKeys = item?.frameKeys ?? []

  return (
    <fieldset className="hover-field">
      <legend className="field-group-legend">Hover preview</legend>

      <section className="hover-part" data-overridden={hasVideo ? '' : undefined}>
        <h3 className="hover-part-title">Frames {hasVideo && <span className="editor-hint">(not used: the video overrides them)</span>}</h3>
        <div className="hover-frames">
          {frameKeys.length > 0 ? (
            frameKeys.map((key) => <img key={key} className="hover-frame" src={mediaUrl(key)} alt="" />)
          ) : (
            <span className="editor-hint">{!item && youtubeUrl ? 'Taken from the YouTube link when you save.' : 'No frames yet.'}</span>
          )}
        </div>
        {item && (
          <div className="cover-actions">
            <Button
              variant="secondary"
              isDisabled={!youtubeUrl || busy !== null}
              onPress={() => youtubeUrl && run('Fetching frames…', () => api.importFrames(item.id, youtubeUrl))}
            >
              {frameKeys.length > 0 ? 'Fetch again from YouTube' : 'Fetch frames from YouTube'}
            </Button>
            {frameKeys.length > 0 && (
              <Button variant="secondary" isDisabled={busy !== null} onPress={() => run('Removing…', () => api.deleteFrames(item.id))}>
                Remove frames
              </Button>
            )}
          </div>
        )}
        {!youtubeUrl && <p className="editor-hint">Add a YouTube link to take three stills from the video.</p>}
      </section>

      <section className="hover-part">
        <h3 className="hover-part-title">Own video</h3>
        {videoUrl && <video className="hover-video" src={videoUrl} muted loop autoPlay playsInline />}
        <div className="cover-actions">
          <FileTrigger acceptedFileTypes={VIDEO_TYPES} onSelect={(files) => upload(files?.[0])}>
            <Button variant="secondary" isDisabled={busy !== null}>
              {hasVideo ? 'Replace video' : 'Upload video'}
            </Button>
          </FileTrigger>
          {hasVideo && (
            <Button
              variant="secondary"
              isDisabled={busy !== null}
              onPress={() =>
                item ? run('Removing…', () => api.deletePreviewVideo(item.id)) : pending && onPendingChange?.({ ...pending, previewVideo: null })
              }
            >
              Remove video
            </Button>
          )}
        </div>
        <p className="editor-hint">
          {item ? '' : 'Uploaded when you save. '}A short muted loop (3–6 s), MP4 or WebM, up to 20 MB. Plays instead of the frames.
        </p>
      </section>

      <p className="editor-hint" role="status">
        {busy}
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}
