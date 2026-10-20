import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BrandIcon } from '../BrandIcon'
import { MenuItem } from '../Menu'
import { SplitButton } from './SplitButton'

const meta = {
  title: 'Actions/SplitButton',
  component: SplitButton,
  args: {
    href: 'https://www.youtube.com/',
    target: '_blank',
    menuLabel: 'Other platforms',
    onPress: fn(),
    onAction: fn(),
    children: (
      <>
        <BrandIcon brand="youtube" />
        Open on YouTube ↗
      </>
    ),
    menu: ['tiktok', 'suno', 'instagram'].map((brand) => (
      <MenuItem key={brand} id={brand} href={`https://example.com/${brand}`} target="_blank" textValue={brand}>
        <BrandIcon brand={brand} />
        Open on {brand} ↗
      </MenuItem>
    )),
  },
} satisfies Meta<typeof SplitButton>

export default meta
type Story = StoryObj<typeof meta>

export const WithMenu: Story = {}
/** Without alternatives only the main action renders. */
export const SingleAction: Story = { args: { menu: undefined } }
export const AsButton: Story = { args: { href: undefined, children: 'Save', menu: undefined } }
