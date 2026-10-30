import { useSyncExternalStore } from 'react'

// The Cloudflare Access session can end while the admin is open. Our requests say they are not a page load
// (X-Requested-With), so Access answers 401 instead of a redirect to its login page (which fetch can only
// report as a network error); our Worker answers 401 to a missing or bad token too. Any 401 = sign in again.

/** Headers every request to our API carries. */
export const API_HEADERS = { 'x-requested-with': 'XMLHttpRequest' }

let ended = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Called on a 401 (or a redirect) from our API: the whole app shows it once. */
export function sessionEnded() {
  if (ended) return
  ended = true
  notify()
}

/** The message was closed: the next failing request shows it again. */
export function dismissSessionEnded() {
  ended = false
  notify()
}

/** A response that means the session is over: 401, or a redirect (to the login page) we never send ourselves. */
export const isSessionEnd = (status: number, type?: ResponseType) => status === 401 || type === 'opaqueredirect'

export function useSessionEnded() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => ended,
  )
}
