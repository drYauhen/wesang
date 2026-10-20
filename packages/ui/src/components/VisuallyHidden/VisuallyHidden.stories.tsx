import type { Meta, StoryObj } from '@storybook/react-vite'
import { VisuallyHidden } from 'react-aria-components'

const meta = {
  title: 'Utilities/VisuallyHidden',
  component: VisuallyHidden,
} satisfies Meta<typeof VisuallyHidden>

export default meta
type Story = StoryObj<typeof meta>

/** Hidden visually, still read by screen readers. */
export const Default: Story = {
  render: () => (
    <p>
      Text before <VisuallyHidden>(hidden text for screen readers)</VisuallyHidden> text after.
    </p>
  ),
}

/** With `isFocusable` the content appears while focus is inside: Tab to see the link. */
export const Focusable: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8 }}>
      <span>Press Tab:</span>
      <VisuallyHidden isFocusable>
        <a href="#main" style={{ color: 'var(--ws-text-primary)' }}>
          Skip to the list of clips
        </a>
      </VisuallyHidden>
    </div>
  ),
}
