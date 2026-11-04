import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { Button } from './Button'

const meta = {
  title: 'Actions/Button',
  component: Button,
  args: { children: 'Ping API', onPress: fn() },
  argTypes: { variant: { control: 'inline-radio', options: ['primary', 'secondary'] } },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = {}
export const Secondary: Story = { args: { variant: 'secondary' } }
export const Disabled: Story = { args: { isDisabled: true } }
/** Keeps unsaved changes: the tab's dot after the text. */
export const Dirty: Story = { args: { children: 'Save', isDirty: true } }
export const DirtySecondary: Story = { args: { children: 'Save draft', variant: 'secondary', isDirty: true } }
