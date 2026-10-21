import { useEffect, useMemo, useState } from 'react'
import { Button, Checkbox } from '@wesang/ui'
import type { YoutubeVideo } from '@wesang/shared'
import { api, type AdminItem } from './api'

interface ImportPageProps {
  /** Called for every item created, as soon as it exists. */
  onImported: (item: AdminItem) => void
  onClose: () => void
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; channel: string; videos: YoutubeVideo[] }

function duration(seconds: number | null) {
  if (seconds === null) return ''
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** Public videos of the configured channel; import the selected ones as hidden clips. */
export function ImportPage({ onImported, onClose }: ImportPageProps) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<string | null>(null)
  const [failures, setFailures] = useState<string[]>([])
  const [isImporting, setImporting] = useState(false)

  useEffect(() => {
    api
      .youtubeVideos()
      .then(({ channelTitle, videos }) => setLoad({ status: 'ready', channel: channelTitle, videos }))
      .catch((error: Error) => setLoad({ status: 'error', message: error.message }))
  }, [])

  const fresh = useMemo(() => (load.status === 'ready' ? load.videos.filter((video) => !video.itemId) : []), [load])
  const allSelected = fresh.length > 0 && fresh.every((video) => selected.has(video.videoId))
  const someSelected = selected.size > 0 && !allSelected

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  async function importSelected() {
    if (load.status !== 'ready') return
    const queue = load.videos.filter((video) => selected.has(video.videoId))
    setImporting(true)
    setFailures([])
    const failed: string[] = []
    let done = 0
    for (const video of queue) {
      setProgress(`Importing ${done + 1} of ${queue.length}: ${video.title}`)
      try {
        const item = await api.importYoutube(video.videoId)
        onImported(item)
        // Mark as added right away, so a second click cannot import it twice.
        setLoad((current) =>
          current.status === 'ready'
            ? { ...current, videos: current.videos.map((v) => (v.videoId === video.videoId ? { ...v, itemId: item.id } : v)) }
            : current,
        )
        toggle(video.videoId, false)
      } catch (error) {
        failed.push(`${video.title}: ${error instanceof Error ? error.message : 'failed'}`)
      }
      done++
    }
    setImporting(false)
    setFailures(failed)
    setProgress(
      `Imported ${queue.length - failed.length} of ${queue.length}. They are hidden: review them in Items and press Publish.`,
    )
  }

  return (
    <section className="page">
      <div className="page-toolbar">
        <h2 className="settings-heading">
          Import from YouTube{load.status === 'ready' && `: ${load.channel}`}
        </h2>
        <Button variant="secondary" onPress={onClose} isDisabled={isImporting}>
          Back to items
        </Button>
      </div>

      {load.status === 'loading' && <p>Loading the channel…</p>}
      {load.status === 'error' && (
        <p className="editor-error" role="alert">
          {load.message}
        </p>
      )}

      {load.status === 'ready' && (
        <>
          <div className="page-toolbar">
            <Checkbox
              isSelected={allSelected}
              isIndeterminate={someSelected}
              isDisabled={fresh.length === 0 || isImporting}
              onChange={(on) => setSelected(on ? new Set(fresh.map((video) => video.videoId)) : new Set())}
            >
              Select all new ({fresh.length} of {load.videos.length})
            </Checkbox>
            <Button isDisabled={selected.size === 0 || isImporting} onPress={importSelected}>
              Import {selected.size || ''} as hidden
            </Button>
          </div>

          {progress && (
            <p className="editor-hint" role="status">
              {progress}
            </p>
          )}
          {failures.length > 0 && (
            <ul className="editor-error" role="alert">
              {failures.map((failure) => (
                <li key={failure}>{failure}</li>
              ))}
            </ul>
          )}

          <ul className="import-list">
            {load.videos.map((video) => (
              <li key={video.videoId} data-added={video.itemId ? '' : undefined}>
                <Checkbox
                  aria-label={`Import ${video.title}`}
                  isSelected={selected.has(video.videoId)}
                  isDisabled={Boolean(video.itemId) || isImporting}
                  onChange={(on) => toggle(video.videoId, on)}
                />
                {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" loading="lazy" /> : <span className="import-thumb" />}
                <span className="import-text">
                  <span className="row-title">{video.title}</span>
                  <span className="editor-hint">
                    {[video.publishedAt, duration(video.durationSeconds)].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {video.itemId && <span className="row-badge">Added</span>}
              </li>
            ))}
          </ul>
          {load.videos.length === 0 && <p className="editor-hint">The channel has no public videos.</p>}
        </>
      )}
    </section>
  )
}
