import { Form as AriaForm, type FormProps as AriaFormProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import './Form.css'

export interface FormProps extends Omit<AriaFormProps, 'className'> {
  className?: string
}

/**
 * Form with React Aria validation. Pass server errors as `validationErrors`
 * ({ [fieldName]: message }); fields show them by their `name`.
 */
export function Form({ className, ...props }: FormProps) {
  return <AriaForm {...props} className={cx('ws-form', className)} />
}
