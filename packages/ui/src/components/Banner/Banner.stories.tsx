import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { Banner, type BannerProps } from './Banner'

const meta = {
  title: 'Feedback/Banner',
  component: Banner,
  args: { title: 'Nothing on TikTok for 4 days.' },
} satisfies Meta<typeof Banner>

export default meta
type Story = StoryObj<typeof meta>

export const Info: Story = {}

/** A warning with more lines under its title. */
export const Warning: Story = {
  args: {
    variant: 'warning',
    title: 'Publishing reminders',
    children: 'Nothing on TikTok for 4 days (last Oct 29). 3 posts on Instagram today: 2 a day at most.',
  },
}

/** Something broken that stays until fixed: the danger colour. */
export const Critical: Story = {
  args: {
    variant: 'critical',
    title: 'Attention',
    children: 'Mr. Handyman: 7 days since it was submitted: not on YouTube Music, Deezer.',
  },
}

function ClosableBanner(args: BannerProps) {
  const [isOpen, setOpen] = useState(true)
  return isOpen ? <Banner {...args} onClose={() => setOpen(false)} /> : <Button variant="secondary" onPress={() => setOpen(true)}>Show</Button>
}

/** With `onClose`: a × closes it; here it comes back with Show. */
export const Closable: Story = {
  render: (args) => <ClosableBanner {...args} />,
}
