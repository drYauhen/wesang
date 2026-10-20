import {
  ToggleButton as AriaToggleButton,
  type ToggleButtonProps as AriaToggleButtonProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import './ToggleButton.css'

export interface ToggleButtonProps extends Omit<AriaToggleButtonProps, 'className'> {
  className?: string
}

/** Standalone toggle, or an item inside `ToggleButtonGroup` (needs `id` there). */
export function ToggleButton({ className, ...props }: ToggleButtonProps) {
  return <AriaToggleButton {...props} className={cx('ws-toggle-button', className)} />
}
