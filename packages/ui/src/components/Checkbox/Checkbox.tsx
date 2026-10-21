import type { ReactNode } from 'react'
import { Checkbox as AriaCheckbox, type CheckboxProps as AriaCheckboxProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Checkbox.css'

export interface CheckboxProps extends Omit<AriaCheckboxProps, 'className' | 'children'> {
  /** Visible label (use aria-label when there is none). */
  children?: ReactNode
  className?: string
}

export function Checkbox({ children, className, ...props }: CheckboxProps) {
  return (
    <AriaCheckbox {...props} className={cx('ws-checkbox', className)}>
      {({ isIndeterminate }) => (
        <>
          <span className="ws-checkbox-box" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="12" height="12">
              {isIndeterminate ? (
                <path d="M4 8h8" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
              ) : (
                <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </span>
          {children}
        </>
      )}
    </AriaCheckbox>
  )
}
