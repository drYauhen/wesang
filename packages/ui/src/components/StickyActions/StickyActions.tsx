import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../utils/cx'
import './StickyActions.css'

export interface StickyActionsProps {
  /** The form's main actions (Save, Publish…), in their order. */
  children: ReactNode
  className?: string
}

/**
 * A form's main actions at its end that stay at hand: while the end of the form is below the window, the row floats
 * at the bottom of the window (lifted: a surface, a line, a shadow); scrolled to the end, it settles back in its place
 * and looks like a plain row. CSS `position: sticky` does the moving. It sticks 1 px past the window's edge, so while
 * it floats it is never wholly in view: that is how it knows (`data-stuck`, for its look only). Needs no ancestor with
 * `overflow` other than visible between it and the page's scrolling.
 */
export function StickyActions({ children, className }: StickyActionsProps) {
  const row = useRef<HTMLDivElement>(null)
  const [isStuck, setStuck] = useState(false)

  useEffect(() => {
    const element = row.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setStuck(entry.intersectionRatio > 0 && entry.intersectionRatio < 1 && entry.boundingClientRect.bottom > (entry.rootBounds?.bottom ?? window.innerHeight) - 1),
      { threshold: [0, 1] },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={row} className={cx('ws-sticky-actions', className)} data-stuck={isStuck || undefined}>
      {children}
    </div>
  )
}
