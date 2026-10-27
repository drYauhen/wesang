import { useEffect, useRef, useState } from 'react'
import { Button, DropZone, FileTrigger, Select } from '@wesang/ui'
import { formatBytes, formatSeconds, type SongVideo } from '@wesang/shared'
import { api, type AdminItem } from './api'
import type { VideoSource } from './deliver'
import { facts, fullName, problemsFor, readLocalFacts, sourceProblems } from './videoFacts'

const LOCAL = 'local'

interface VideoSourcePickerProps {
  song: AdminItem
  platform: string
  platformLabel: string
  value: VideoSource | null
  onChange: (source: VideoSource | null) => void
  isDisabled?: boolean
}

/**
 * Which video a publish sends: one of the song's videos on Google Drive (the
 * first one that fits the platform is preselected) or a file from the computer.
 */
export function VideoSourcePicker({ song, platform, platformLabel, value, onChange, isDisabled }: VideoSourcePickerProps) {
  const [videos, setVideos] = useState<SongVideo[] | null>(null)
  const [local, setLocal] = useState(false)
  const latestFile = useRef<File | null>(null)

  useEffect(() => {
    let alive = true
    api
      .songVideos(song.id)
      .then((data) => {
        if (!alive) return
        const usable = data.videos.filter((video) => !video.missing)
        setVideos(usable)
        const fits = usable.find((video) => problemsFor(video, platform).length === 0)
        if (fits) onChange({ kind: 'drive', video: fits })
        else if (usable.length === 0) setLocal(true)
      })
      .catch(() => alive && (setVideos([]), setLocal(true)))
    return () => {
      alive = false
    }
    // onChange is a state setter of the parent: stable, so this runs once per song and platform.
  }, [song.id, platform, onChange])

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
            setLocal(!video)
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
