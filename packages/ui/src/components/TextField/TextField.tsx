import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import '../Form/Form.css'

export interface TextFieldProps extends Omit<AriaTextFieldProps, 'className'> {
  label: string
  description?: string
  placeholder?: string
  /** Render a resizable textarea. */
  multiline?: boolean
  className?: string
}

export function TextField({ label, description, placeholder, multiline = false, className, ...props }: TextFieldProps) {
  return (
    <AriaTextField {...props} className={cx('ws-field', className)}>
      <Label className="ws-field-label">{label}</Label>
      {multiline ? (
        <TextArea className="ws-field-control ws-field-control-multiline" placeholder={placeholder} />
      ) : (
        <Input className="ws-field-control" placeholder={placeholder} />
      )}
      {description && (
        <Text slot="description" className="ws-field-description">
          {description}
        </Text>
      )}
      <FieldError className="ws-field-error" />
    </AriaTextField>
  )
}
