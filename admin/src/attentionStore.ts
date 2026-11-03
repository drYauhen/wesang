import { useEffect, useSyncExternalStore } from 'react'
import type { AttentionNotice } from '@wesang/shared'
import { api } from './api'

// One copy of the Attention notices for the whole admin: the bar at the top and a song's own lines read the same, so
// asking again from one place (a song saved, its stores checked) updates both at once.

let notices: AttentionNotice[] | null = null
let asked = 0
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

/** Asks the server again; the latest answer wins. What cannot be computed is just not shown. */
export function reloadAttention(): void {
  const mine = ++asked
  api
    .attention()
    .then((response) => {
      if (mine !== asked) return
      notices = response.notices
      emit()
    })
    .catch(() => undefined)
}

/** Takes an answer the server already gave (Known, don't show answers with the notices left). */
export function setAttention(next: AttentionNotice[]): void {
  asked++
  notices = next
  emit()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The notices (null until the first answer); `reloadOn` asks again whenever one of its values changes. */
export function useAttention(reloadOn: unknown[]): AttentionNotice[] | null {
  const current = useSyncExternalStore(subscribe, () => notices)
  // The caller says when to ask again.
  useEffect(reloadAttention, reloadOn)
  return current
}
