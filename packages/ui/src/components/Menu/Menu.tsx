import {
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  type MenuItemProps as AriaMenuItemProps,
  type MenuProps as AriaMenuProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Menu.css'

export interface MenuProps<T> extends Omit<AriaMenuProps<T>, 'className'> {
  className?: string
}

export function Menu<T extends object>({ className, ...props }: MenuProps<T>) {
  return <AriaMenu {...props} className={cx('ws-menu', className)} />
}

export interface MenuItemProps<T> extends Omit<AriaMenuItemProps<T>, 'className'> {
  className?: string
}

/** Pass `href` (and `target`) to make the item a link. */
export function MenuItem<T extends object>({ className, ...props }: MenuItemProps<T>) {
  return <AriaMenuItem {...props} className={cx('ws-menu-item', className)} />
}

export { MenuTrigger, type MenuTriggerProps } from 'react-aria-components'
