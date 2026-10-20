import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cx } from '../../utils/cx'
import './Masonry.css'

export interface MasonryProps<T> {
  items: T[]
  getKey: (item: T) => string
  /** Width / height of an item's box. */
  getAspectRatio: (item: T) => number
  /** Renders an item; it fills its box exactly. */
  children: (item: T) => ReactNode
  /** Columns are at least this wide (px); their count follows the container width. */
  minColumnWidth?: number
  /** Never fewer columns than this, even if they get narrower than minColumnWidth. */
  minColumns?: number
  maxColumns?: number
  /** Gap between boxes (px). Default matches --ws-space-2. */
  gap?: number
  'aria-label'?: string
  className?: string
}

interface Box {
  key: string
  left: number
  top: number
  width: number
  height: number
}

/**
 * Masonry of equal-width columns; each item goes to the shortest column, so
 * the visual order is roughly row by row. Items stay in source order in the
 * DOM (keyboard and screen readers follow the data), positioned absolutely.
 */
export function Masonry<T>({
  items,
  getKey,
  getAspectRatio,
  children,
  minColumnWidth = 260,
  minColumns = 1,
  maxColumns = 6,
  gap = 8,
  className,
  ...props
}: MasonryProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    setWidth(element.getBoundingClientRect().width)
    return () => observer.disconnect()
  }, [])

  const { boxes, height } = useMemo(() => {
    if (width === 0) return { boxes: [] as Box[], height: 0 }
    const fit = Math.floor((width + gap) / (minColumnWidth + gap))
    const columns = Math.max(1, minColumns, Math.min(maxColumns, fit))
    const columnWidth = (width - gap * (columns - 1)) / columns
    const heights = new Array<number>(columns).fill(0)

    const placed = items.map((item): Box => {
      const column = heights.indexOf(Math.min(...heights))
      const boxHeight = Math.round(columnWidth / Math.max(getAspectRatio(item), 0.1))
      const box = { key: getKey(item), left: column * (columnWidth + gap), top: heights[column], width: columnWidth, height: boxHeight }
      heights[column] += boxHeight + gap
      return box
    })
    return { boxes: placed, height: Math.max(0, Math.max(...heights) - gap) }
  }, [items, getKey, getAspectRatio, width, minColumnWidth, minColumns, maxColumns, gap])

  return (
    <div {...props} ref={ref} role="list" className={cx('ws-masonry', className)} style={{ height }}>
      {boxes.map((box, index) => (
        <div
          key={box.key}
          role="listitem"
          className="ws-masonry-item"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height } satisfies CSSProperties}
        >
          {children(items[index])}
        </div>
      ))}
    </div>
  )
}
