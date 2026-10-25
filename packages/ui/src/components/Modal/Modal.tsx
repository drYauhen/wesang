import { Dialog, Heading, Modal as AriaModal, ModalOverlay, type DialogProps, type ModalOverlayProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { IconButton } from '../IconButton'
import './Modal.css'

export interface ModalProps extends Omit<ModalOverlayProps, 'className' | 'children'> {
  /** Visible heading; also the dialog's accessible name. */
  title: string
  /** Content, or a function receiving `{ close }`. */
  children: DialogProps['children']
  /** md: forms (480px); lg: tables and wide content (1040px). */
  size?: 'md' | 'lg'
  className?: string
}

/**
 * Modal dialog: blocks the page behind it, traps focus, Escape (and, when
 * `isDismissable`, a click outside) closes it, and so does the × in the top
 * right corner, always there. Action buttons (Save, Cancel, Close…) go at the
 * bottom, in the content. Use inside `DialogTrigger`, or standalone with
 * `isOpen` + `onOpenChange`.
 */
export function Modal({ title, children, size = 'md', className, isDismissable = true, ...props }: ModalProps) {
  return (
    <ModalOverlay {...props} isDismissable={isDismissable} className="ws-modal-overlay">
      <AriaModal className={cx('ws-modal', className)} data-size={size}>
        <Dialog className="ws-modal-dialog">
          {(renderProps) => (
            <>
              <div className="ws-modal-header">
                <Heading slot="title" className="ws-modal-title">
                  {title}
                </Heading>
                {/* slot="close": React Aria closes the dialog on press. */}
                <IconButton slot="close" aria-label="Close" className="ws-modal-close">
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </IconButton>
              </div>
              {typeof children === 'function' ? children(renderProps) : children}
            </>
          )}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  )
}
