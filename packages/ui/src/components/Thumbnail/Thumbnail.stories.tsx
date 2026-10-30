import type { Meta, StoryObj } from '@storybook/react-vite'
import { Thumbnail } from './Thumbnail'

// A stand-in cover, inline (the catalogue has no app data).
const COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="#ff3d9a"/><stop offset="1" stop-color="#3b2cff"/></linearGradient></defs><rect width="128" height="128" fill="url(#g)"/><circle cx="64" cy="64" r="28" fill="#fff" fill-opacity=".85"/></svg>',
)}`

const meta = {
  title: 'Media/Thumbnail',
  component: Thumbnail,
  args: { src: COVER, size: 'md' },
  argTypes: { size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] } },
} satisfies Meta<typeof Thumbnail>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** No image yet: an empty square keeps the titles aligned. */
export const Empty: Story = { args: { src: null } }

/** Before a title, as in a list row or a menu. */
export const BeforeATitle: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 12 }}>
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <span key={size} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Thumbnail {...args} size={size} />
          Promise Me the Moon ({size})
        </span>
      ))}
    </div>
  ),
}
