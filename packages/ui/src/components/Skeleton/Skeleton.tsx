import { cx } from '../../utils/cx'
import './Skeleton.css'

export interface SkeletonProps {
  /** rect: fills its box (a picture, a card); circle: an avatar; text: one line of text, 1em high. */
  shape?: 'rect' | 'circle' | 'text'
  /** Size and place it from here (the parent's layout); a rect and a circle fill the box they are given. */
  className?: string
}

/**
 * A placeholder for content on its way: a muted block with light passing over it (a slow pulse when the user
 * asks for less motion). Decorative: tell assistive tech on the region instead (`aria-busy`, a status text).
 */
export function Skeleton({ shape = 'rect', className }: SkeletonProps) {
  return <span className={cx('ws-skeleton', className)} data-shape={shape} aria-hidden="true" />
}
