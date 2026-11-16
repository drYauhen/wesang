import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { TagField, type TagFieldOption } from './TagField'

const groups = [
  { id: 'genre', name: 'Genre' },
  { id: 'mood', name: 'Mood' },
  { id: 'relationships', name: 'Relationships' },
]

const options: TagFieldOption[] = [
  ...['progressive rock', 'synthwave', 'indie pop', 'dream pop', 'art rock'].map((tag) => ({ tag, group: 'genre' })),
  ...['melancholic', 'uplifting', 'dreamy', 'nostalgic'].map((tag) => ({ tag, group: 'mood' })),
  ...['love', 'breakup', 'heartbreak'].map((tag) => ({ tag, group: 'relationships' })),
  { tag: 'broken heart', group: 'relationships', aliases: ['heartache'] },
  { tag: 'ai music', group: null },
]

const meta = {
  title: 'Forms/TagField',
  component: TagField,
  args: { label: 'Tags', value: [], onChange: () => undefined },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)
    return <TagField {...args} value={value} onChange={setValue} />
  },
} satisfies Meta<typeof TagField>

export default meta
type Story = StoryObj<typeof meta>

/** Pills with × and a + that opens the library: search, groups as chips (with how many are chosen), a press adds or removes. */
export const WithLibrary: Story = { args: { value: ['synthwave', 'nostalgic', 'love'], options, groups, maxTags: 20 } }

/** A tag not in the library: dashed, with a ?; screen readers hear "not in the library". */
export const UnknownTag: Story = { args: { value: ['synthwave', 'racing cars'], options, groups } }

export const Empty: Story = { args: { value: [], options, groups } }

/** Without options: free tags only (typed into the + search). */
export const FreeTags: Story = { args: { value: ['one', 'two'] } }

export const Full: Story = { args: { value: ['love', 'dreamy'], options, groups, maxTags: 2 } }

export const WithError: Story = { args: { value: ['love'], options, groups, errorMessage: 'At most 20 tags.' } }

/** A narrow container: long tags are cut, the row never widens. */
export const Narrow: Story = {
  args: { value: ['a very long tag about something', 'synthwave'], options, groups },
  decorators: [(Story) => <div style={{ width: 220 }}>{Story()}</div>],
}
