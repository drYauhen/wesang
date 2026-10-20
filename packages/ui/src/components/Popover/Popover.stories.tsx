import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { DialogTrigger, Popover } from './Popover'

const meta = {
  title: 'Overlays/Popover',
  component: Popover,
  args: { children: 'Popover' },
} satisfies Meta<typeof Popover>

export default meta
type Story = StoryObj<typeof meta>

/** Dialog semantics: focus moves in, Escape or an outside click closes it. */
export const WithTrigger: Story = {
  render: () => (
    <DialogTrigger>
      <Button variant="secondary">Open details</Button>
      <Popover aria-label="Details">
        <div style={{ display: 'grid', gap: 8, maxWidth: 240 }}>
          <strong>Demo song</strong>
          <span style={{ color: 'var(--ws-text-muted)' }}>Interactive content is allowed here, unlike in a tooltip.</span>
          <Button>Open ↗</Button>
        </div>
      </Popover>
    </DialogTrigger>
  ),
}

/** Children can be a function receiving `close`. */
export const Confirm: Story = {
  render: () => (
    <DialogTrigger>
      <Button variant="secondary">Delete</Button>
      <Popover placement="bottom" aria-label="Delete?">
        {({ close }) => (
          <div style={{ display: 'grid', gap: 12 }}>
            <span>Delete “Demo song”?</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button onPress={close}>Delete</Button>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Popover>
    </DialogTrigger>
  ),
}
