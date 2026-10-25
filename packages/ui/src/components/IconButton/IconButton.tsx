import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './IconButton.css'

export interface IconButtonProps extends Omit<AriaButtonProps, 'className' | 'aria-label'> {
  /** Required: the button has no visible text. */
  'aria-label': string
  className?: string
}

/**
 * A round, borderless button around one icon; its background shows on hover,
 * press and focus only. The icon brings its own size (e.g. `<svg width="18" height="18">`).
 */
export function IconButton({ className, ...props }: IconButtonProps) {
  return <AriaButton {...props} className={cx('ws-icon-button', className)} />
}
