import { useEffect, useState, type CSSProperties } from 'react'

/** The first change comes quickly, so skimming over cards feels instant. */
const FIRST_FRAME_MS = 150

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface HoverPreviewProps {
  frames: string[]
  videoUrl: string | null
  /** Time each frame stays. */
  intervalMs: number
  /** Cross-fade between frames. */
  fadeMs: number
}

/**
 * Plays over the cover while a card is hovered / focused / tapped: the own
 * video if there is one, otherwise the frames in turn (cover → 1 → 2 → 3 → 1 …).
 */
export function HoverPreview({ frames, videoUrl, intervalMs, fadeMs }: HoverPreviewProps) {
  const [index, setIndex] = useState(-1) // -1: still the cover
  const animate = !prefersReducedMotion()

  useEffect(() => {
    if (videoUrl || frames.length === 0 || !animate) return
    const next = () => setIndex((current) => (current + 1) % frames.length)
    let interval: number | undefined
    const first = window.setTimeout(() => {
      next()
      interval = window.setInterval(next, intervalMs)
    }, FIRST_FRAME_MS)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(interval)
    }
  }, [frames.length, videoUrl, animate, intervalMs])

  if (!animate) return null

  if (videoUrl) {
    return <video className="wall-card-preview" src={videoUrl} muted loop autoPlay playsInline aria-hidden="true" />
  }

  return frames.map((src, i) => (
    <img
      key={src}
      className="wall-card-preview wall-card-frame"
      style={{ '--wall-frame-fade': `${fadeMs}ms` } as CSSProperties}
      data-visible={i === index ? '' : undefined}
      src={src}
      alt=""
      decoding="async"
    />
  ))
}
