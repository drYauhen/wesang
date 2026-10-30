import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { Button } from '../Button'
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
/** The data is on its way (which image is not known yet), or the file is still loading: a skeleton. */
export const Loading: Story = { args: { isLoading: true, size: 'lg' } }
/** There is no image: a quiet sign, the same size, so the titles stay aligned. */
export const Empty: Story = { args: { src: null, size: 'lg' } }
/** The image should be there but did not load (no network, a failure): a crossed-out picture, the reason on hover. */
export const LoadError: Story = { args: { src: 'data:image/png;base64,broken', size: 'lg' } }
/** The data saying which image it is could not be had (the request failed): the same sign. */
export const DataFailed: Story = { args: { src: null, isFailed: true, size: 'lg' } }

/** All four states side by side. */
export const States: Story = {
  render: (args) => (
    <div style={{ display: 'flex', gap: 16 }}>
      <Thumbnail {...args} size="lg" isLoading />
      <Thumbnail {...args} size="lg" />
      <Thumbnail {...args} size="lg" src={null} />
      <Thumbnail {...args} size="lg" src="data:image/png;base64,broken" />
    </div>
  ),
}

/** A slow network, as in a list whose covers come in a second request: skeletons, then each settles (Replay restarts). */
export const SlowNetwork: Story = {
  render: function SlowNetwork(args) {
    const [run, setRun] = useState(0)
    const [known, setKnown] = useState(false)
    useEffect(() => {
      setKnown(false)
      const timer = setTimeout(() => setKnown(true), 2000)
      return () => clearTimeout(timer)
    }, [run])
    const rows = [
      { title: 'Promise Me the Moon', src: COVER },
      { title: 'Off Duty', src: null },
      { title: 'Mr Handyman', src: 'data:image/png;base64,broken' },
    ]
    return (
      <div style={{ display: 'grid', gap: 12 }}>
        {rows.map((row) => (
          <span key={row.title} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Thumbnail {...args} size="lg" isLoading={!known} src={row.src} />
            {row.title}
          </span>
        ))}
        <span>
          <Button variant="secondary" onPress={() => setRun((now) => now + 1)}>
            Replay
          </Button>
        </span>
      </div>
    )
  },
}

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
