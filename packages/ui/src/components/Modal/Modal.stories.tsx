import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { DialogTrigger } from '../Popover'
import { TextField } from '../TextField'
import { Modal } from './Modal'

const meta = {
  title: 'Overlays/Modal',
  component: Modal,
  args: { title: 'YouTube settings', children: null },
  render: (args) => (
    <DialogTrigger>
      <Button variant="secondary">Open settings</Button>
      <Modal {...args}>
        {({ close }) => (
          <>
            <TextField label="Channel" description="Handle (@wesang), channel link or id (UC…)." defaultValue="@we_sang" />
            <div style={{ display: 'flex', gap: 'var(--ws-space-2)' }}>
              <Button onPress={close}>Save</Button>
              <Button variant="secondary" onPress={close}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </Modal>
    </DialogTrigger>
  ),
} satisfies Meta<typeof Modal>

export default meta
type Story = StoryObj<typeof meta>

/** Blocks the page; Escape or a click outside closes it. */
export const Default: Story = {}
export const NotDismissable: Story = { args: { isDismissable: false } }
/** For tables and other wide content. */
export const Large: Story = { args: { size: 'lg', title: 'Platform requirements' } }
