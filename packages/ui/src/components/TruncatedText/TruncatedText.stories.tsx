import type { Meta, StoryObj } from '@storybook/react-vite'
import { TruncatedText } from './TruncatedText'

const meta = {
  title: 'Typography/TruncatedText',
  component: TruncatedText,
  args: { children: 'Promise Me the Moon (Extended Disco Teaser v2)', keepEnd: true },
} satisfies Meta<typeof TruncatedText>

export default meta
type Story = StoryObj<typeof meta>

const WIDTHS = [640, 420, 300, 240, 160]

/** The same text in containers of different widths: 12, then 6, then no characters of the end stay. Hover a cut one for the full text. */
export const InContainers: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {WIDTHS.map((width) => (
        // A container: the text adapts to it, not to the screen.
        <div key={width} style={{ containerType: 'inline-size', width, padding: 8, border: '1px dashed currentColor', display: 'flex' }}>
          <TruncatedText {...args} />
        </div>
      ))}
    </div>
  ),
}

/** Short texts are never split. */
export const Short: Story = { ...InContainers, args: { children: 'Release 2' } }

/** keepEnd false: a plain ellipsis at the end (descriptions). */
export const PlainEnd: Story = { ...InContainers, args: { keepEnd: false } }
