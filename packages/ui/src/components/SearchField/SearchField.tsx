import { Input, Label, SearchField as AriaSearchField, type SearchFieldProps as AriaSearchFieldProps } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Icon } from '../Icon'
import { IconButton } from '../IconButton'
import '../Form/Form.css'
import './SearchField.css'

export interface SearchFieldProps extends Omit<AriaSearchFieldProps, 'className'> {
  /** The field's name: shown above it, or only to assistive tech with `isLabelHidden` (then put it in the placeholder too). */
  label: string
  isLabelHidden?: boolean
  placeholder?: string
  className?: string
}

/**
 * A field that narrows something as you type: a magnifier, and a × that clears it (Escape clears it too). The filtering
 * is the caller's; inside a menu, `MenuButton`'s `search` puts one at its top.
 */
export function SearchField({ label, isLabelHidden, placeholder, className, ...props }: SearchFieldProps) {
  return (
    <AriaSearchField {...props} aria-label={isLabelHidden ? label : undefined} className={cx('ws-field ws-search-field', className)}>
      {!isLabelHidden && <Label className="ws-field-label">{label}</Label>}
      <div className="ws-search-box">
        <Icon name="search" className="ws-search-icon" />
        <Input className="ws-field-control ws-search-input" placeholder={placeholder} />
        <IconButton aria-label="Clear" className="ws-search-clear">
          <Icon name="close" />
        </IconButton>
      </div>
    </AriaSearchField>
  )
}
