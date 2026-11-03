import { Link as AriaLink, VisuallyHidden, type LinkProps as AriaLinkProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Link.css'

const NEW_TAB = 'opens in a new tab'

export interface LinkProps extends Omit<AriaLinkProps, 'className' | 'target' | 'rel'> {
  /**
   * `standalone` (default): a name the layout presents as a link — a list's or a row's title, a heading — looks like
   * its text, underlined on hover. `inline`: a link inside a sentence, underlined always (colour alone does not tell
   * it apart: WCAG 1.4.1) — dotted at rest, solid on hover; it wraps with the text.
   */
  variant?: 'standalone' | 'inline'
  /**
   * Another site, opened in a new tab (`target="_blank"`, `rel="noreferrer"`), and it says so: an ↗ after the text
   * and "opens in a new tab" for screen readers (added to `aria-label` when one is given). By default true for an
   * absolute http(s) `href`; the app's own pages are relative.
   */
  external?: boolean
  /** With `external`: false leaves the ↗ out (a row of brand links that are plainly other sites); the spoken cue stays. */
  externalMark?: boolean
  className?: string
}

const isOtherSite = (href: string | undefined) => typeof href === 'string' && /^https?:\/\//i.test(href)

/** A link that looks like the text it sits in (see `variant`). Navigates through the app's router (`RouterProvider`). */
export function Link({ variant = 'standalone', external, externalMark = true, className, children, ...props }: LinkProps) {
  const isExternal = external ?? isOtherSite(props.href)
  if (!isExternal) return <AriaLink {...props} className={cx('ws-link', className)} data-variant={variant}>{children}</AriaLink>
  const label = props['aria-label'] ? `${props['aria-label']} (${NEW_TAB})` : undefined
  return (
    <AriaLink {...props} aria-label={label} target="_blank" rel="noreferrer" className={cx('ws-link', className)} data-variant={variant} data-external>
      {(state) => (
        <>
          {typeof children === 'function' ? children(state) : children}
          {externalMark && (
            <span className="ws-link-external" aria-hidden="true">
              ↗
            </span>
          )}
          {!label && <VisuallyHidden> ({NEW_TAB})</VisuallyHidden>}
        </>
      )}
    </AriaLink>
  )
}
