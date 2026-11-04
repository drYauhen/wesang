import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../Button'
import { StickyActions } from './StickyActions'

const meta = {
  title: 'Layout/StickyActions',
  component: StickyActions,
  parameters: { layout: 'padded' },
  args: { children: null },
} satisfies Meta<typeof StickyActions>

export default meta
type Story = StoryObj<typeof meta>

/** A long form: scroll — the row floats at the bottom until the form's end comes into view, then settles there. */
export const LongForm: Story = {
  render: () => (
    <form style={{ display: 'grid', gap: 16, maxWidth: 480 }} onSubmit={(event) => event.preventDefault()}>
      {Array.from({ length: 30 }, (_, index) => (
        <p key={index} style={{ margin: 0 }}>
          Field {index + 1}
        </p>
      ))}
      <StickyActions>
        <Button type="submit" isDirty>
          Save
        </Button>
        <Button variant="secondary">Close</Button>
      </StickyActions>
    </form>
  ),
}
