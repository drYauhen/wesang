import { useState } from 'react'
import { cx } from '../../utils/cx'
import { Icon } from '../Icon'
import type { IconName } from '../Icon/icons'
import { Skeleton } from '../Skeleton'
import './Thumbnail.css'

export interface ThumbnailProps {
  /** The image (best a small copy made for it); null = there is none (the empty sign). */
  src: string | null
  /** The data saying which image it is is still on its way (src not known yet): a skeleton. */
  isLoading?: boolean
  /** The data saying which image it is could not be had: the error sign, as for a file that did not load. */
  isFailed?: boolean
  /** sm 24 px (menus), md 32 px (list rows), lg 48 px. */
  size?: 'sm' | 'md' | 'lg'
  /** Accessible name. Omit when the title is next to it (decorative). */
  alt?: string
  /** The sign shown when there is no image. */
  emptyIcon?: IconName
  /** Said on hover when the image did not load. */
  errorLabel?: string
  className?: string
}

/**
 * A small square picture before a title (a song's cover, an avatar), cropped to fill, loaded lazily. Its state is
 * `data-state`: loading (the data or the file on its way — a skeleton), loaded (the picture fades in), empty (no
 * picture — a quiet sign) or error (the file did not load — a crossed-out picture).
 */
export function Thumbnail({ src, isLoading = false, isFailed = false, size = 'md', alt = '', emptyIcon = 'image', errorLabel = 'Couldn’t load the picture', className }: ThumbnailProps) {
  // What the file did, for the src it was asked for (a new src starts loading again).
  const [file, setFile] = useState<{ src: string; ok: boolean } | null>(null)
  const state = isLoading ? 'loading' : isFailed ? 'error' : !src ? 'empty' : file?.src !== src ? 'loading' : file.ok ? 'loaded' : 'error'

  return (
    <span
      className={cx('ws-thumbnail', className)}
      data-size={size}
      data-state={state}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      title={state === 'error' ? errorLabel : undefined}
    >
      {state === 'loading' && <Skeleton className="ws-thumbnail-skeleton" />}
      {state === 'empty' && <Icon name={emptyIcon} className="ws-thumbnail-icon" />}
      {state === 'error' && <Icon name="image-off" className="ws-thumbnail-icon" />}
      {src && state !== 'error' && !isLoading && (
        <img
          key={src}
          className="ws-thumbnail-image"
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          // A cached image may be complete before the handlers see it.
          ref={(image) => {
            if (image?.complete && image.naturalWidth > 0 && file?.src !== src) setFile({ src, ok: true })
          }}
          onLoad={() => setFile({ src, ok: true })}
          onError={() => setFile({ src, ok: false })}
        />
      )}
    </span>
  )
}
