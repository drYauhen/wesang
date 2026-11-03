import { Link as AriaLink, type LinkProps as AriaLinkProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Link.css'

export interface LinkProps extends Omit<AriaLinkProps, 'className'> {
  /**
   * `standalone` (default): a name the layout presents as a link — a list's or a row's title, a heading — looks like
   * its text, underlined on hover. `inline`: a link inside a sentence, underlined always (colour alone does not tell
   * it apart: WCAG 1.4.1) — dotted at rest, solid on hover; it wraps with the text.
   */
  variant?: 'standalone' | 'inline'
  className?: string
}

/** A link that looks like the text it sits in (see `variant`). Navigates through the app's router (`RouterProvider`). */
export function Link({ variant = 'standalone', className, ...props }: LinkProps) {
  return <AriaLink {...props} className={cx('ws-link', className)} data-variant={variant} />
}
