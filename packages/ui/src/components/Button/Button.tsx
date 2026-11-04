import { Button as AriaButton, VisuallyHidden, type ButtonProps as AriaButtonProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Button.css'

export interface ButtonProps extends Omit<AriaButtonProps, 'className'> {
  variant?: 'primary' | 'secondary'
  /**
   * The button keeps unsaved changes (Save, Save draft, Update): a dot after its text, as on a tab with unsaved
   * changes, and "(unsaved changes)" for screen readers.
   */
  isDirty?: boolean
  className?: string
}

export function Button({ variant = 'primary', isDirty = false, className, children, ...props }: ButtonProps) {
  return (
    <AriaButton {...props} className={cx('ws-button', className)} data-variant={variant} data-dirty={isDirty || undefined}>
      {(state) => (
        <>
          {typeof children === 'function' ? children(state) : children}
          {isDirty && (
            <>
              <span className="ws-button-dirty" aria-hidden="true">
                ●
              </span>
              <VisuallyHidden>(unsaved changes)</VisuallyHidden>
            </>
          )}
        </>
      )}
    </AriaButton>
  )
}
