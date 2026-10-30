import { useRef, useState } from 'react'
import { Button, DropZone, FileTrigger, Select } from '@wesang/ui'
import { formatBytes, formatSeconds, type SongVideo } from '@wesang/shared'
import type { VideoSource } from './deliver'
import { facts, fullName, problemsFor, readLocalFacts, sourceProblems } from './videoFacts'

const LOCAL = 'local'

interface VideoSourcePickerProps {
  platform: string
  platformLabel: string
  /** The song's usable Drive videos; null while loading. */
  videos: SongVideo[] | null
  value: VideoSource | null
  onChange: (source: VideoSource | null) => void
  isDisabled?: boolean
}

/**
 * Which video a publish sends: one of the song's videos on Google Drive (the
 * tab preselects the post's own one, or the first that fits) or a file from the computer.
 */
export function VideoSourcePicker({ platform, platformLabel, videos, value, onChange, isDisabled }: VideoSourcePickerProps) {
  const [picked, setPicked] = useState(false)
  // A local file: chosen here, or the only way when the song has no Drive videos.
  const local = value?.kind === 'file' || (picked && value === null) || videos?.length === 0
  const latestFile = useRef<File | null>(null)

  const chosen = value?.kind === 'drive' ? value.video : null
  const problems = value ? sourceProblems(value, platform) : []

  /** A local file: shown at once, its length and frame size follow once the browser has read them. */
  function chooseFile(file: File | undefined) {
    if (!file) return
    latestFile.current = file
    onChange({ kind: 'file', file })
    // Only if it is still the chosen file when the browser has read it.
    void readLocalFacts(file).then((localFacts) => latestFile.current === file && onChange({ kind: 'file', file, facts: localFacts }))
  }
  const options = [
    ...(videos ?? []).map((video) => ({
      id: video.fileId,
      label: `${fullName(video)} · ${facts(video)}${problemsFor(video, platform).length > 0 ? ' · ⚠' : ''}`,
    })),
    { id: LOCAL, label: 'A file from this computer…' },
  ]

  return (
    <div className="video-source">
      {videos === null ? (
        <p className="editor-hint">Loading the song's videos…</p>
      ) : (
        <Select
          name="videoSource"
          label={`Video for ${platformLabel}`}
          description={
            videos.length > 0
              ? 'From the song’s Google Drive folder (We Sang tab → Videos); the Worker moves it, not this computer.'
              : 'The song has no Drive videos bound (We Sang tab → Videos): choose a file from this computer.'
          }
          options={options}
          value={local ? LOCAL : (chosen?.fileId ?? null)}
          isDisabled={isDisabled}
          onChange={(id) => {
            const video = videos.find((candidate) => candidate.fileId === id)
            setPicked(!video)
            onChange(video ? { kind: 'drive', video } : null)
          }}
        />
      )}

      {problems.length > 0 && (
        <p className="editor-error" role="alert">
          ⚠ Does not fit {platformLabel}: {problems.join('; ')}. {platformLabel} will likely refuse it.
        </p>
      )}

      {local && (
        <DropZone
          className="distribute-file"
          acceptedTypes={['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-msvideo']}
          onDropFiles={(files) => chooseFile(files[0])}
          aria-label="Drop the video file"
        >
          {value?.kind === 'file' ? (
            <span>
              <strong>{value.file.name}</strong> · {formatBytes(value.file.size)}
              {value.facts && ` · ${formatSeconds(Math.round(value.facts.durationSeconds))} · ${value.facts.width}×${value.facts.height}`}
              {value.facts === null && ' · length and size unknown (the browser cannot read this format)'}
            </span>
          ) : (
            <span className="editor-hint">The video for {platformLabel}: drop it here</span>
          )}
          <FileTrigger acceptedFileTypes={['video/*']} onSelect={(files) => chooseFile(files?.[0])}>
            <Button variant="secondary" isDisabled={isDisabled}>
              {value?.kind === 'file' ? 'Choose another file' : 'Choose a file'}
            </Button>
          </FileTrigger>
        </DropZone>
      )}
    </div>
  )
}
