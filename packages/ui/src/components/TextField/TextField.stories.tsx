import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { TextField } from './TextField'

const meta = {
  title: 'Forms/TextField',
  component: TextField,
  args: { label: 'Title', onChange: fn() },
  decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof TextField>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithDescription: Story = { args: { label: 'Tags', description: 'Comma separated' } }
export const Placeholder: Story = { args: { label: 'URL', type: 'url', placeholder: 'https://' } }
export const Multiline: Story = { args: { label: 'Description', multiline: true } }
export const Invalid: Story = {
  args: { label: 'URL', defaultValue: 'not a link', isInvalid: true, validate: () => 'Enter a full link starting with https://' },
}
export const Disabled: Story = { args: { defaultValue: 'Read only', isDisabled: true } }
