import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { Checkbox } from './Checkbox'

const meta = {
  title: 'Forms/Checkbox',
  component: Checkbox,
  args: { children: 'Import this video', onChange: fn() },
} satisfies Meta<typeof Checkbox>

export default meta
type Story = StoryObj<typeof meta>

export const Unchecked: Story = {}
export const Checked: Story = { args: { defaultSelected: true } }
/** "Some selected", e.g. a select-all box. */
export const Indeterminate: Story = { args: { isIndeterminate: true, children: 'Select all new' } }
export const Disabled: Story = { args: { isDisabled: true, children: 'Already added' } }
