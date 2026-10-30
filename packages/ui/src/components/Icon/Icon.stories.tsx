import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon } from './Icon'
import { ICON_NAMES } from './icons'

const meta = {
  title: 'Media/Icon',
  component: Icon,
  args: { name: 'trash' },
  argTypes: { name: { control: 'select', options: ICON_NAMES } },
  decorators: [(Story) => <div style={{ fontSize: 32 }}>{Story()}</div>],
} satisfies Meta<typeof Icon>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** With a label it is announced (a title shows on hover too). */
export const Labelled: Story = { args: { name: 'eye', label: 'On the site' } }

export const All: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 24 }}>
      {ICON_NAMES.map((name) => (
        <span key={name} style={{ display: 'grid', justifyItems: 'center', gap: 4, fontSize: 14 }}>
          <span style={{ fontSize: 28, display: 'inline-flex' }}>
            <Icon name={name} />
          </span>
          {name}
        </span>
      ))}
    </div>
  ),
}
