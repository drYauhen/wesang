import type { ReactNode } from 'react'
import { Autocomplete, Popover as AriaPopover, useFilter, type Key, type PopoverProps as AriaPopoverProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Button } from '../Button'
import { SearchField } from '../SearchField'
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
  /**
   * A field at the menu's top that narrows the items as you type (by each item's `textValue`), for a long menu.
   * `filter`: whether an item's text matches what was typed; default: contains it, case and accents aside.
   */
  search?: { label: string; filter?: (textValue: string, inputValue: string) => boolean }
}

/** A button that opens a menu of actions. */
export function MenuButton({ label, children, onAction, variant = 'secondary', isDisabled, disabledKeys, placement = 'bottom start', className, popoverClassName, search, ...rest }: MenuButtonProps) {
  const { contains } = useFilter({ sensitivity: 'base' })
  const menu = (
    <Menu
      onAction={onAction}
      disabledKeys={disabledKeys}
      renderEmptyState={search ? () => <p className="ws-menu-empty">Nothing matches.</p> : undefined}
    >
      {children}
    </Menu>
  )
  return (
    <MenuTrigger>
      <Button variant={variant} isDisabled={isDisabled} aria-label={rest['aria-label']} className={className}>
        {label}
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      <AriaPopover placement={placement} offset={4} className={cx('ws-menu-popover', popoverClassName)}>
        {search ? (
          <Autocomplete filter={search.filter ?? contains}>
            <SearchField label={search.label} isLabelHidden placeholder={search.label} autoFocus className="ws-menu-search" />
            {menu}
          </Autocomplete>
        ) : (
          menu
        )}
      </AriaPopover>
    </MenuTrigger>
  )
}
