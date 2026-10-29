import {
  Text,
  UNSTABLE_Toast as AriaToast,
  UNSTABLE_ToastContent as AriaToastContent,
  UNSTABLE_ToastRegion as AriaToastRegion,
} from 'react-aria-components'
import { IconButton } from '../IconButton'
import type { ToastQueue } from './ToastQueue'
import './Toast.css'

export interface ToastRegionProps {
  queue: ToastQueue
}

/**
 * Where the queue's toasts show: the bottom right corner, newest on top. Each has
 * a × (closes it); a toast added with `timeout` (ms, at least 5000) closes by itself.
 * Keyboard: F6 moves focus to the region.
 */
export function ToastRegion({ queue }: ToastRegionProps) {
  return (
    <AriaToastRegion queue={queue} className="ws-toast-region">
      {({ toast }) => (
        <AriaToast toast={toast} className="ws-toast" data-variant={toast.content.variant ?? 'info'}>
          <AriaToastContent className="ws-toast-content">
            <Text slot="title" className="ws-toast-title">
              {toast.content.title}
            </Text>
            {toast.content.description && (
              <Text slot="description" className="ws-toast-description">
                {toast.content.description}
              </Text>
            )}
          </AriaToastContent>
          <IconButton slot="close" aria-label="Close" className="ws-toast-close">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </IconButton>
        </AriaToast>
      )}
    </AriaToastRegion>
  )
}
