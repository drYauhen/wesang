import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { ToastRegion } from './Toast'
import { ToastQueue } from './ToastQueue'

const queue = new ToastQueue({ maxVisibleToasts: 5 })

const meta = {
  title: 'Overlays/Toast',
  component: ToastRegion,
  args: { queue },
} satisfies Meta<typeof ToastRegion>

export default meta
type Story = StoryObj<typeof meta>

/** An info toast closes by itself after 5 s; a warning stays until its × is pressed. */
export const Default: Story = {
  render: (args) => (
    <div style={{ display: 'flex', gap: 8 }}>
      <Button variant="secondary" onPress={() => queue.add({ title: 'Song created from the folder' }, { timeout: 5000 })}>
        Info
      </Button>
      <Button
        variant="secondary"
        onPress={() =>
          queue.add({ title: 'Two covers in the folder', description: 'Took “Off Duty [Cover].jpg”. Check the cover.', variant: 'warning' })
        }
      >
        Warning
      </Button>
      <ToastRegion {...args} />
    </div>
  ),
}
