import type { ReactNode } from 'react'
import { Button } from 'react-aria-components'
import { cx } from '../../utils/cx'
import { Icon } from '../Icon'
import './FilterChip.css'

/** any: the filter is off; is / is-not: only what has, or lacks, the property. */
export type FilterChipValue = 'any' | 'is' | 'is-not'

export interface FilterChipProps {
  value: FilterChipValue
  onChange: (value: FilterChipValue) => void
  /** The visible text (and accessible name) in each state: "YouTube", "Public on YouTube", "Not public on YouTube". */
  labels: Record<FilterChipValue, string>
  /** Before the text (a platform's logo…). */
  icon?: ReactNode
  /** The order a press steps through (from the current value to the next); the first is where it starts. */
  cycle?: FilterChipValue[]
  className?: string
}

/**
 * A quick filter with three states: off, "is", "is not" — each press steps to the next. The state shows in the text,
 * a mark (✓ / ⊘) and the colour; `data-value` carries it.
 */
export function FilterChip({ value, onChange, labels, icon, cycle = ['any', 'is', 'is-not'], className }: FilterChipProps) {
  const next = cycle[(cycle.indexOf(value) + 1) % cycle.length] ?? 'any'
  return (
    <Button className={cx('ws-filter-chip', className)} data-value={value} onPress={() => onChange(next)} aria-description={`Press for: ${labels[next]}`}>
      {value === 'is' && <Icon name="check" className="ws-filter-chip-mark" />}
      {value === 'is-not' && <Icon name="not" className="ws-filter-chip-mark" />}
      {icon}
      <span className="ws-filter-chip-label">{labels[value]}</span>
    </Button>
  )
}
