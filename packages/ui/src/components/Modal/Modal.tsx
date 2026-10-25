import { Dialog, Heading, Modal as AriaModal, ModalOverlay, type DialogProps, type ModalOverlayProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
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
 * `isDismissable`, a click outside) closes it. Use inside `DialogTrigger`, or
 * standalone with `isOpen` + `onOpenChange`.
 */
export function Modal({ title, children, size = 'md', className, isDismissable = true, ...props }: ModalProps) {
  return (
    <ModalOverlay {...props} isDismissable={isDismissable} className="ws-modal-overlay">
      <AriaModal className={cx('ws-modal', className)} data-size={size}>
        <Dialog className="ws-modal-dialog">
          {(renderProps) => (
            <>
              <Heading slot="title" className="ws-modal-title">
                {title}
              </Heading>
              {typeof children === 'function' ? children(renderProps) : children}
            </>
          )}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  )
}
