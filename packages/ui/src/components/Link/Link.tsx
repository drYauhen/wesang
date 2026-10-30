import { Link as AriaLink, type LinkProps as AriaLinkProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Link.css'

export interface LinkProps extends Omit<AriaLinkProps, 'className'> {
  className?: string
}

/** A quiet link: looks like the text it sits in, underlined on hover. Navigates through the app's router (`RouterProvider`). */
export function Link({ className, ...props }: LinkProps) {
  return <AriaLink {...props} className={cx('ws-link', className)} />
}
