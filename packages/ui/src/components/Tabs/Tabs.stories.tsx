import type { Meta, StoryObj } from '@storybook/react-vite'
import { fn } from 'storybook/test'
import { BrandIcon } from '../BrandIcon'
import { VisuallyHidden } from '../VisuallyHidden'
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

/**
 * Icons only, each named by `tooltip`: it shows after a pause on hover (not while the pointer only passes over the
 * tabs; once one shows, its neighbours show at once) and on keyboard focus; Escape hides it. The name for screen
 * readers stays in the tab, visually hidden.
 */
export const IconsWithTooltips: Story = {
  render: (args) => (
    <Tabs {...args}>
      <TabList aria-label="Platform">
        {(['youtube', 'tiktok', 'instagram', 'x'] as const).map((brand) => (
          <Tab key={brand} id={brand} tooltip={LABELS[brand]}>
            <BrandIcon brand={brand} />
            <VisuallyHidden>{LABELS[brand]}</VisuallyHidden>
          </Tab>
        ))}
      </TabList>
      {(['youtube', 'tiktok', 'instagram', 'x'] as const).map((brand) => (
        <TabPanel key={brand} id={brand}>
          {LABELS[brand]}
        </TabPanel>
      ))}
    </Tabs>
  ),
}

const LABELS = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X' }
