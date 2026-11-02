import { useEffect, useState } from 'react'
import { Button, DialogTrigger, Form, IconButton, Modal, TextField } from '@wesang/ui'
import type { DriveStatus, SiteSettings } from '@wesang/shared'
import { api } from './api'
import { CopyButton } from './platformFields'

interface DriveBlockProps {
  settings: SiteSettings | null
  onSettingsChange: (settings: SiteSettings) => void
}

/** The root folder dialog: a folder link or id. */
function RootFolderForm({ settings, onSaved, close }: { settings: SiteSettings; onSaved: (settings: SiteSettings) => void; close: () => void }) {
  const [value, setValue] = useState(settings.driveRootFolder ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSaving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      onSaved(await api.updateSettings({ ...settings, driveRootFolder: value.trim() || null }))
      close()
    } catch (cause) {
      setErrors((cause as { fields?: Record<string, string> }).fields ?? { driveRootFolder: cause instanceof Error ? cause.message : 'Could not save.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Form
      className="platform-settings"
      validationBehavior="aria"
      validationErrors={errors}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <TextField
        name="driveRootFolder"
        label="Root folder"
        description="The folder that holds a folder per song: its link (drive.google.com/drive/folders/…) or its id. Share it with the service account (Viewer)."
        value={value}
        onChange={(next) => {
          setValue(next)
          setErrors({})
        }}
        autoFocus
      />
      <div className="editor-actions">
        <Button type="submit" isDisabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onPress={close} isDisabled={isSaving}>
          Cancel
        </Button>
      </div>
    </Form>
  )
}

/**
 * `_WeSang/songs.json`, what the app knows about every song (release, links, published texts) for the library's agents: written once a day, or now from here; only when
 * what it says changed. The one file the service account writes (Editor on it alone).
 */
function SongsRegistryRow() {
  const [state, setState] = useState<string | null>(null)
  const [isWriting, setWriting] = useState(false)

  async function write() {
    setWriting(true)
    try {
      const result = await api.writeSongsRegistry()
      setState(result.written ? `✓ Written: ${result.songs} songs.` : (result.reason ?? 'Not written.'))
    } catch (cause) {
      setState(`⚠ ${cause instanceof Error ? cause.message : 'Could not write it.'}`)
    } finally {
      setWriting(false)
    }
  }

  return (
    <div className="drive-registry">
      <span className="editor-hint">
        <code className="package-code">_WeSang/songs.json</code>: every song's release, links and published texts for the library's agents, written once a day.
      </span>
      <Button variant="secondary" onPress={() => void write()} isDisabled={isWriting}>
        {isWriting ? 'Writing…' : 'Write now'}
      </Button>
      {state && (
        <span className="editor-hint" role="status">
          {state}
        </span>
      )}
    </div>
  )
}

/** Settings → Google Drive: the songs' video source, read through a service account that sees one folder only. */
export function DriveBlock({ settings, onSettingsChange }: DriveBlockProps) {
  const [status, setStatus] = useState<DriveStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const folder = settings?.driveRootFolder ?? null

  // Again whenever the root folder changes.
  useEffect(() => {
    let current = true
    api
      .driveStatus()
      .then((loaded) => current && setStatus(loaded))
      .catch((cause: Error) => current && setError(cause.message))
    return () => {
      current = false
    }
  }, [folder])

  return (
    <>
      <div className="settings-heading-row">
        <h2 className="settings-heading">Google Drive</h2>
        {settings && (
          <DialogTrigger>
            <IconButton aria-label="Google Drive settings">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-2.5a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.3 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </IconButton>
            <Modal title="Google Drive settings">
              {({ close }) => <RootFolderForm settings={settings} onSaved={onSettingsChange} close={close} />}
            </Modal>
          </DialogTrigger>
        )}
      </div>
      <p className="editor-hint">
        Where the songs' videos live: a root folder with a folder per song. The admin reads it through a service account that
        sees this folder and nothing else of the Drive.
      </p>
      {error && (
        <p className="editor-error" role="alert">
          {error}
        </p>
      )}
      {status && (
        <div className="drive-status" data-state={status.root ? 'ok' : 'problem'} role="status">
          <span>{status.root ? `✓ ${status.root.name} · ${status.folderCount} folder${status.folderCount === 1 ? '' : 's'}` : `⚠ ${status.error}`}</span>
          {status.serviceAccountEmail && (
            <span className="drive-account">
              <span className="editor-hint">Service account: {status.serviceAccountEmail}</span>
              <CopyButton text={status.serviceAccountEmail} label="Copy" />
            </span>
          )}
        </div>
      )}
      {status?.root && <SongsRegistryRow />}
    </>
  )
}
