import type { ReactNode } from 'react'
import { Button, Modal } from '@wesang/ui'

interface ConfirmModalProps {
  title: string
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The confirming button's label, e.g. "Delete". */
  action: string
  onConfirm: () => void
  /** What happens, in a sentence or two. */
  children: ReactNode
}

/** Asks before a dangerous action (each one lives in a ⋯ menu). Cancel is the safe default and has the focus. */
export function ConfirmModal({ title, isOpen, onOpenChange, action, onConfirm, children }: ConfirmModalProps) {
  return (
    <Modal title={title} isOpen={isOpen} onOpenChange={onOpenChange}>
      {({ close }) => (
        <>
          <p className="confirm-text">{children}</p>
          <div className="editor-actions">
            <Button
              onPress={() => {
                close()
                onConfirm()
              }}
            >
              {action}
            </Button>
            <Button variant="secondary" autoFocus onPress={close}>
              Cancel
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}
