import { BrandIcon } from '@wesang/ui'
import type { Item } from '@wesang/shared'
import { useState } from 'react'
import { ItemLinksButton } from '../../components/ItemLinksButton'
import { HoverPreview } from './HoverPreview'

interface WallCardProps {
  item: Item
  /** Panel shown without hover (touch: after a tap). */
  isActive: boolean
  onActivate: () => void
  /** Natural aspect ratio once the image loaded, if the API did not know it. */
  onMeasure: (ratio: number) => void
}

/**
 * Cover with title and platform logos; on hover / focus / tap a panel slides
 * out below and overlaps the next card instead of pushing it.
 */
export function WallCard({ item, isActive, onActivate, onMeasure }: WallCardProps) {
  const knowsSize = Boolean(item.thumbnailWidth && item.thumbnailHeight)
  const [isHovered, setHovered] = useState(false)
  const [hasFocus, setFocus] = useState(false)
  const isPreviewing = isHovered || hasFocus || isActive
  const hasPreview = Boolean(item.previewVideoUrl) || item.previewFrames.length > 0

  return (
    <article
      className="wall-card"
      data-active={isActive ? '' : undefined}
      aria-label={item.title}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocus(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocus(false)
      }}
      onPointerUp={(event) => {
        // Touch has no hover: the first tap reveals the panel.
        if (event.pointerType !== 'mouse' && !(event.target as Element).closest('.wall-card-panel')) onActivate()
      }}
    >
      <div className="wall-card-media">
        {item.thumbnailUrl ? (
          <img
            src={item.thumbnailUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget
              if (!knowsSize && naturalWidth && naturalHeight) onMeasure(naturalWidth / naturalHeight)
            }}
          />
        ) : (
          <span className="wall-card-placeholder" aria-hidden="true">
            {item.title}
          </span>
        )}
        {isPreviewing && hasPreview && <HoverPreview frames={item.previewFrames} videoUrl={item.previewVideoUrl} />}
        <div className="wall-card-overlay">
          <span className="wall-card-title">{item.title}</span>
          <span className="wall-card-platforms">
            {item.links.map((link) => (
              <BrandIcon key={link.platform} brand={link.platform} label={link.label} />
            ))}
          </span>
        </div>
      </div>

      <div className="wall-card-panel">
        {item.description && <p>{item.description}</p>}
        <ItemLinksButton item={item} compact />
      </div>
    </article>
  )
}
