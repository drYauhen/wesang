import { useEffect, useState } from 'react'
import { Button, Checkbox, DialogTrigger, IconButton, MenuItem, Modal, MoreMenu, Tooltip, TooltipTrigger, TruncatedText } from '@wesang/ui'
import type { DriveSongFolder, DriveVideo, SongVideosResponse } from '@wesang/shared'
import { api, type AdminItem } from './api'
import { ConfirmModal } from './ConfirmModal'
import type { PendingMedia } from './pendingMedia'
import { compatibility, facts, fullName } from './videoFacts'
import { PlayVideoButton } from './VideoPlayer'

/** ⚠ with the reasons when a file does not fit some platforms (from the compatibility registry). */
export function CompatibilityMark({ video }: { video: DriveVideo }) {
  const issues = compatibility(video)
  if (issues.length === 0) return null
  return (
    <TooltipTrigger delay={200}>
      <IconButton aria-label={`Does not fit ${issues.map((issue) => issue.platform).join(', ')}`}>
        <svg className="video-warning-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </IconButton>
      <Tooltip>
        <ul className="video-issues">
          {issues.map((issue) => (
            <li key={issue.platform} className="video-issue">
              <strong>{issue.platform}:</strong> {issue.problems.join('; ')}
            </li>
          ))}
        </ul>
      </Tooltip>
    </TooltipTrigger>
  )
}


interface BindDialogProps {
  /** For the hint; a new song may have no title yet. */
  title: string
  current: SongVideosResponse
  /** Stores the binding (or, for a new song, keeps it until the first save). */
  onConfirm: (folder: { id: string; name: string }, videos: DriveVideo[]) => Promise<void>
  close: () => void
}

/**
 * Bind a folder and its files: 1) a folder of the root (when none yet or on
 * "Change folder"), 2) its videos with checkboxes — all checked when the folder
 * is new to the song, else exactly the confirmed ones — and Confirm.
 */
function BindDialog({ title, current, onConfirm, close }: BindDialogProps) {
  const [folders, setFolders] = useState<DriveSongFolder[] | null>(null)
  const [folder, setFolder] = useState<{ id: string; name: string } | null>(current.folder)
  const [videos, setVideos] = useState<DriveVideo[] | null>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setSaving] = useState(false)

  useEffect(() => {
    if (folder) return
    api
      .driveSongFolders()
      .then(setFolders)
      .catch((cause: Error) => setError(cause.message))
  }, [folder])

  useEffect(() => {
    if (!folder) return
    let alive = true
    api
      .driveFolderVideos(folder.id)
      .then((list) => {
        if (!alive) return
        setVideos(list)
        // A folder new to the song: everything checked (a convenience). The bound folder: what was confirmed.
        setChecked(
          new Set(folder.id === current.folder?.id ? current.videos.map((video) => video.fileId) : list.map((video) => video.fileId)),
        )
      })
      .catch((cause: Error) => alive && setError(cause.message))
    return () => {
      alive = false
    }
  }, [folder, current])

  async function confirm() {
    if (!folder) return
    setSaving(true)
    setError(null)
    try {
      await onConfirm(folder, (videos ?? []).filter((video) => checked.has(video.fileId)))
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not bind.')
    } finally {
      setSaving(false)
    }
  }

  const toggle = (fileId: string, on: boolean) =>
    setChecked((now) => {
      const next = new Set(now)
      if (on) next.add(fileId)
      else next.delete(fileId)
      return next
    })

  return (
    <div className="bind-dialog">
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}

      {!folder && (
        <>
          <p className="editor-hint">Choose the folder of “{title}” inside the Drive root folder.</p>
          {folders === null && !error && <p className="editor-hint">Loading the folders…</p>}
          <ul className="import-list">
            {folders?.map((candidate) => (
              <li key={candidate.id} className="import-row" data-added={candidate.itemId ? '' : undefined}>
                <span className="import-text">
                  <TruncatedText>{candidate.name}</TruncatedText>
                  {candidate.itemId && <span className="editor-hint">Bound to “{candidate.itemTitle}”</span>}
                </span>
                <Button variant="secondary" isDisabled={Boolean(candidate.itemId)} onPress={() => setFolder({ id: candidate.id, name: candidate.name })}>
                  Choose
                </Button>
              </li>
            ))}
          </ul>
          {folders?.length === 0 && <p className="editor-hint">The root folder has no folders yet.</p>}
        </>
      )}

      {folder && (
        <>
          <div className="page-toolbar">
            <p className="editor-hint">
              Folder <strong>{folder.name}</strong>: check the videos that belong to the song. Unchecked files stay in the folder and
              take no part.
            </p>
            <Button variant="secondary" onPress={() => setFolder(null)} isDisabled={isSaving}>
              Change folder
            </Button>
          </div>
          {videos === null && !error && <p className="editor-hint">Reading the folder…</p>}
          <ul className="import-list">
            {videos?.map((video) => (
              <li key={video.fileId} className="import-row">
                <Checkbox isSelected={checked.has(video.fileId)} onChange={(on) => toggle(video.fileId, on)} aria-label={`Bind ${fullName(video)}`} />
                <span className="import-text">
                  <TruncatedText>{fullName(video)}</TruncatedText>
                  <span className="editor-hint">{facts(video) || 'Drive has no details yet (still processing?)'}</span>
                </span>
                <CompatibilityMark video={video} />
              </li>
            ))}
          </ul>
          {videos?.length === 0 && <p className="editor-hint">No videos in this folder (subfolders included).</p>}
        </>
      )}

      <div className="editor-actions">
        <Button onPress={confirm} isDisabled={!folder || videos === null || isSaving}>
          {isSaving ? 'Saving…' : `Confirm${folder && videos ? ` (${checked.size} of ${videos.length})` : ''}`}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={isSaving}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** The Videos block: what is bound (or, for a new song, chosen to bind on save), and the binding dialog. */
function VideosBlock({
  title,
  data,
  error,
  song,
  onConfirm,
  onUnbind,
}: {
  title: string
  data: SongVideosResponse | null
  error: string | null
  /** The saved song (plays its videos); null for a new one. */
  song: AdminItem | null
  onConfirm: BindDialogProps['onConfirm']
  onUnbind: () => void
}) {
  const [isUnbinding, setUnbinding] = useState(false)
  return (
    <fieldset className="editor-links">
      <legend className="field-group-legend">Videos</legend>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {data === null && !error && <p className="editor-hint">Loading…</p>}
      {data && (
        <>
          <p className="editor-hint">
            {data.folder ? (
              <>
                Google Drive folder <strong>{data.folder.name}</strong> · {data.videos.length} video{data.videos.length === 1 ? '' : 's'}{' '}
                {song ? 'bound' : 'to bind when you save'}
              </>
            ) : (
              'No Google Drive folder yet. Binding is manual: choose the folder, then confirm its videos.'
            )}
          </p>
          {data.driveError && <p className="editor-error">Drive could not be read now ({data.driveError}): showing the videos as confirmed.</p>}
          {data.videos.length > 0 && (
            <ul className="import-list">
              {data.videos.map((video) => (
                <li key={video.fileId} className="import-row" data-added={video.missing ? '' : undefined}>
                  <span className="import-text">
                    <TruncatedText>{fullName(video)}</TruncatedText>
                    <span className="editor-hint">
                      {video.missing ? 'Missing on Drive: deleted or moved out of the folder' : facts(video)}
                      {video.changed && ' · replaced on Drive since it was confirmed'}
                    </span>
                  </span>
                  {!video.missing && <CompatibilityMark video={video} />}
                  {song && !video.missing && <PlayVideoButton songId={song.id} video={video} />}
                </li>
              ))}
            </ul>
          )}
          <div className="editor-actions">
            <DialogTrigger>
              <Button variant="secondary">{data.folder ? 'Edit files…' : 'Bind a Drive folder…'}</Button>
              <Modal title={`Videos of “${title}”`} size="lg">
                {({ close }) => <BindDialog title={title} current={data} onConfirm={onConfirm} close={close} />}
              </Modal>
            </DialogTrigger>
            {data.folder && (
              <MoreMenu aria-label="Videos actions" onAction={(key) => key === 'unbind' && setUnbinding(true)}>
                <MenuItem id="unbind" textValue="Unbind folder" isDanger>
                  Unbind folder…
                </MenuItem>
              </MoreMenu>
            )}
          </div>
          <ConfirmModal title="Unbind the Drive folder?" isOpen={isUnbinding} onOpenChange={setUnbinding} action="Unbind" onConfirm={onUnbind}>
            {song
              ? 'The song forgets the folder and its videos: drafts can no longer publish from them until a folder is bound again. Nothing is deleted on Google Drive or on the platforms.'
              : 'The chosen folder is dropped; nothing was bound yet.'}
          </ConfirmModal>
        </>
      )}
    </fieldset>
  )
}

interface SongVideosFieldProps {
  /** null: a new song — the binding waits in `pending` and is stored right after the first save. */
  song: AdminItem | null
  /** The title as typed (a new song's dialog names it). */
  title?: string
  pending?: PendingMedia
  onPendingChange?: (pending: PendingMedia) => void
}

/** Song editor block: the song's folder on Google Drive and its confirmed videos. */
export function SongVideosField({ song, title, pending, onPendingChange }: SongVideosFieldProps) {
  const [data, setData] = useState<SongVideosResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const songId = song?.id
  useEffect(() => {
    if (!songId) return
    let alive = true
    api
      .songVideos(songId)
      .then((loaded) => alive && setData(loaded))
      .catch((cause: Error) => alive && setError(cause.message))
    return () => {
      alive = false
    }
  }, [songId, version])

  const name = song?.title ?? (title?.trim() || 'the new song')
  if (!song) {
    const chosen = pending?.videos ?? null
    const local: SongVideosResponse = {
      folder: chosen?.folder ?? null,
      videos: (chosen?.videos ?? []).map((video) => ({ ...video, confirmedAt: '', missing: false, changed: false })),
      driveError: null,
    }
    return (
      <VideosBlock
        title={name}
        data={local}
        error={null}
        song={null}
        onConfirm={async (folder, videos) => {
          if (pending) onPendingChange?.({ ...pending, videos: { folder, fileIds: videos.map((video) => video.fileId), videos } })
        }}
        onUnbind={() => pending && onPendingChange?.({ ...pending, videos: null })}
      />
    )
  }
  return (
    <VideosBlock
      title={name}
      data={data}
      error={error}
      song={song}
      onConfirm={async (folder, videos) => {
        await api.bindSongVideos(
          song.id,
          folder.id,
          videos.map((video) => video.fileId),
        )
        setVersion((value) => value + 1)
      }}
      onUnbind={() =>
        void api
          .unbindSongVideos(song.id)
          .catch((cause: Error) => setError(cause.message))
          .then(() => setVersion((value) => value + 1))
      }
    />
  )
}
