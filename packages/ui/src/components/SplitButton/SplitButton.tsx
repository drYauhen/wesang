import type { ReactNode } from 'react'
import { Popover as AriaPopover, type Key } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Button } from '../Button'
import { LinkButton } from '../LinkButton'
import { Menu, MenuTrigger } from '../Menu'
import './SplitButton.css'

export interface SplitButtonProps {
  /** Label of the main action. */
  children: ReactNode
  /** Main action as a link (otherwise a button). */
  href?: string
  target?: string
  rel?: string
  /** Called when the main action is used, link or button. */
  onPress?: () => void
  variant?: 'primary' | 'secondary'
  /** Accessible label of the arrow button, e.g. "More platforms". */
  menuLabel: string
  /** `MenuItem`s with the alternatives. Without them only the main action renders. */
  menu?: ReactNode
  onAction?: (key: Key) => void
  className?: string
}

/** Main action plus a menu of alternatives behind an arrow. */
export function SplitButton({
  children,
  href,
  target,
  rel,
  onPress,
  variant = 'primary',
  menuLabel,
  menu,
  onAction,
  className,
}: SplitButtonProps) {
  return (
    <div className={cx('ws-split-button', className)} data-has-menu={menu ? '' : undefined}>
      {href ? (
        <LinkButton href={href} target={target} rel={rel} variant={variant} onPress={onPress}>
          {children}
        </LinkButton>
      ) : (
        <Button onPress={onPress} variant={variant}>
          {children}
        </Button>
      )}
      {menu && (
        <MenuTrigger>
          <Button variant={variant} aria-label={menuLabel} className="ws-split-button-toggle">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Button>
          <AriaPopover placement="bottom end" offset={4} className="ws-menu-popover">
            <Menu onAction={onAction}>{menu}</Menu>
          </AriaPopover>
        </MenuTrigger>
      )}
    </div>
  )
}
