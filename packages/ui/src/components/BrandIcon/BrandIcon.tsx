import { cx } from '../../utils/cx'
import { BRANDS, isBrandId } from './brands'
import './BrandIcon.css'

// Generic "external link" glyph for brands we have no logo for.
const FALLBACK_PATH =
  'M10.6 13.4a1 1 0 0 1 0-1.4l4.6-4.6a3 3 0 1 1 4.2 4.2l-2.3 2.3a1 1 0 1 1-1.4-1.4l2.3-2.3a1 1 0 1 0-1.4-1.4L12 13.4a1 1 0 0 1-1.4 0Zm2.8-2.8a1 1 0 0 1 0 1.4l-4.6 4.6a3 3 0 1 1-4.2-4.2l2.3-2.3a1 1 0 1 1 1.4 1.4l-2.3 2.3a1 1 0 1 0 1.4 1.4L12 10.6a1 1 0 0 1 1.4 0Z'

export interface BrandIconProps {
  /** Brand id (see `BRANDS`). Unknown ids render a neutral link glyph. */
  brand: string
  /** Use the brand colour instead of currentColor. */
  colored?: boolean
  /** Accessible name. Omit when a visible label is next to the icon (decorative). */
  label?: string
  className?: string
}

export function BrandIcon({ brand, colored = false, label, className }: BrandIconProps) {
  const icon = isBrandId(brand) ? BRANDS[brand] : null

  return (
    <svg
      viewBox="0 0 24 24"
      className={cx('ws-brand-icon', className)}
      fill={colored && icon ? `#${icon.hex}` : 'currentColor'}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={icon?.path ?? FALLBACK_PATH} />
    </svg>
  )
}
