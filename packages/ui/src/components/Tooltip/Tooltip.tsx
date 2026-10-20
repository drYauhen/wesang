import { useContext, useMemo, type ContextType, type ReactNode } from 'react'
import {
  Tooltip as AriaTooltip,
  TooltipTriggerStateContext,
  type TooltipProps as AriaTooltipProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Tooltip.css'

type TooltipTriggerState = NonNullable<ContextType<typeof TooltipTriggerStateContext>>

export interface TooltipProps extends Omit<AriaTooltipProps, 'className' | 'children'> {
  className?: string
  children: ReactNode
}

/**
 * Non-interactive overlay. Use inside `TooltipTrigger`, or standalone with
 * `triggerRef` + `isOpen` to anchor it to any element (e.g. a point over a canvas).
 */
export function Tooltip({ className, children, offset = 8, ...props }: TooltipProps) {
  const contextState = useContext(TooltipTriggerStateContext)
  const { isOpen, onOpenChange } = props

  // React Aria's Tooltip reads its open state from TooltipTriggerStateContext
  // even when controlled, so standalone use needs a context of its own.
  const standaloneState = useMemo<TooltipTriggerState>(
    () => ({
      isOpen: Boolean(isOpen),
      shouldSkipAnimation: false,
      open: () => onOpenChange?.(true),
      close: () => onOpenChange?.(false),
    }),
    [isOpen, onOpenChange],
  )

  const tooltip = (
    <AriaTooltip {...props} offset={offset} className={cx('ws-tooltip', className)}>
      {children}
    </AriaTooltip>
  )

  if (contextState || isOpen === undefined) return tooltip
  return <TooltipTriggerStateContext.Provider value={standaloneState}>{tooltip}</TooltipTriggerStateContext.Provider>
}

export { TooltipTrigger, type TooltipTriggerComponentProps as TooltipTriggerProps } from 'react-aria-components'
