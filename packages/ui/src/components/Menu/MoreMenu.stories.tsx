import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { MenuItem } from './Menu'
import { MoreMenu } from './MoreMenu'

const meta = {
  title: 'Actions/MoreMenu',
  component: MoreMenu,
  args: {
    'aria-label': 'Song actions',
    onAction: fn(),
    children: [
      <MenuItem key="load" id="load">
        Load from the package…
      </MenuItem>,
      <MenuItem key="refresh" id="refresh">
        Refresh drafts…
      </MenuItem>,
    ],
  },
} satisfies Meta<typeof MoreMenu>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
