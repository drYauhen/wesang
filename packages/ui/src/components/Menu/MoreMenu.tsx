import type { ReactNode } from 'react'
import { Popover as AriaPopover, type Key, type PopoverProps as AriaPopoverProps } from 'react-aria-components'
import { IconButton } from '../IconButton'
import { Menu, MenuTrigger } from './Menu'

export interface MoreMenuProps {
  /** Required: the button shows only "⋯" (e.g. "Song actions"). */
  'aria-label': string
  /** `MenuItem`s. */
  children: ReactNode
  onAction?: (key: Key) => void
  disabledKeys?: Iterable<Key>
  placement?: AriaPopoverProps['placement']
}

/** A round "⋯" button that opens a menu of secondary actions. */
export function MoreMenu({ children, onAction, disabledKeys, placement = 'bottom end', ...rest }: MoreMenuProps) {
  return (
    <MenuTrigger>
      <IconButton aria-label={rest['aria-label']}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" fill="currentColor" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
          <circle cx="19" cy="12" r="1.8" fill="currentColor" />
        </svg>
      </IconButton>
      <AriaPopover placement={placement} offset={4} className="ws-menu-popover">
        <Menu onAction={onAction} disabledKeys={disabledKeys}>
          {children}
        </Menu>
      </AriaPopover>
    </MenuTrigger>
  )
}
