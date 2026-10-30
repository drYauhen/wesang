import { BrandIcon, TruncatedText } from '@wesang/ui'
import type { Item } from '@wesang/shared'
import { useRef, useState } from 'react'
import { ItemLinksButton } from '../../components/ItemLinksButton'
import { HoverPreview } from './HoverPreview'
import { usePrefetchWhenVisible } from './usePrefetch'

interface WallCardProps {
  item: Item
  /** Panel shown without hover (touch: after a tap). */
  isActive: boolean
  onActivate: () => void
  /** Natural aspect ratio once the image loaded, if the API did not know it. */
  onMeasure: (ratio: number) => void
  /** Frame timing for the hover preview. */
  frameIntervalMs: number
  frameFadeMs: number
}

/**
 * Cover with title and platform logos; on hover / focus / tap a panel slides
 * out below and overlaps the next card instead of pushing it.
 */
export function WallCard({ item, isActive, onActivate, onMeasure, frameIntervalMs, frameFadeMs }: WallCardProps) {
  const knowsSize = Boolean(item.thumbnailWidth && item.thumbnailHeight)
  const [isHovered, setHovered] = useState(false)
  const [hasFocus, setFocus] = useState(false)
  const isPreviewing = isHovered || hasFocus || isActive
  const hasPreview = Boolean(item.previewVideoUrl) || item.previewFrames.length > 0
  const ref = useRef<HTMLElement>(null)
  // Frames (not the video) are small enough to fetch ahead.
  usePrefetchWhenVisible(ref, item.previewVideoUrl ? [] : item.previewFrames)

  return (
    <article
      ref={ref}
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
            className="wall-card-cover"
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
        {isPreviewing && hasPreview && (
          <HoverPreview
            frames={item.previewFrames}
            videoUrl={item.previewVideoUrl}
            intervalMs={frameIntervalMs}
            fadeMs={frameFadeMs}
          />
        )}
        <div className="wall-card-overlay">
          <TruncatedText className="wall-card-title">{item.title}</TruncatedText>
          <span className="wall-card-platforms">
            {item.links.map((link) => (
              <BrandIcon key={link.platform} brand={link.platform} label={link.label} />
            ))}
          </span>
        </div>
      </div>

      <div className="wall-card-panel">
        {item.description && <p className="wall-card-description">{item.description}</p>}
        <ItemLinksButton item={item} compact />
      </div>
    </article>
  )
}
