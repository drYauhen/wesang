import type { ReactNode } from 'react'
import { IconButton } from '../IconButton'
import { cx } from '../../utils/cx'
import './Banner.css'

export interface BannerProps {
  /** The message: one line, or a short heading when `children` say more. */
  title: ReactNode
  /** More lines (a list of points, a hint). */
  children?: ReactNode
  /** `critical` marks something broken (danger colour); `warning` a nudge (the accent); `info` is quiet. */
  variant?: 'info' | 'warning' | 'critical'
  /** Given: a × in the top right corner calls it. The owner decides what closing means (hide it, for how long). */
  onClose?: () => void
  closeLabel?: string
  className?: string
}

/**
 * A strip across its container for something that stays true until acted on (unlike a toast, which reports an event
 * and goes). Announced politely to screen readers.
 */
export function Banner({ title, children, variant = 'info', onClose, closeLabel = 'Close', className }: BannerProps) {
  return (
    <div role="status" className={cx('ws-banner', className)} data-variant={variant}>
      <div className="ws-banner-content">
        <p className="ws-banner-title">{title}</p>
        {children && <div className="ws-banner-body">{children}</div>}
      </div>
      {onClose && (
        <IconButton aria-label={closeLabel} onPress={onClose} className="ws-banner-close">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </IconButton>
      )}
    </div>
  )
}
