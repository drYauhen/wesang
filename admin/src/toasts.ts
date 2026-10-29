import { ToastQueue } from '@wesang/ui'

/** The admin's pop-up messages (rendered once, in App). */
export const toasts = new ToastQueue({ maxVisibleToasts: 5 })

/** An info toast closes by itself; a warning stays until closed. */
export const INFO_TIMEOUT = 6000
