import { useEffect, useState } from 'react'
import { Button, Modal } from '@wesang/ui'
import type { AdminItem, DriveSongFolder } from '@wesang/shared'
import { api } from './api'
import { songFromFolder } from './songFromFolder'
import { INFO_TIMEOUT, toasts } from './toasts'

interface NewSongDialogProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The song created (from a folder, or empty): the list adds it and its page opens. */
  onCreated: (song: AdminItem) => void
}

/**
 * New song: from a folder of the Drive root (the usual way — the song folder is
 * prepared first: package, videos, cover), or empty (filled by hand on its page).
 */
export function NewSongDialog({ isOpen, onOpenChange, onCreated }: NewSongDialogProps) {
  return (
    <Modal title="New song" size="lg" isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => <NewSongChooser close={close} onCreated={onCreated} />}
    </Modal>
  )
}

function NewSongChooser({ close, onCreated }: { close: () => void; onCreated: NewSongDialogProps['onCreated'] }) {
  const [folders, setFolders] = useState<DriveSongFolder[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What is being done now (the buttons wait). */
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    api
      .driveSongFolders()
      .then(setFolders)
      .catch((cause: Error) => setError(cause.message))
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

  const free = folders?.filter((folder) => !folder.itemId) ?? []
  const taken = folders?.filter((folder) => folder.itemId) ?? []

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
      {folders && (
        <ul className="import-list" aria-label="Song folders">
          {free.map((folder) => (
            <li key={folder.id} className="import-row">
              <span className="import-text">
                <span className="row-title">{folder.name}</span>
              </span>
              <Button variant="secondary" isDisabled={busy !== null} onPress={() => void fromFolder(folder)}>
                Create from folder
              </Button>
            </li>
          ))}
          {taken.map((folder) => (
            <li key={folder.id} className="import-row" data-added="">
              <span className="import-text">
                <span className="row-title">{folder.name}</span>
                <span className="editor-hint">Song “{folder.itemTitle}”</span>
              </span>
            </li>
          ))}
        </ul>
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
