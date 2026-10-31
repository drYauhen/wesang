import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { BrandIcon } from '../BrandIcon'
import { FilterChip, type FilterChipValue } from './FilterChip'

const labels = (name: string): Record<FilterChipValue, string> => ({ any: name, is: `Public on ${name}`, 'is-not': `Not public on ${name}` })

const meta = {
  title: 'Collections/FilterChip',
  component: FilterChip,
  args: { value: 'any', labels: labels('YouTube'), onChange: () => undefined },
  argTypes: { value: { control: 'inline-radio', options: ['any', 'is', 'is-not'] } },
} satisfies Meta<typeof FilterChip>

export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {}
export const Is: Story = { args: { value: 'is' } }
export const IsNot: Story = { args: { value: 'is-not' } }

/** A row of quick filters, the "not" state first (press: off → not public → public → off); they combine. */
export const QuickFilters: Story = {
  render: function QuickFilters() {
    const [values, setValues] = useState<Record<string, FilterChipValue>>({ youtube: 'is-not', tiktok: 'any', instagram: 'is' })
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {(['youtube', 'tiktok', 'instagram'] as const).map((brand) => (
          <FilterChip
            key={brand}
            value={values[brand]}
            onChange={(value) => setValues((now) => ({ ...now, [brand]: value }))}
            labels={labels({ youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }[brand])}
            icon={<BrandIcon brand={brand} />}
            cycle={['any', 'is-not', 'is']}
          />
        ))}
      </div>
    )
  },
}
