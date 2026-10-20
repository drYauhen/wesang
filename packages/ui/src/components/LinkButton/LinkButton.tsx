import { Link as AriaLink, type LinkProps as AriaLinkProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import '../Button/Button.css'

export interface LinkButtonProps extends Omit<AriaLinkProps, 'className'> {
  variant?: 'primary' | 'secondary'
  className?: string
}

/** A link (navigates) styled like `Button` (acts). */
export function LinkButton({ variant = 'primary', className, ...props }: LinkButtonProps) {
  return <AriaLink {...props} className={cx('ws-button', className)} data-variant={variant} />
}
