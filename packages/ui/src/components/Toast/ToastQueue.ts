import { UNSTABLE_ToastQueue as AriaToastQueue } from 'react-aria-components'

export interface ToastContent {
  title: string
  description?: string
  /** `warning`: something to check (stays until closed by default). */
  variant?: 'info' | 'warning'
}

/** A queue of toasts: create one per app, render it with `ToastRegion`, add with `queue.add(content, { timeout })`. */
export class ToastQueue extends AriaToastQueue<ToastContent> {}
