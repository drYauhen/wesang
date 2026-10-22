import { useSyncExternalStore } from 'react'

// Top-level admin sections as paths, so a reload or a shared link keeps the
// section and Back / Forward work. The Worker serves index.html for any path
// (single-page-application fallback).

export type Page = 'items' | 'distribute' | 'settings'

const PATHS: Record<Page, string> = { items: '/', distribute: '/distribute', settings: '/settings' }

function pageOf(pathname: string): Page {
  const path = pathname.replace(/\/+$/, '') || '/'
  return (Object.keys(PATHS) as Page[]).find((page) => PATHS[page] === path) ?? 'items'
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

export function navigate(page: Page) {
  if (pageOf(window.location.pathname) === page) return
  window.history.pushState(null, '', PATHS[page])
  for (const listener of listeners) listener()
}

export function usePage(): Page {
  return useSyncExternalStore(subscribe, () => pageOf(window.location.pathname))
}
