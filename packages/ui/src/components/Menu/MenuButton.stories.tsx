import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BrandIcon } from '../BrandIcon'
import { MenuItem } from './Menu'
import { MenuButton } from './MenuButton'

const meta = {
  title: 'Actions/MenuButton',
  component: MenuButton,
  args: {
    label: 'Copy from',
    onAction: fn(),
    children: (
      <>
        <MenuItem id="youtube">
          <BrandIcon brand="youtube" /> YouTube
        </MenuItem>
        <MenuItem id="tiktok">
          <BrandIcon brand="tiktok" /> TikTok
        </MenuItem>
      </>
    ),
  },
} satisfies Meta<typeof MenuButton>

export default meta
type Story = StoryObj<typeof meta>

/** Opens a menu of actions. */
export const Default: Story = {}
export const Primary: Story = { args: { variant: 'primary', label: '+ Platform' } }
export const WithDisabledItem: Story = { args: { disabledKeys: ['tiktok'] } }
/** A long menu narrowed as you type: the field takes the focus when it opens; arrows and Enter pick, Escape clears then closes. */
export const WithSearch: Story = {
  args: {
    label: 'Switch song',
    search: { label: 'Find a song' },
    children: ['One Yes', 'Off Duty', 'Mr. Handyman', 'Promise Me the Moon', 'The Strongest Chains', 'On My Guest List'].map((title) => (
      <MenuItem key={title} id={title} textValue={title}>
        {title}
      </MenuItem>
    )),
  },
}
