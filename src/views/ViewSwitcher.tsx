import { ToggleButton, ToggleButtonGroup } from '@wesang/ui'
import { VIEWS, type ViewId } from './registry'

interface ViewSwitcherProps {
  value: ViewId
  onChange: (view: ViewId) => void
}

export function ViewSwitcher({ value, onChange }: ViewSwitcherProps) {
  if (VIEWS.length < 2) return null

  return (
    <ToggleButtonGroup
      aria-label="View"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [next] = keys
        if (next !== undefined) onChange(next as ViewId)
      }}
    >
      {VIEWS.map((view) => (
        <ToggleButton key={view.id} id={view.id}>
          {view.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
