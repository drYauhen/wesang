import { useEffect, useState } from 'react'
import { Button, Link, Select, TruncatedText, type SelectOption } from '@wesang/ui'
import { PLAYLIST_ROLES, type PlaylistPreview, type PlaylistRole, type PlaylistStatusResponse, type PlaylistWant, type SiteSettings } from '@wesang/shared'
import { api } from './api'
import { reloadAttention } from './attentionStore'

interface PlaylistsBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

const NONE = 'none'

/** A role not chosen yet: the channel's playlist whose name says it is the one. */
const SUGGEST: Record<PlaylistRole, RegExp> = { musicVideos: /music videos/i, discography: /discography|all songs/i }

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Songs and their videos, each a link to the song: what a playlist lacks or would get. */
function WantList({ wants, note }: { wants: Array<PlaylistWant & { playlist?: string; reason?: string | null }>; note?: (want: PlaylistWant & { playlist?: string; reason?: string | null }) => string }) {
  return (
    <ul className="playlist-gaps">
      {wants.map((want) => (
        <li key={`${want.role}/${want.videoId}`} className="playlist-gap">
          <Link href={`/items/${want.songId}`} className="playlist-gap-song">
            <TruncatedText>{want.title}</TruncatedText>
          </Link>
          <span className="editor-hint">
            {want.role === 'discography' ? 'Art Track' : 'Video'} youtu.be/{want.videoId}
            {note ? note(want) : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** One role: its playlist; a new choice (or one suggested by name) is read first and saved only by Use this playlist. */
function RoleField({
  role,
  settings,
  options,
  status,
  isBusy,
  onUse,
}: {
  role: (typeof PLAYLIST_ROLES)[number]
  settings: SiteSettings
  options: SelectOption[] | null
  status: PlaylistStatusResponse | null
  isBusy: boolean
  onUse: (role: PlaylistRole, id: string | null) => Promise<void>
}) {
  const saved = settings.youtubePlaylists[role.id]
  const [pending, setPending] = useState<string | null>(null)
  // The answer for a playlist id: an earlier answer for another one is never shown.
  const [answer, setAnswer] = useState<{ id: string; preview?: PlaylistPreview; error?: string } | null>(null)
  // A suggestion cancelled is not proposed again (until the page is opened again).
  const [declined, setDeclined] = useState(false)

  // Not chosen yet: the playlist named for the role is proposed (read, never saved by itself).
  const suggested = !saved && !pending && !declined ? (options?.find((option) => SUGGEST[role.id].test(option.label))?.id ?? null) : null
  const active = pending ?? suggested
  const preview = answer?.id === active ? answer.preview : undefined
  const error = answer?.id === active ? answer.error : undefined

  useEffect(() => {
    if (!active) return
    let current = true
    api
      .previewPlaylist(role.id, active)
      .then((loaded) => current && setAnswer({ id: active, preview: loaded }))
      .catch((cause: Error) => current && setAnswer({ id: active, error: cause.message }))
    return () => {
      current = false
    }
  }, [active, role.id])

  const list = options ?? []
  const shown = active ?? saved ?? NONE
  // A playlist chosen before and no longer on the channel (or not loaded yet) still shows as chosen.
  const all = [
    { id: NONE, label: 'None' },
    ...list,
    ...(saved && !list.some((option) => option.id === saved) ? [{ id: saved, label: status?.state?.playlists[role.id]?.title ?? (options ? 'A playlist not found on the channel' : 'Loading…') }] : []),
  ]
  const synced = status?.state?.playlists[role.id]

  return (
    <div className="settings-field">
      <Select
        label={role.label}
        description={role.description}
        options={all}
        value={shown}
        onChange={(id) => {
          setDeclined(true)
          if (id === (saved ?? NONE)) setPending(null)
          // Turning a role off writes nothing on YouTube: at once.
          else if (id === NONE) void onUse(role.id, null).then(() => setPending(null))
          else setPending(id)
        }}
        isDisabled={isBusy || options === null}
      />
      {!active && synced && synced.id === saved && <p className="editor-hint">{synced.error ?? `${synced.videoIds.length} videos in “${synced.title}”.`}</p>}
      {active && (
        <div className="playlist-preview" role="status">
          {error ? (
            <p className="editor-error">{error}</p>
          ) : !preview ? (
            <p className="editor-hint">{suggested ? 'Found by its name; reading it…' : 'Reading the playlist…'}</p>
          ) : (
            <>
              <p className="editor-hint">
                {suggested ? 'Found by its name. ' : ''}“{preview.title}” holds {preview.videos} videos; {preview.belonging} belong there by the songs.{' '}
                {preview.wouldAdd.length === 0 ? 'Nothing to add: they are all there.' : `Using it adds ${preview.wouldAdd.length}:`}
              </p>
              {preview.wouldAdd.length > 0 && <WantList wants={preview.wouldAdd} />}
            </>
          )}
          <div className="editor-actions">
            <Button
              onPress={() => void onUse(role.id, active).then(() => setPending(null))}
              isDisabled={isBusy || !preview}
            >
              {preview?.wouldAdd.length ? `Use this playlist and add ${preview.wouldAdd.length}` : 'Use this playlist'}
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                setDeclined(true)
                setPending(null)
              }}
              isDisabled={isBusy}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Settings → YouTube playlists: a playlist of the channel per role; the app adds what belongs there and is missing
 * (docs/publishing.md → YouTube playlists). The last sync, its gaps, and Sync now.
 */
export function PlaylistsBlock({ settings, onSettingsChange }: PlaylistsBlockProps) {
  const [options, setOptions] = useState<SelectOption[] | null>(null)
  const [optionsError, setOptionsError] = useState<string | null>(null)
  const [status, setStatus] = useState<PlaylistStatusResponse | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    api
      .youtubePlaylists()
      .then((loaded) => current && setOptions(loaded))
      .catch((cause: Error) => current && setOptionsError(cause.message))
    api
      .playlistStatus()
      .then((loaded) => current && setStatus(loaded))
      .catch((cause: Error) => current && setError(cause.message))
    return () => {
      current = false
    }
  }, [])

  async function use(role: PlaylistRole, id: string | null) {
    if (!settings) return
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      onSettingsChange(await api.updateSettings({ ...settings, youtubePlaylists: { ...settings.youtubePlaylists, [role]: id } }))
      // The chosen playlist is filled at once (the preview showed what).
      await sync()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  async function sync() {
    setBusy(true)
    setError(null)
    setMessage('Syncing…')
    try {
      const { result, ...next } = await api.syncPlaylists()
      setStatus(next)
      setMessage(
        result.error
          ? null
          : `Added ${result.added}${result.failed ? `, ${result.failed} refused` : ''}${result.left ? `, ${result.left} left for the next run` : ''}.`,
      )
      if (result.error) setError(result.error)
      reloadAttention()
    } catch (cause) {
      setMessage(null)
      setError(cause instanceof Error ? cause.message : 'Could not sync.')
    } finally {
      setBusy(false)
    }
  }

  const chosen = settings ? PLAYLIST_ROLES.some((role) => settings.youtubePlaylists[role.id]) : false

  return (
    <>
      <div className="settings-heading-row">
        <h2 className="settings-heading">YouTube playlists</h2>
        {chosen && (
          <Button variant="secondary" onPress={() => void sync()} isDisabled={isBusy}>
            Sync now
          </Button>
        )}
      </div>
      <p className="editor-hint">
        The app adds what belongs in each playlist and is missing: after a statistics run, when an Art Track is found, when a YouTube post is checked, and once a day.
        It never removes a video or changes the order: sort each playlist in YouTube Studio. A playlist is read first and used only when you say so.
      </p>
      {optionsError && <p className="editor-hint">{optionsError}</p>}
      {settings && PLAYLIST_ROLES.map((role) => <RoleField key={role.id} role={role} settings={settings} options={options} status={status} isBusy={isBusy} onUse={use} />)}
      {status?.state && <p className="editor-hint">Last sync: {when(status.state.syncedAt)}.</p>}
      {status && status.gaps.length > 0 && (
        <WantList wants={status.gaps} note={(gap) => ` not in “${gap.playlist}”: ${gap.reason ?? 'waits for the next run.'}`} />
      )}
      {message && (
        <p className="editor-hint" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
