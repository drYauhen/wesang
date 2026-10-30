import { useEffect, useMemo, useState } from 'react'
import { Button, LinkButton, Modal, TextField, Thumbnail, TruncatedText } from '@wesang/ui'
import { sameTitle, type AdminItem, type DriveFolderCoversResponse, type DriveSongFolder } from '@wesang/shared'
import { api, driveThumbnailUrl, smallCoverUrl, titleOf } from './api'
import { songFromFolder } from './songFromFolder'
import { INFO_TIMEOUT, toasts } from './toasts'

interface NewSongDialogProps {
  /** The songs in the app: folders already made into songs go to the bottom. */
  songs: AdminItem[]
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The song created (from a folder, or empty): the list adds it and its page opens. */
  onCreated: (song: AdminItem) => void
}

/**
 * New song: from a folder of the Drive root (the usual way — the song folder is
 * prepared first: package, videos, cover), or empty (filled by hand on its page).
 */
export function NewSongDialog({ songs, isOpen, onOpenChange, onCreated }: NewSongDialogProps) {
  return (
    <Modal title="New song" size="lg" isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => <NewSongChooser songs={songs} close={close} onCreated={onCreated} />}
    </Modal>
  )
}

/** A folder of the root, and the song it already is in the app: bound to it, or an unbound song of the same title. */
interface FolderRow {
  folder: DriveSongFolder
  /** Bound to this folder (exact: by the folder's id). */
  bound: { id: string; title: string } | null
  /** Unbound songs with the same title (a hint: songs made before binding). */
  sameName: AdminItem[]
}

function NewSongChooser({ songs, close, onCreated }: { songs: AdminItem[]; close: () => void; onCreated: NewSongDialogProps['onCreated'] }) {
  const [folders, setFolders] = useState<DriveSongFolder[] | null>(null)
  // The folders' covers come after the list (a few more Drive listings): null while on their way, 'failed' if they did not come.
  const [covers, setCovers] = useState<DriveFolderCoversResponse['covers'] | 'failed' | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What is being done now (the buttons wait). */
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [showExisting, setShowExisting] = useState(false)

  useEffect(() => {
    api
      .driveSongFolders()
      .then(setFolders)
      .catch((cause: Error) => setError(cause.message))
    api
      .driveFolderCovers()
      .then(setCovers)
      .catch(() => setCovers('failed'))
  }, [])

  async function run(label: string, create: () => Promise<AdminItem>) {
    setBusy(label)
    setError(null)
    try {
      const song = await create()
      close()
      onCreated(song)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the song.')
      setBusy(null)
    }
  }

  const fromFolder = (folder: DriveSongFolder) =>
    run(`Reading “${folder.name}”…`, async () => {
      const contents = await api.driveFolderContents(folder.id)
      if (contents.itemId) throw new Error(`This folder belongs to “${contents.itemTitle}”.`)
      setBusy(`Creating “${folder.name}”: the song, its videos, its cover…`)
      const { song, notices } = await songFromFolder(contents)
      for (const notice of notices) toasts.add(notice, notice.variant === 'warning' ? undefined : { timeout: INFO_TIMEOUT })
      return song
    })

  const empty = () =>
    run('Creating…', () => api.createItem({ kind: 'song', isPublished: false, title: '', description: null, publishedAt: null, tags: [], links: [] }))

  const rows = useMemo<FolderRow[]>(() => {
    const boundIds = new Set((folders ?? []).map((folder) => folder.itemId).filter(Boolean))
    const unbound = songs.filter((song) => song.kind === 'song' && !boundIds.has(song.id))
    return (folders ?? []).map((folder) => ({
      folder,
      bound: folder.itemId ? { id: folder.itemId, title: folder.itemTitle ?? '' } : null,
      sameName: folder.itemId ? [] : unbound.filter((song) => sameTitle(song.title, folder.name)),
    }))
  }, [folders, songs])
  const folderCover = (folder: DriveSongFolder) => {
    const cover = covers && covers !== 'failed' ? covers[folder.id] : undefined
    return { src: cover ? driveThumbnailUrl(cover) : null, isLoading: covers === null, isFailed: covers === 'failed' }
  }
  const songCover = (id: string) => {
    const song = songs.find((candidate) => candidate.id === id)
    return song ? smallCoverUrl(song) : null
  }
  const matching = rows.filter((row) => !query.trim() || row.folder.name.toLowerCase().includes(query.trim().toLowerCase()))
  // New first, the latest changed on top (the folder just prepared); the ones already in the app below, by name.
  const fresh = matching.filter((row) => !row.bound && row.sameName.length === 0).sort((a, b) => b.folder.modifiedTime.localeCompare(a.folder.modifiedTime))
  const existing = matching.filter((row) => row.bound || row.sameName.length > 0).sort((a, b) => a.folder.name.localeCompare(b.folder.name))
  // A search shows the matches among the existing ones too.
  const existingShown = showExisting || query.trim() !== ''

  return (
    <div className="new-song">
      <p className="editor-hint">
        From a song folder on Google Drive: the title, description, tags and languages from its package, all its videos, and its
        <code className="package-code">[Cover]</code> picture as the cover. The song starts hidden.
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="editor-hint" role="status">
          {busy}
        </p>
      )}
      {folders === null && !error && <p className="editor-hint">Loading the folders…</p>}
      {folders && folders.length > 0 && (
        <TextField label="Find a folder" type="search" value={query} onChange={setQuery} placeholder="Song title" />
      )}
      {folders && (
        <>
          <ul className="import-list" aria-label="Not in the app yet">
            {fresh.map(({ folder }) => (
              <li key={folder.id} className="import-row">
                <Thumbnail {...folderCover(folder)} size="lg" />
                <span className="import-text">
                  <TruncatedText>{folder.name}</TruncatedText>
                  <span className="editor-hint">Changed {new Date(folder.modifiedTime).toLocaleDateString()}</span>
                </span>
                <Button variant="secondary" isDisabled={busy !== null} onPress={() => void fromFolder(folder)}>
                  Create from folder
                </Button>
              </li>
            ))}
          </ul>
          {fresh.length === 0 && (
            <p className="editor-hint">{query.trim() ? 'No new folder by this name.' : 'Every folder is already in the app.'}</p>
          )}
          {existing.length > 0 && (
            <div className="new-song-existing">
              <Button variant="secondary" className="new-song-toggle" onPress={() => setShowExisting((now) => !now)} isDisabled={query.trim() !== ''}>
                {existingShown ? 'Hide' : 'Show'} {existing.length} already in the app
              </Button>
              {existingShown && (
                <ul className="import-list" aria-label="Already in the app">
                  {existing.map(({ folder, bound, sameName }) => (
                    <li key={folder.id} className="import-row" data-added="">
                      <Thumbnail {...(bound ? { src: songCover(bound.id) } : folderCover(folder))} size="lg" />
                      <span className="import-text">
                        <TruncatedText>{folder.name}</TruncatedText>
                        <span className="editor-hint">
                          {bound
                            ? `Bound to “${bound.title || 'Untitled song'}”`
                            : `Same title as ${sameName.map((song) => `“${titleOf(song)}”`).join(', ')} (not bound to a folder)`}
                        </span>
                      </span>
                      <LinkButton variant="secondary" href={`/items/${(bound ?? sameName[0]).id}`} onPress={close}>
                        Open song
                      </LinkButton>
                      {!bound && (
                        <Button variant="secondary" isDisabled={busy !== null} onPress={() => void fromFolder(folder)}>
                          Create anyway
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
      {folders?.length === 0 && <p className="editor-hint">The root folder has no song folders yet.</p>}
      <div className="editor-actions">
        <Button variant="secondary" isDisabled={busy !== null} onPress={() => void empty()}>
          Empty song
        </Button>
        <Button variant="secondary" isDisabled={busy !== null} onPress={close}>
          Cancel
        </Button>
        <span className="editor-hint">Empty: fill it by hand on its page (or bind its folder later).</span>
      </div>
    </div>
  )
}
