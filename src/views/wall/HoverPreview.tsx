import { useEffect, useState } from 'react'

const FRAME_MS = 900

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface HoverPreviewProps {
  frames: string[]
  videoUrl: string | null
}

/**
 * Plays over the cover while a card is hovered / focused / tapped: the own
 * video if there is one, otherwise the frames in turn. Mounted only then, so
 * nothing is downloaded before.
 */
export function HoverPreview({ frames, videoUrl }: HoverPreviewProps) {
  const [index, setIndex] = useState(-1) // -1: still the cover
  const animate = !prefersReducedMotion()

  useEffect(() => {
    if (videoUrl || frames.length === 0 || !animate) return
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % frames.length), FRAME_MS)
    return () => window.clearInterval(timer)
  }, [frames.length, videoUrl, animate])

  if (!animate) return null

  if (videoUrl) {
    return <video className="wall-card-preview" src={videoUrl} muted loop autoPlay playsInline aria-hidden="true" />
  }

  return frames.map((src, i) => (
    <img
      key={src}
      className="wall-card-preview"
      data-visible={i === index ? '' : undefined}
      src={src}
      alt=""
      decoding="async"
    />
  ))
}
