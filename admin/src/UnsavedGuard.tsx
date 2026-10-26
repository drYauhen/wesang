import { useEffect } from 'react'
import { useBlocker, type Location } from 'react-router'
import { Button, Modal } from '@wesang/ui'

interface UnsavedGuardProps {
  /** Read when a navigation is checked: what is unsaved now (tab names, or one name); empty = nothing. */
  unsaved: () => string[]
  /** What is being left, for the question ("“Mr. Handyman”"). */
  subject: string
  /** Navigations that do not leave (e.g. another tab of the same song). */
  stays?: (next: Location) => boolean
}

/**
 * Leaving with unsaved edits asks first: another page or item in the admin (a
 * dialog: Stay / Leave without saving), and closing or reloading the browser tab
 * (the browser's own question).
 */
export function UnsavedGuard({ unsaved, subject, stays }: UnsavedGuardProps) {
  const blocker = useBlocker(({ nextLocation }) => unsaved().length > 0 && !(stays?.(nextLocation) ?? false))
  const isDirty = unsaved().length > 0

  useEffect(() => {
    if (!isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  return (
    <Modal
      title="Unsaved changes"
      isOpen={blocker.state === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.()
      }}
    >
      <p className="confirm-text">
        Not saved yet: {unsaved().join(', ')}. Leave {subject} anyway? The changes are lost.
      </p>
      <div className="editor-actions">
        <Button variant="secondary" onPress={() => blocker.reset?.()}>
          Stay
        </Button>
        <Button onPress={() => blocker.proceed?.()}>Leave without saving</Button>
      </div>
    </Modal>
  )
}
