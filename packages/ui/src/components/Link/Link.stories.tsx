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

/** Standalone: a name a list or a row presents as a link; underlined on hover. */
export const Default: Story = {}

/** Another site: opens in a new tab, says so (↗, and to screen readers). Automatic for an absolute http(s) href. */
export const External: Story = {
  args: { href: 'https://www.youtube.com/', children: 'Open on YouTube', variant: 'inline' },
}

/** Inline: inside a sentence, underlined always. */
export const Inline: Story = {
  render: (args) => (
    <p>
      No submission day: <Link {...args} variant="inline">Starlight</Link>, <Link {...args} variant="inline">I’m Ready</Link>.
    </p>
  ),
}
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
