import { cx } from '../../utils/cx'
import './Thumbnail.css'

export interface ThumbnailProps {
  /** The image (best a small copy made for it); null shows an empty square of the same size. */
  src: string | null
  /** sm 24 px (menus), md 32 px (list rows), lg 48 px. */
  size?: 'sm' | 'md' | 'lg'
  /** Accessible name. Omit when the title is next to it (decorative). */
  alt?: string
  className?: string
}

/** A small square picture before a title (a song's cover, an avatar): cropped to fill, loaded lazily. */
export function Thumbnail({ src, size = 'md', alt = '', className }: ThumbnailProps) {
  if (!src) return <span className={cx('ws-thumbnail', className)} data-size={size} aria-hidden="true" />
  return <img className={cx('ws-thumbnail', className)} data-size={size} src={src} alt={alt} loading="lazy" decoding="async" />
}
