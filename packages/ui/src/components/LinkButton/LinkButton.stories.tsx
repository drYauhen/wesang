import type { Meta, StoryObj } from '@storybook/react-vite'
import { BrandIcon } from '../BrandIcon'
import { LinkButton } from './LinkButton'

const meta = {
  title: 'Actions/LinkButton',
  component: LinkButton,
  args: { href: 'https://example.com/', target: '_blank', children: 'Open link ↗' },
  argTypes: { variant: { control: 'inline-radio', options: ['primary', 'secondary'] } },
} satisfies Meta<typeof LinkButton>

export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = {}
export const Secondary: Story = { args: { variant: 'secondary' } }
export const WithIcon: Story = {
  args: {
    children: (
      <>
        <BrandIcon brand="youtube" />
        Open on YouTube ↗
      </>
    ),
  },
}
