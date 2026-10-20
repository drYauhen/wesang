import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_VIEW, isViewId, type ViewId } from './registry'

const PARAM = 'view'

function readView(): ViewId {
  const value = new URLSearchParams(window.location.search).get(PARAM)
  return isViewId(value) ? value : DEFAULT_VIEW
}

/** Current view, kept in `?view=` so it can be shared and survives reloads. */
export function useViewParam(): [ViewId, (view: ViewId) => void] {
  const [view, setViewState] = useState(readView)

  useEffect(() => {
    const onPopState = () => setViewState(readView())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const setView = useCallback((next: ViewId) => {
    const url = new URL(window.location.href)
    if (next === DEFAULT_VIEW) url.searchParams.delete(PARAM)
    else url.searchParams.set(PARAM, next)
    window.history.pushState(null, '', url)
    setViewState(next)
  }, [])

  return [view, setView]
}
