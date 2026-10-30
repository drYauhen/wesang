import {
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  MenuSection as AriaMenuSection,
  Separator,
  type MenuItemProps as AriaMenuItemProps,
  type MenuProps as AriaMenuProps,
  type MenuSectionProps as AriaMenuSectionProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Icon } from '../Icon'
import './Menu.css'

export interface MenuProps<T> extends Omit<AriaMenuProps<T>, 'className'> {
  className?: string
}

export function Menu<T extends object>({ className, ...props }: MenuProps<T>) {
  return <AriaMenu {...props} className={cx('ws-menu', className)} />
}

export interface MenuItemProps<T> extends Omit<AriaMenuItemProps<T>, 'className'> {
  /** A destructive action (delete, remove…): drawn in the danger colour. */
  isDanger?: boolean
  className?: string
}

/**
 * Pass `href` (and `target`) to make the item a link. In a section (or menu) with a `selectionMode`
 * it is a toggle: a check mark shows when it is on.
 */
export function MenuItem<T extends object>({ className, isDanger, children, ...props }: MenuItemProps<T>) {
  return (
    <AriaMenuItem {...props} className={cx('ws-menu-item', className)} data-danger={isDanger || undefined}>
      {(values) => (
        <>
          {values.selectionMode !== 'none' && (
            <span className="ws-menu-check" data-selected={values.isSelected || undefined}>
              <Icon name="check" />
            </span>
          )}
          {typeof children === 'function' ? children(values) : children}
        </>
      )}
    </AriaMenuItem>
  )
}

export interface MenuSectionProps<T> extends Omit<AriaMenuSectionProps<T>, 'className'> {
  className?: string
}

/** A group of items; with `selectionMode` its items are toggles (`selectedKeys`, `onSelectionChange`), apart from the menu's actions. */
export function MenuSection<T extends object>({ className, ...props }: MenuSectionProps<T>) {
  return <AriaMenuSection {...props} className={cx('ws-menu-section', className)} />
}

/** A line between groups of items. */
export function MenuSeparator() {
  return <Separator className="ws-menu-separator" />
}

export { MenuTrigger, type MenuTriggerProps } from 'react-aria-components'
