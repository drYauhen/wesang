import { Button, Modal } from '@wesang/ui'
import { dismissSessionEnded, useSessionEnded } from './session'

/**
 * Shown when a request finds the sign-in expired: the app is not broken, the session is over.
 * A new tab signs in and keeps what is not saved here; reloading this page signs in too (and asks first if
 * something is unsaved).
 */
export function SessionEndedDialog() {
  const isEnded = useSessionEnded()
  return (
    <Modal title="Your session has ended" isOpen={isEnded} onOpenChange={(isOpen) => !isOpen && dismissSessionEnded()}>
      {({ close }) => (
        <>
          <p className="confirm-text">
            The sign-in to the admin expired, so nothing reached the server. Sign in again, then repeat what you were doing.
          </p>
          <p className="editor-hint">
            Unsaved edits on this page? Sign in in a new tab, come back and repeat the action here: they stay.
          </p>
          <div className="editor-actions">
            <Button onPress={() => window.location.reload()}>Sign in again</Button>
            <Button
              variant="secondary"
              onPress={() => {
                window.open('/', '_blank', 'noopener')
                close()
              }}
            >
              Sign in in a new tab
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
