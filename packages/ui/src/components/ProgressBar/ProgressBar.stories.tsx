import type { Meta, StoryObj } from '@storybook/react-vite'
import { ProgressBar } from './ProgressBar'

const meta = {
  title: 'Feedback/ProgressBar',
  component: ProgressBar,
  args: { label: 'Uploading to YouTube', value: 42 },
  decorators: [(Story) => <div style={{ width: 320 }}>{Story()}</div>],
} satisfies Meta<typeof ProgressBar>

export default meta
type Story = StoryObj<typeof meta>

export const Determinate: Story = {}
export const Done: Story = { args: { value: 100, label: 'Uploaded' } }
/** Unknown duration, e.g. waiting for the platform. */
export const Indeterminate: Story = { args: { isIndeterminate: true, label: 'Preparing…' } }
