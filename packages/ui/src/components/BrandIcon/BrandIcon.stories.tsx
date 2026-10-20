import type { Meta, StoryObj } from '@storybook/react-vite'
import { BrandIcon } from './BrandIcon'
import { BRANDS, type BrandId } from './brands'

const meta = {
  title: 'Media/BrandIcon',
  component: BrandIcon,
  args: { brand: 'youtube' },
  argTypes: { brand: { control: 'select', options: [...Object.keys(BRANDS), 'unknown'] } },
  decorators: [(Story) => <div style={{ fontSize: 32 }}>{Story()}</div>],
} satisfies Meta<typeof BrandIcon>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Colored: Story = { args: { brand: 'spotify', colored: true } }
/** Unknown ids get a neutral link glyph. */
export const Unknown: Story = { args: { brand: 'rutube' } }

function Gallery({ colored }: { colored: boolean }) {
  return (
    <ul
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
        gap: 12,
        width: 'min(760px, 90vw)',
        margin: 0,
        padding: 0,
        listStyle: 'none',
      }}
    >
      {(Object.keys(BRANDS) as BrandId[]).map((id) => (
        <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 24, display: 'inline-flex' }}>
            <BrandIcon brand={id} colored={colored} />
          </span>
          <span>
            {BRANDS[id].title}
            <br />
            <code style={{ fontSize: 12, color: 'var(--ws-text-muted)' }}>{id}</code>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Every logo with its id (the `platforms.id` in the database). */
export const AllBrands: Story = { parameters: { layout: 'padded' }, render: () => <Gallery colored={false} /> }
export const AllBrandsColored: Story = { parameters: { layout: 'padded' }, render: () => <Gallery colored /> }
