import {
  ToggleButtonGroup as AriaToggleButtonGroup,
  type ToggleButtonGroupProps as AriaToggleButtonGroupProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './ToggleButtonGroup.css'

export interface ToggleButtonGroupProps extends Omit<AriaToggleButtonGroupProps, 'className'> {
  className?: string
}

/** Segmented control. Children are `ToggleButton`s with an `id`. */
export function ToggleButtonGroup({ className, ...props }: ToggleButtonGroupProps) {
  return <AriaToggleButtonGroup {...props} className={cx('ws-toggle-group', className)} />
}
