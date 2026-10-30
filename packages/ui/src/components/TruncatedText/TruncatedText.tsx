import type { PointerEvent } from 'react'
import { cx } from '../../utils/cx'
import './TruncatedText.css'

/** The end is kept in two steps of this many characters (12, then 6, then none — by the container's width). */
const STEP = 6
/** Shorter texts are not split (a plain ellipsis at the end, if ever). */
const SPLIT_FROM = 16

export interface TruncatedTextProps {
  children: string
  /**
   * Keep the end visible when the text does not fit: `Promise Me…Teaser v2)`. How much of it stays (12, 6 or no
   * characters) follows the nearest container's width (`container-type: inline-size`). false: a plain ellipsis at the end.
   */
  keepEnd?: boolean
  className?: string
}

/** On hover, the full text as a tooltip — only when something is cut. */
function titleWhenCut(event: PointerEvent<HTMLElement>, text: string) {
  const root = event.currentTarget
  const head = root.firstElementChild
  if (head && head.scrollWidth > head.clientWidth + 1) root.title = text
  else root.removeAttribute('title')
}

/**
 * One line of dynamic text (a title, a file name) that never widens its row: the beginning gives way with "…",
 * the end stays. Pure CSS (container queries choose what the tail keeps), no measuring.
 */
export function TruncatedText({ children, keepEnd = true, className }: TruncatedTextProps) {
  // By code points, so an emoji is never cut in two.
  const chars = Array.from(children)
  if (!keepEnd || chars.length < SPLIT_FROM) {
    return (
      <span className={cx('ws-truncate', className)} onPointerEnter={(event) => titleWhenCut(event, children)}>
        <span className="ws-truncate-head">{children}</span>
      </span>
    )
  }
  const start = chars.slice(0, -2 * STEP).join('')
  const far = chars.slice(-2 * STEP, -STEP).join('')
  const near = chars.slice(-STEP).join('')
  // far and near are written twice; CSS shows each once (see TruncatedText.css).
  return (
    <span className={cx('ws-truncate', className)} onPointerEnter={(event) => titleWhenCut(event, children)}>
      <span className="ws-truncate-head">
        {start}
        <span className="ws-truncate-far" data-in="head">
          {far}
        </span>
        <span className="ws-truncate-near" data-in="head">
          {near}
        </span>
      </span>
      <span className="ws-truncate-tail">
        <span className="ws-truncate-far" data-in="tail">
          {far}
        </span>
        <span className="ws-truncate-near" data-in="tail">
          {near}
        </span>
      </span>
    </span>
  )
}
