import type { Meta, StoryObj } from '@storybook/react-vite'
import { Skeleton } from './Skeleton'

const meta = {
  title: 'Feedback/Skeleton',
  component: Skeleton,
  args: { shape: 'rect' },
  argTypes: { shape: { control: 'inline-radio', options: ['rect', 'circle', 'text'] } },
  // A rect and a circle fill the box they are given.
  render: (args) => (
    <div style={{ width: 96, height: args.shape === 'text' ? 'auto' : 96 }}>
      <Skeleton {...args} />
    </div>
  ),
} satisfies Meta<typeof Skeleton>

export default meta
type Story = StoryObj<typeof meta>

export const Rect: Story = {}
export const Circle: Story = { args: { shape: 'circle' } }
export const Text: Story = { args: { shape: 'text' } }

/** A list row on its way: a picture and two lines. */
export const ListRow: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: 320 }} aria-busy="true">
      <div style={{ width: 48, height: 48, flex: 'none', borderRadius: 8 }}>
        <Skeleton />
      </div>
      <div style={{ display: 'grid', gap: 8, flex: 1 }}>
        <Skeleton shape="text" />
        <div style={{ width: '60%' }}>
          <Skeleton shape="text" />
        </div>
      </div>
    </div>
  ),
}
