import type { Meta, StoryObj } from '@storybook/react-vite'
import { Masonry } from './Masonry'

interface Tile {
  id: string
  ratio: number
  hue: number
}

const RATIOS = [16 / 9, 9 / 16, 3 / 4, 1, 4 / 5]
const tiles: Tile[] = Array.from({ length: 30 }, (_, i) => ({
  id: `tile-${i + 1}`,
  ratio: RATIOS[(i * 7) % RATIOS.length],
  hue: (i * 47) % 360,
}))

const meta = {
  title: 'Layout/Masonry',
  component: Masonry,
  parameters: { layout: 'padded' },
  // Typed loosely for the docs table; stories pass real tiles.
  args: { items: [], getKey: () => '', getAspectRatio: () => 1, children: () => null },
} satisfies Meta<typeof Masonry<Tile>>

export default meta
type Story = StoryObj<typeof meta>

function Demo(props: { minColumnWidth?: number; maxColumns?: number; gap?: number }) {
  return (
    <div style={{ maxWidth: 1200, margin: '0 auto' }}>
      <Masonry
        aria-label="Tiles"
        items={tiles}
        getKey={(tile) => tile.id}
        getAspectRatio={(tile) => tile.ratio}
        {...props}
      >
        {(tile) => (
          <div
            style={{
              height: '100%',
              display: 'grid',
              placeItems: 'center',
              borderRadius: 'var(--ws-radius-md)',
              background: `linear-gradient(160deg, hsl(${tile.hue} 80% 55%), var(--ws-bg-surface))`,
              color: 'var(--ws-text-primary)',
              fontWeight: 'var(--ws-font-weight-bold)',
            }}
          >
            {tile.id.replace('tile-', '')}
          </div>
        )}
      </Masonry>
    </div>
  )
}

/** Resize the window: the column count follows the width. Numbers show source (and Tab) order. */
export const Default: Story = { render: () => <Demo /> }
export const WideColumns: Story = { render: () => <Demo minColumnWidth={360} maxColumns={3} gap={16} /> }
