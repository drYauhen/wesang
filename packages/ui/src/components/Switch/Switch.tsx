import type { ReactNode } from 'react'
import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Switch.css'

export interface SwitchProps extends Omit<AriaSwitchProps, 'className' | 'children'> {
  /** Visible label. */
  children: ReactNode
  className?: string
}

/** On / off setting that applies immediately or with the form (role="switch"). */
export function Switch({ children, className, ...props }: SwitchProps) {
  return (
    <AriaSwitch {...props} className={cx('ws-switch', className)}>
      <span className="ws-switch-track" aria-hidden="true">
        <span className="ws-switch-thumb" />
      </span>
      {children}
    </AriaSwitch>
  )
}
