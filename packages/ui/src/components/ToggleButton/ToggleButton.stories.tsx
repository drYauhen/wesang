import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ToggleButton } from './ToggleButton'

const meta = {
  title: 'Actions/ToggleButton',
  component: ToggleButton,
  args: { children: 'Auto', onChange: fn() },
} satisfies Meta<typeof ToggleButton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Selected: Story = { args: { defaultSelected: true } }
export const Disabled: Story = { args: { isDisabled: true } }
