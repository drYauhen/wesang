import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import { Button } from '../Button'
import { Tooltip, TooltipTrigger } from './Tooltip'

const meta = {
  title: 'Overlays/Tooltip',
  component: Tooltip,
  args: { children: 'Tooltip' },
} satisfies Meta<typeof Tooltip>

export default meta
type Story = StoryObj<typeof meta>

/** Usual case: hover or focus the trigger. */
export const WithTrigger: Story = {
  render: () => (
    <TooltipTrigger delay={400}>
      <Button variant="secondary">Hover me</Button>
      <Tooltip>Opens on YouTube ↗</Tooltip>
    </TooltipTrigger>
  ),
}

function AnchoredToPoint() {
  const anchor = useRef<HTMLDivElement>(null)
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  return (
    <div
      style={{ position: 'relative', width: 360, height: 200, border: '1px dashed var(--ws-border-strong)', borderRadius: 8 }}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        setPoint({ x: event.clientX - rect.left, y: event.clientY - rect.top })
      }}
      onPointerLeave={() => setPoint(null)}
    >
      <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--ws-text-muted)' }}>
        Move the pointer here
      </span>
      <div ref={anchor} style={{ position: 'absolute', left: point?.x ?? 0, top: point?.y ?? 0, width: 1, height: 1 }} />
      <Tooltip triggerRef={anchor} isOpen={point !== null} placement="top">
        {point ? `${Math.round(point.x)} × ${Math.round(point.y)}` : ''}
      </Tooltip>
    </div>
  )
}

/** Standalone: `triggerRef` + `isOpen`, anchored to any point (used over the 3D canvas). */
export const Standalone: Story = { render: () => <AnchoredToPoint /> }
