import { Checkbox, Select, Thumbnail } from '@wesang/ui'
import { aspectLabel, sameAspect, type SongVideo } from '@wesang/shared'
import { coverThumbnail, pictureFacts } from './videoFacts'

interface VideoCoverChoiceProps {
  /** The post's video from Drive; null: none chosen, or a file from the computer (no covers). */
  video: SongVideo | null
  platformLabel: string
  /** The chosen cover's Drive file id; null: none (the platform's own frame). */
  value: string | null
  onChange: (value: string | null) => void
  isDisabled?: boolean
}

/** "The cover is 16:9, the video 9:16" when they differ; null when they match or a size is unknown. */
export function coverMismatch(video: SongVideo, coverId: string): string | null {
  const cover = video.covers.find((entry) => entry.fileId === coverId)
  if (!cover?.width || !cover.height || !video.width || !video.height || sameAspect(cover, video) !== false) return null
  return `the cover is ${aspectLabel(cover.width, cover.height)}, the video ${aspectLabel(video.width, video.height)}`
}

/**
 * A post's video cover: off by default (the platform's own frame); on, one of the chosen video's covers (bound with it on
 * the We Sang tab). A cover of other proportions than the video is said here and confirmed at publish.
 */
export function VideoCoverChoice({ video, platformLabel, value, onChange, isDisabled = false }: VideoCoverChoiceProps) {
  const covers = video?.covers.filter((cover) => !cover.missing) ?? []
  const chosen = covers.find((cover) => cover.fileId === value) ?? null
  const mismatch = video && value ? coverMismatch(video, value) : null
  const hint = !video
    ? 'A cover comes with a video from Google Drive: choose one above.'
    : covers.length === 0
      ? 'This video has no covers: bind them under it on the We Sang tab (Videos → Edit files…).'
      : `Off: ${platformLabel} uses its own frame.`

  return (
    <div className="video-cover-choice">
      <Checkbox isSelected={chosen !== null} isDisabled={isDisabled || covers.length === 0} onChange={(on) => onChange(on ? (covers[0]?.fileId ?? null) : null)}>
        Use a cover
      </Checkbox>
      {chosen === null && <p className="editor-hint">{hint}</p>}
      {chosen && (
        <div className="video-cover-picked">
          <Thumbnail src={coverThumbnail(chosen)} size="lg" />
          <Select
            label="Cover"
            options={covers.map((cover) => ({ id: cover.fileId, label: `${cover.name} · ${pictureFacts(cover)}`, icon: <Thumbnail src={coverThumbnail(cover)} size="sm" /> }))}
            value={chosen.fileId}
            onChange={onChange}
            isDisabled={isDisabled}
            className="video-cover-select"
          />
        </div>
      )}
      {mismatch && <p className="editor-error">⚠ Not the video&rsquo;s proportions: {mismatch}. Publishing asks you to confirm.</p>}
    </div>
  )
}
