import { useEffect, type RefObject } from 'react'

// Safari has no requestIdleCallback (TypeScript's DOM types assume it does).
const idle = (callback: () => void) =>
  typeof globalThis.requestIdleCallback === 'function'
    ? globalThis.requestIdleCallback(callback, { timeout: 1500 })
    : globalThis.setTimeout(callback, 200)

/**
 * Warms the browser cache with `urls` once `ref` comes near the viewport, so
 * hover previews start without waiting for the network. Media URLs are
 * immutable and cached for a year, so this costs one download per image.
 */
export function usePrefetchWhenVisible(ref: RefObject<Element | null>, urls: string[]) {
  const key = urls.join('|')

  useEffect(() => {
    const element = ref.current
    if (!element || !key) return
    const list = key.split('|')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        idle(() => {
          for (const url of list) {
            const image = new Image()
            image.decoding = 'async'
            image.src = url
          }
        })
      },
      { rootMargin: '300px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, key])
}
