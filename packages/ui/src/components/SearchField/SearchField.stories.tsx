import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { SearchField } from './SearchField'

const meta = {
  title: 'Forms/SearchField',
  component: SearchField,
  args: { label: 'Find a song', onChange: fn() },
  decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof SearchField>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** The label read by assistive tech only; the placeholder says it on screen. */
export const LabelHidden: Story = { args: { isLabelHidden: true, placeholder: 'Find a song' } }
/** With text: the × clears it (so does Escape). */
export const Filled: Story = { args: { isLabelHidden: true, placeholder: 'Find a song', defaultValue: 'one yes' } }
