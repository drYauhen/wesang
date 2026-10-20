import type { ReactNode } from 'react'
import {
  Button,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
  type Key,
  type SelectProps as AriaSelectProps,
} from 'react-aria-components'
import { cx } from '../../utils/cx'
import '../Form/Form.css'
import './Select.css'

export interface SelectOption {
  id: string
  label: string
  /** Shown before the label, e.g. a BrandIcon. */
  icon?: ReactNode
}

export interface SelectProps
  extends Omit<AriaSelectProps<SelectOption>, 'className' | 'children' | 'items' | 'value' | 'onChange'> {
  label: string
  options: SelectOption[]
  value: string | null
  onChange: (value: string) => void
  description?: string
  placeholder?: string
  className?: string
}

export function Select({
  label,
  options,
  value,
  onChange,
  description,
  placeholder = 'Choose…',
  className,
  ...props
}: SelectProps) {
  return (
    <AriaSelect
      {...props}
      value={value}
      onChange={(key: Key | null) => {
        if (key !== null) onChange(String(key))
      }}
      placeholder={placeholder}
      className={cx('ws-field', className)}
    >
      <Label className="ws-field-label">{label}</Label>
      <Button className="ws-field-control ws-select-button">
        <SelectValue<SelectOption> className="ws-select-value">
          {({ selectedItem, defaultChildren }) =>
            selectedItem ? (
              <>
                {selectedItem.icon}
                {selectedItem.label}
              </>
            ) : (
              defaultChildren
            )
          }
        </SelectValue>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      {description && (
        <Text slot="description" className="ws-field-description">
          {description}
        </Text>
      )}
      <FieldError className="ws-field-error" />
      <Popover className="ws-select-popover" offset={4}>
        <ListBox items={options} className="ws-select-listbox">
          {(option) => (
            <ListBoxItem id={option.id} textValue={option.label} className="ws-select-option">
              {option.icon}
              {option.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}
