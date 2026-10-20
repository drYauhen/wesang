import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { BrandIcon } from '../BrandIcon'
import { SortableList } from './SortableList'

interface Row {
  id: string
  label: string
}

const meta = {
  title: 'Collections/SortableList',
  component: SortableList,
  // Typed loosely for the docs table; stories pass real rows.
  args: { 'aria-label': 'List', items: [], getTextValue: () => '', children: () => null, onReorder: () => {} },
  decorators: [(Story) => <div style={{ width: 360 }}>{Story()}</div>],
} satisfies Meta<typeof SortableList<Row>>

export default meta
type Story = StoryObj<typeof meta>

function Demo({ withIcons = false }: { withIcons?: boolean }) {
  const [rows, setRows] = useState<Row[]>(
    ['youtube', 'tiktok', 'suno', 'instagram', 'spotify'].map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
  )
  return (
    <SortableList aria-label="Platform priority" items={rows} getTextValue={(row) => row.label} onReorder={setRows}>
      {(row) => (
        <>
          {withIcons && <BrandIcon brand={row.id} />}
          <span>{row.label}</span>
        </>
      )}
    </SortableList>
  )
}

/** Drag the handle, or focus it and use Enter, arrows, Enter. */
export const Default: Story = { render: () => <Demo /> }
export const WithIcons: Story = { render: () => <Demo withIcons /> }
export const Empty: Story = {
  render: () => (
    <SortableList<Row>
      aria-label="Empty list"
      items={[]}
      getTextValue={(row) => row.label}
      onReorder={() => {}}
      renderEmptyState={() => <span style={{ color: 'var(--ws-text-muted)' }}>Nothing here yet.</span>}
    >
      {(row) => row.label}
    </SortableList>
  ),
}
