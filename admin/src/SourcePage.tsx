import { useEffect, useMemo, useState } from 'react'
import { BrandIcon, Button, LinkButton, MenuButton, MenuItem, Switch, TruncatedText } from '@wesang/ui'
import { SONG_SOURCES, type SourceListResponse, type SourceVideo } from '@wesang/shared'
import { api, type AdminItem } from './api'

interface SourcePageProps {
  platform: string
  onCreated: (song: AdminItem) => void
  onClose: () => void
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; list: SourceListResponse }

function duration(seconds: number | null) {
  if (seconds === null) return ''
  const m = Math.floor(seconds / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/**
 * "New song from <platform>": the platform's own videos, the ones no song has
 * yet first and marked New. Choosing one creates the song (hidden) with all the
 * platform knows, plus its published tab.
 */
export function SourcePage({ platform, onCreated, onClose }: SourcePageProps) {
  const source = SONG_SOURCES.find((candidate) => candidate.id === platform)
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [onlyNew, setOnlyNew] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .sources(platform)
      .then((list) => setLoad({ status: 'ready', list }))
      .catch((cause: Error) => setLoad({ status: 'error', message: cause.message }))
  }, [platform])

  const videos = useMemo(() => {
    if (load.status !== 'ready') return []
    // New ones first, each group newest first (the platform's order).
    const fresh = load.list.videos.filter((video) => !video.itemId)
    const known = load.list.videos.filter((video) => video.itemId)
    return onlyNew ? fresh : [...fresh, ...known]
  }, [load, onlyNew])
  const freshCount = load.status === 'ready' ? load.list.videos.filter((video) => !video.itemId).length : 0

  /** A sent draft turned into this public video: the song's post takes its link (no new song). */
  async function attach(video: SourceVideo, postId: string) {
    const waiting = load.status === 'ready' ? load.list.waiting.find((candidate) => candidate.postId === postId) : undefined
    if (!waiting) return
    const { itemId } = waiting
    setBusy(video.remoteId)
    setError(null)
    try {
      await api.savePost(itemId, postId, { remoteUrl: video.url })
      const song = (await api.items()).find((candidate) => candidate.id === itemId)
      if (song) onCreated(song)
    } catch (cause) {
      setError(`${video.title}: ${cause instanceof Error ? cause.message : 'failed'}`)
      setBusy(null)
    }
  }

  async function create(video: SourceVideo) {
    setBusy(video.remoteId)
    setError(null)
    try {
      onCreated(await api.createFromSource(platform, video.remoteId))
    } catch (cause) {
      setError(`${video.title}: ${cause instanceof Error ? cause.message : 'failed'}`)
      setBusy(null)
    }
  }

  return (
    <section className="page">
      <div className="page-toolbar">
        <h2 className="settings-heading">
          <BrandIcon brand={platform} /> New song from {source?.label ?? platform}
          {load.status === 'ready' && load.list.accountName && `: ${load.list.accountName}`}
        </h2>
        <Button variant="secondary" onPress={onClose} isDisabled={busy !== null}>
          Back to songs
        </Button>
      </div>

      {source?.disabled && <p className="editor-error">{source.label}: {source.disabled}.</p>}
      {load.status === 'loading' && !source?.disabled && <p>Loading…</p>}
      {load.status === 'error' && !source?.disabled && (
        <p className="editor-error" role="alert">
          {load.message}
        </p>
      )}

      {load.status === 'ready' && (
        <>
          {load.list.note && <p className="editor-hint">{load.list.note}</p>}
          <div className="page-toolbar">
            <p className="editor-hint">
              {freshCount} of {load.list.videos.length} not in We Sang yet. Choose one: the song gets its title, text, date, tags
              and cover, and a published {source?.label ?? platform} tab. It starts hidden on the site.
            </p>
            <Switch isSelected={onlyNew} onChange={setOnlyNew}>
              Only new
            </Switch>
          </div>
          {error && (
            <p className="editor-error" role="alert">
              {error}
            </p>
          )}
          {load.list.waiting.length > 0 && (
            <p className="editor-hint">
              {load.list.waiting.length} song{load.list.waiting.length === 1 ? '' : 's'} sent a draft here and wait{load.list.waiting.length === 1 ? 's' : ''} for its
              video ({load.list.waiting.map((song) => song.title).join(', ')}): if a New video is that draft, use Attach to instead of Create song.
            </p>
          )}
          <ul className="import-list">
            {videos.map((video) => (
              <li key={video.remoteId} className="import-row" data-new={video.itemId ? undefined : ''} data-added={video.itemId ? '' : undefined}>
                {video.thumbnailUrl ? <img className="import-thumb" src={video.thumbnailUrl} alt="" loading="lazy" /> : <span className="import-thumb" />}
                <span className="import-text">
                  <TruncatedText>{video.title}</TruncatedText>
                  <span className="editor-hint">
                    {[video.publishedAt, duration(video.durationSeconds), video.privacy && video.privacy !== 'public' ? video.privacy : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {video.itemId ? (
                  <LinkButton variant="secondary" href={`/items/${video.itemId}/${platform}`}>
                    In We Sang ↗
                  </LinkButton>
                ) : (
                  <>
                    <span className="row-badge source-new">New</span>
                    {load.list.waiting.length > 0 && (
                      <MenuButton
                        label="Attach to"
                        aria-label={`Attach ${video.title} to a song waiting for it`}
                        isDisabled={busy !== null}
                        onAction={(key) => void attach(video, String(key))}
                      >
                        {load.list.waiting.map((song) => (
                          <MenuItem key={song.postId} id={song.postId} textValue={song.title}>
                            {song.title}
                          </MenuItem>
                        ))}
                      </MenuButton>
                    )}
                    <Button onPress={() => void create(video)} isDisabled={busy !== null}>
                      {busy === video.remoteId ? 'Creating…' : 'Create song'}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {videos.length === 0 && <p className="editor-hint">{onlyNew ? 'Every video already has a song.' : 'No videos here.'}</p>}
        </>
      )}
    </section>
  )
}
