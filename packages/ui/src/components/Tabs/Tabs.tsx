import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  TooltipTriggerStateContext,
  type TabListProps as AriaTabListProps,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  type TabsProps as AriaTabsProps,
} from 'react-aria-components'
import { useTooltipTriggerState, type TooltipTriggerState } from 'react-stately'
import { cx } from '../../utils/cx'
import { Tooltip } from '../Tooltip'
import './Tabs.css'

export interface TabsProps extends Omit<AriaTabsProps, 'className'> {
  className?: string
}

/**
 * Tabs: a `TabList` of `Tab`s and one `TabPanel` per tab (same `id`s). A `Tab`
 * with `href` is a link (route-driven tabs). `TabPanel shouldForceMount` keeps an
 * inactive panel mounted (hidden), so what was typed there survives a switch.
 */
export function Tabs({ className, ...props }: TabsProps) {
  return <AriaTabs {...props} className={cx('ws-tabs', className)} />
}

export interface TabListProps<T extends object> extends Omit<AriaTabListProps<T>, 'className'> {
  className?: string
}

export function TabList<T extends object>({ className, ...props }: TabListProps<T>) {
  return <AriaTabList {...props} className={cx('ws-tab-list', className)} />
}

export interface TabProps extends Omit<AriaTabProps, 'className'> {
  className?: string
  /**
   * A hint shown on hover after a pause (none while the pointer only passes over the tabs; once one shows, its
   * neighbours show at once) and on keyboard focus; Escape hides it. Visual only: the tab's accessible name still
   * comes from its content — an icon-only tab keeps its label there, in `VisuallyHidden`.
   */
  tooltip?: ReactNode
}

/** How long the pointer rests on a tab before its tooltip shows. */
const TOOLTIP_DELAY = 700

export function Tab({ className, tooltip, ...props }: TabProps) {
  if (tooltip === undefined) return <AriaTab {...props} className={cx('ws-tab', className)} />
  return <TabWithTooltip {...props} className={className} tooltip={tooltip} />
}

function TabWithTooltip({ className, tooltip, children, onHoverStart, onHoverEnd, onPressStart, ...props }: TabProps) {
  const ref = useRef<HTMLDivElement>(null)
  const state = useTooltipTriggerState({ delay: TOOLTIP_DELAY })
  // The state is a new object each render: effects read it here, so they run only when what they watch changes.
  const latest = useRef(state)
  useEffect(() => {
    latest.current = state
  })

  useEffect(() => {
    if (!state.isOpen) return
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && latest.current.close(true)
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [state.isOpen])

  return (
    <AriaTab
      {...props}
      ref={ref}
      className={cx('ws-tab', className)}
      onHoverStart={(event) => {
        state.open(false)
        onHoverStart?.(event)
      }}
      onHoverEnd={(event) => {
        state.close()
        onHoverEnd?.(event)
      }}
      onPressStart={(event) => {
        state.close(true)
        onPressStart?.(event)
      }}
    >
      {(renderProps) => (
        <>
          {typeof children === 'function' ? children(renderProps) : children}
          <FocusTooltip state={latest} isFocusVisible={renderProps.isFocusVisible} />
          <TooltipTriggerStateContext.Provider value={state}>
            <Tooltip triggerRef={ref} placement="bottom">
              {tooltip}
            </Tooltip>
          </TooltipTriggerStateContext.Provider>
        </>
      )}
    </AriaTab>
  )
}

/** Keyboard focus shows the tooltip at once; it goes with the focus. */
function FocusTooltip({ state, isFocusVisible }: { state: RefObject<TooltipTriggerState>; isFocusVisible: boolean }) {
  useEffect(() => {
    if (!isFocusVisible) return
    state.current.open(true)
    return () => state.current.close(true)
  }, [isFocusVisible, state])
  return null
}

export interface TabPanelProps extends Omit<AriaTabPanelProps, 'className'> {
  className?: string
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <AriaTabPanel {...props} className={cx('ws-tab-panel', className)} />
}
