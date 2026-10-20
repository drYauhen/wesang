import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ComponentProps } from 'react'
import { BrandIcon } from '../BrandIcon'
import { Select, type SelectOption } from './Select'

const platforms: SelectOption[] = ['youtube', 'tiktok', 'suno', 'instagram', 'spotify'].map((id) => ({
  id,
  label: id[0].toUpperCase() + id.slice(1),
  icon: <BrandIcon brand={id} />,
}))

const meta = {
  title: 'Forms/Select',
  component: Select,
  args: { label: 'Platform', options: platforms, value: null, onChange: () => {} },
  decorators: [(Story) => <div style={{ width: 280 }}>{Story()}</div>],
} satisfies Meta<typeof Select>

export default meta
type Story = StoryObj<typeof meta>

function Controlled(props: Partial<ComponentProps<typeof Select>>) {
  const [value, setValue] = useState<string | null>(props.value ?? null)
  return <Select label="Platform" options={platforms} {...props} value={value} onChange={setValue} />
}

/** Options with icons; empty value shows the placeholder. */
export const WithIcons: Story = { render: (args) => <Controlled {...args} /> }
export const Preselected: Story = { render: (args) => <Controlled {...args} value="tiktok" /> }
export const TextOnly: Story = {
  render: (args) => (
    <Controlled
      {...args}
      label="Type"
      options={[
        { id: 'clip', label: 'Clip' },
        { id: 'profile', label: 'Profile' },
      ]}
      value="clip"
    />
  ),
}
