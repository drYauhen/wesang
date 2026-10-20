import { useCallback, useEffect, useState } from 'react'
import type { Item, ItemListResponse } from '../../shared/item.ts'

export type ItemsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; items: Item[] }

export function useItems(): ItemsState & { reload: () => void } {
  const [state, setState] = useState<ItemsState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/items', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<ItemListResponse>
      })
      .then((data) => setState({ status: 'ready', items: data.items }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [reloadKey])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setReloadKey((key) => key + 1)
  }, [])

  return { ...state, reload }
}
