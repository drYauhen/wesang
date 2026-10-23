import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BrandIcon } from '../BrandIcon'
import { Tab, TabList, TabPanel, Tabs } from './Tabs'

const meta = {
  title: 'Navigation/Tabs',
  component: Tabs,
  args: { defaultSelectedKey: 'youtube', onSelectionChange: fn() },
  render: (args) => (
    <Tabs {...args}>
      <TabList aria-label="Platform">
        <Tab id="youtube">
          <BrandIcon brand="youtube" /> YouTube
        </Tab>
        <Tab id="tiktok">
          <BrandIcon brand="tiktok" /> TikTok
        </Tab>
        <Tab id="instagram">
          <BrandIcon brand="instagram" /> Instagram
        </Tab>
      </TabList>
      <TabPanel id="youtube">YouTube: title, description, visibility.</TabPanel>
      <TabPanel id="tiktok">TikTok: caption (set in the app).</TabPanel>
      <TabPanel id="instagram">Instagram: caption with hashtags.</TabPanel>
    </Tabs>
  ),
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

/** One panel at a time; arrow keys move between tabs. */
export const Default: Story = {}
export const WithDisabledTab: Story = { args: { disabledKeys: ['instagram'] } }
