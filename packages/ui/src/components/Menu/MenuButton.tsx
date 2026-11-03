import type { ReactNode } from 'react'
import { Popover as AriaPopover, type Key, type PopoverProps as AriaPopoverProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Button } from '../Button'
import { Menu, MenuTrigger } from './Menu'

export interface MenuButtonProps {
  /** Button content; a chevron is added. */
  label: ReactNode
  /** `MenuItem`s. */
  children: ReactNode
  onAction?: (key: Key) => void
  variant?: 'primary' | 'secondary'
  isDisabled?: boolean
  disabledKeys?: Iterable<Key>
  placement?: AriaPopoverProps['placement']
  'aria-label'?: string
  /** On the button (e.g. to make it look like a heading). */
  className?: string
  /** On the menu's popover (e.g. a wider menu for long rows). */
  popoverClassName?: string
}

/** A button that opens a menu of actions. */
export function MenuButton({ label, children, onAction, variant = 'secondary', isDisabled, disabledKeys, placement = 'bottom start', className, popoverClassName, ...rest }: MenuButtonProps) {
  return (
    <MenuTrigger>
      <Button variant={variant} isDisabled={isDisabled} aria-label={rest['aria-label']} className={className}>
        {label}
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      <AriaPopover placement={placement} offset={4} className={cx('ws-menu-popover', popoverClassName)}>
        <Menu onAction={onAction} disabledKeys={disabledKeys}>
          {children}
        </Menu>
      </AriaPopover>
    </MenuTrigger>
  )
}
