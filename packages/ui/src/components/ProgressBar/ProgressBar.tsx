import { Label, ProgressBar as AriaProgressBar, type ProgressBarProps as AriaProgressBarProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import '../Form/Form.css'
import './ProgressBar.css'

export interface ProgressBarProps extends Omit<AriaProgressBarProps, 'className' | 'children'> {
  label: string
  className?: string
}

/** Determinate progress (value 0–100) or indeterminate (isIndeterminate). */
export function ProgressBar({ label, className, ...props }: ProgressBarProps) {
  return (
    <AriaProgressBar {...props} className={cx('ws-progress', className)}>
      {({ percentage, valueText, isIndeterminate }) => (
        <>
          <span className="ws-progress-header">
            <Label className="ws-field-label">{label}</Label>
            {!isIndeterminate && <span className="ws-progress-value">{valueText}</span>}
          </span>
          <span className="ws-progress-track">
            <span className="ws-progress-fill" style={isIndeterminate ? undefined : { width: `${percentage}%` }} />
          </span>
        </>
      )}
    </AriaProgressBar>
  )
}
