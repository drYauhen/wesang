import { useState } from 'react'
import { Button, DialogTrigger, IconButton, LinkButton, Modal } from '@wesang/ui'
import type { SongVideo } from '@wesang/shared'
import { facts, fullName } from './videoFacts'

const driveLink = (fileId: string) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`

/** The player: the original file, streamed by the Worker from Drive in byte ranges. */
function Player({ songId, video, close }: { songId: string; video: SongVideo; close: () => void }) {
  const [cannotPlay, setCannotPlay] = useState(false)
  return (
    <div className="video-player">
      <p className="editor-hint">{facts(video)}</p>
      {cannotPlay ? (
        <p className="editor-error" role="alert">
          This browser cannot play this file (its format or codec, e.g. HEVC in a .mov). Open it in Google Drive instead.
        </p>
      ) : (
        <video
          className="video-player-media"
          src={`/api/items/${songId}/videos/${encodeURIComponent(video.fileId)}/stream`}
          controls
          autoPlay
          playsInline
          preload="metadata"
          onError={() => setCannotPlay(true)}
        />
      )}
      <div className="editor-actions">
        <LinkButton variant="secondary" href={driveLink(video.fileId)} target="_blank" rel="noreferrer">
          Open in Google Drive ↗
        </LinkButton>
        <Button variant="secondary" onPress={close}>
          Close
        </Button>
      </div>
    </div>
  )
}

/** ▶ on a song's video: watch it in a modal without leaving the admin. */
export function PlayVideoButton({ songId, video }: { songId: string; video: SongVideo }) {
  return (
    <DialogTrigger>
      <IconButton aria-label={`Play ${fullName(video)}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor" />
        </svg>
      </IconButton>
      <Modal title={fullName(video)} size="lg">
        {({ close }) => <Player songId={songId} video={video} close={close} />}
      </Modal>
    </DialogTrigger>
  )
}
