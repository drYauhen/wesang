import type { Meta, StoryObj } from '@storybook/react-vite'
import { Popover } from 'react-aria-components'
import { fn } from 'storybook/test'
import { BrandIcon } from '../BrandIcon'
import { Button } from '../Button'
import { Menu, MenuItem, MenuTrigger } from './Menu'

const meta = {
  title: 'Overlays/Menu',
  component: Menu,
  args: { onAction: fn() },
} satisfies Meta<typeof Menu>

export default meta
type Story = StoryObj<typeof meta>

/** Items can be actions or links (`href`). */
export const WithTrigger: Story = {
  render: (args) => (
    <MenuTrigger>
      <Button variant="secondary">More platforms</Button>
      <Popover className="ws-menu-popover" offset={4}>
        <Menu {...args}>
          <MenuItem id="tiktok" href="https://example.com/tiktok" target="_blank" textValue="TikTok">
            <BrandIcon brand="tiktok" />
            Open on TikTok ↗
          </MenuItem>
          <MenuItem id="suno" href="https://example.com/suno" target="_blank" textValue="Suno">
            <BrandIcon brand="suno" />
            Open on Suno ↗
          </MenuItem>
          <MenuItem id="copy">Copy link</MenuItem>
          <MenuItem id="disabled" isDisabled>
            Disabled item
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  ),
}
