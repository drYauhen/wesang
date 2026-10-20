import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { ToggleButton } from '../ToggleButton'
import { ToggleButtonGroup } from './ToggleButtonGroup'

const meta = {
  title: 'Actions/ToggleButtonGroup',
  component: ToggleButtonGroup,
  args: {
    'aria-label': 'View',
    selectionMode: 'single',
    disallowEmptySelection: true,
    defaultSelectedKeys: ['disco'],
    onSelectionChange: fn(),
    children: (
      <>
        <ToggleButton id="disco">Disco ball</ToggleButton>
        <ToggleButton id="list">List</ToggleButton>
        <ToggleButton id="grid">Grid</ToggleButton>
      </>
    ),
  },
} satisfies Meta<typeof ToggleButtonGroup>

export default meta
type Story = StoryObj<typeof meta>

/** Segmented control: one option at a time. */
export const Single: Story = {}
export const Multiple: Story = {
  args: { selectionMode: 'multiple', disallowEmptySelection: false, defaultSelectedKeys: ['disco', 'grid'] },
}
