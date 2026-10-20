import { Dialog, Popover as AriaPopover, type DialogProps, type PopoverProps as AriaPopoverProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Popover.css'

export interface PopoverProps extends Omit<AriaPopoverProps, 'className' | 'children'> {
  className?: string
  /** Accessible name of the dialog (required unless it has a visible heading with slot="title"). */
  'aria-label'?: string
  /** Content, or a function receiving `{ close }`. */
  children: DialogProps['children']
}

/**
 * Interactive overlay (dialog semantics: focus is moved in, Escape and outside
 * clicks close it). Use inside `DialogTrigger`, or standalone with
 * `triggerRef` + `isOpen` + `onOpenChange` to anchor it to any element.
 */
export function Popover({ className, children, offset = 8, 'aria-label': ariaLabel, ...props }: PopoverProps) {
  return (
    <AriaPopover {...props} offset={offset} className={cx('ws-popover', className)}>
      <Dialog aria-label={ariaLabel} className="ws-popover-dialog">
        {children}
      </Dialog>
    </AriaPopover>
  )
}

export { DialogTrigger, type DialogTriggerProps } from 'react-aria-components'
