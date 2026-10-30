import type { Meta, StoryObj } from '@storybook/react-vite'
import { Thumbnail } from '../Thumbnail'
import { Link } from './Link'

const meta = {
  title: 'Actions/Link',
  component: Link,
  args: { href: '#', children: 'Promise Me the Moon' },
} satisfies Meta<typeof Link>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** A list row's title: the picture and the name are one link. */
export const WithThumbnail: Story = {
  args: {
    children: (
      <>
        <Thumbnail src={null} />
        Promise Me the Moon
      </>
    ),
  },
}
