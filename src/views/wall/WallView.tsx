import { Masonry } from '@wesang/ui'
import { frameSpeed, type Item } from '@wesang/shared'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSettings } from '../../data/useSettings'
import type { ViewProps } from '../types'
import { WallCard } from './WallCard'
import './WallView.css'

/** Shape of cards without a known image size (also the cover format elsewhere). */
const FALLBACK_RATIO = 3 / 4

export default function WallView({ items }: ViewProps) {
  const clips = useMemo(() => items.filter((item) => item.kind === 'clip'), [items])
  // Ratios measured in the browser for covers the API has no size for (older uploads).
  const [measured, setMeasured] = useState<Record<string, number>>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  const speed = frameSpeed(useSettings().wallFrameSpeed)

  const getAspectRatio = useCallback(
    (item: Item) =>
      item.thumbnailWidth && item.thumbnailHeight
        ? item.thumbnailWidth / item.thumbnailHeight
        : (measured[item.id] ?? FALLBACK_RATIO),
    [measured],
  )

  // A tap outside any card closes the touch panel.
  useEffect(() => {
    if (!activeId) return
    const close = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.wall-card')) setActiveId(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [activeId])

  return (
    <div className="wall">
      <Masonry
        aria-label="Clips"
        items={clips}
        getKey={(item) => item.id}
        getAspectRatio={getAspectRatio}
        minColumnWidth={220}
        minColumns={2}
        maxColumns={6}
      >
        {(item) => (
          <WallCard
            item={item}
            isActive={activeId === item.id}
            onActivate={() => setActiveId((current) => (current === item.id ? null : item.id))}
            onMeasure={(ratio) => setMeasured((current) => ({ ...current, [item.id]: ratio }))}
            frameIntervalMs={speed.intervalMs}
            frameFadeMs={speed.fadeMs}
          />
        )}
      </Masonry>
    </div>
  )
}
