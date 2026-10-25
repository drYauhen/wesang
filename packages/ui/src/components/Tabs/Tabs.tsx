import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type TabListProps as AriaTabListProps,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  type TabsProps as AriaTabsProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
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
}

export function Tab({ className, ...props }: TabProps) {
  return <AriaTab {...props} className={cx('ws-tab', className)} />
}

export interface TabPanelProps extends Omit<AriaTabPanelProps, 'className'> {
  className?: string
}

export function TabPanel({ className, ...props }: TabPanelProps) {
  return <AriaTabPanel {...props} className={cx('ws-tab-panel', className)} />
}
