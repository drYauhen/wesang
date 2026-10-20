import type { ReactNode } from 'react'
import { Tooltip as AriaTooltip, type TooltipProps as AriaTooltipProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Tooltip.css'

export interface TooltipProps extends Omit<AriaTooltipProps, 'className' | 'children'> {
  className?: string
  children: ReactNode
}

/**
 * Non-interactive overlay. Use inside `TooltipTrigger`, or standalone with
 * `triggerRef` + `isOpen` to anchor it to any element (e.g. a point over a canvas).
 */
export function Tooltip({ className, children, offset = 8, ...props }: TooltipProps) {
  return (
    <AriaTooltip {...props} offset={offset} className={cx('ws-tooltip', className)}>
      {children}
    </AriaTooltip>
  )
}

export { TooltipTrigger, type TooltipTriggerComponentProps as TooltipTriggerProps } from 'react-aria-components'
