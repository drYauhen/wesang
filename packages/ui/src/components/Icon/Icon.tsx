import { cx } from '../../utils/cx'
import { ICONS, type IconName } from './icons'
import './Icon.css'

export interface IconProps {
  name: IconName
  /** Accessible name. Omit when a visible label is next to the icon (decorative). */
  label?: string
  className?: string
}

/** A small UI glyph, 1em, in the text colour. Brand logos are `BrandIcon`. */
export function Icon({ name, label, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx('ws-icon', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {label && <title>{label}</title>}
      <path d={ICONS[name]} />
    </svg>
  )
}
