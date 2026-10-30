import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { useState } from 'react'
import { Icon } from '../Icon'
import { MenuItem, MenuSection, MenuSeparator } from './Menu'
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

/** A toggle (its own section) and a dangerous action, apart. */
export const ToggleAndDanger: Story = {
  render: function Render(args) {
    const [hidden, setHidden] = useState(false)
    return (
      <MoreMenu aria-label={args['aria-label']} onAction={args.onAction}>
        <MenuSection selectionMode="multiple" selectedKeys={hidden ? ['hidden'] : []} onSelectionChange={(keys) => setHidden(keys !== 'all' && keys.has('hidden'))}>
          <MenuItem id="hidden">Hidden on the site</MenuItem>
        </MenuSection>
        <MenuSeparator />
        <MenuSection>
          <MenuItem id="delete" isDanger textValue="Delete">
            <Icon name="trash" />
            Delete…
          </MenuItem>
        </MenuSection>
      </MoreMenu>
    )
  },
}
