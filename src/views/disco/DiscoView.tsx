import { Environment, Lightformer } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Link, Popover, ToggleButton, Tooltip, VisuallyHidden } from '@wesang/ui'
import { BackSide } from 'three'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Item } from '@wesang/shared'
import { ItemDetails } from '../../components/ItemDetails'
import { ItemSummary } from '../../components/ItemSummary'
import type { ViewProps } from '../types'
import { DiscoBall } from './DiscoBall'
import './DiscoView.css'

const TOOLTIP_DELAY_MS = 400

type Tint = 'accent' | 'secondary' | 'warm' | 'white'

/** Small light spots all around, so every mirror tile catches something. */
const SPOTS: Array<{ position: [number, number, number]; tint: Tint }> = Array.from({ length: 14 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 14
  const r = Math.sqrt(1 - y * y)
  const phi = i * Math.PI * (3 - Math.sqrt(5))
  const tints: Tint[] = ['accent', 'secondary', 'warm', 'white']
  return { position: [Math.cos(phi) * r * 5, y * 5, Math.sin(phi) * r * 5], tint: tints[i % tints.length] }
})

/** An item at a point of the stage (where the pointer was). */
interface Spot {
  item: Item
  x: number
  y: number
}

/** Three.js needs real colours; read them from the design tokens. */
function useTokenColors() {
  return useMemo(() => {
    const style = getComputedStyle(document.documentElement)
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
    return {
      ambient: token('--ws-bg-raised', '#221d30'),
      accent: token('--ws-accent-default', '#ff3d9a'),
      secondary: token('--ws-accent-secondary', '#2de2e6'),
      warm: token('--ws-color-gold-500', '#ffd166'),
      white: token('--ws-color-white', '#ffffff'),
    }
  }, [])
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function DiscoView({ items }: ViewProps) {
  const songs = useMemo(() => items.filter((item) => item.kind === 'song'), [items])
  const colors = useTokenColors()
  const [auto, setAuto] = useState(() => !prefersReducedMotion())
  const [hover, setHover] = useState<Spot | null>(null)
  // Kept after closing, so the popover keeps its content during the exit animation.
  const [selected, setSelected] = useState<Spot | null>(null)
  const [isPopoverOpen, setPopoverOpen] = useState(false)
  const [settledId, setSettledId] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const tooltipAnchorRef = useRef<HTMLDivElement>(null)
  const popoverAnchorRef = useRef<HTMLDivElement>(null)

  const toStagePoint = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) }
  }, [])

  const onHover = useCallback((item: Item | null, clientX = 0, clientY = 0) => {
    if (!item) setSettledId(null)
    setHover((current) => {
      if (!item) return null
      if (current?.item.id === item.id) return current
      return { item, ...toStagePoint(clientX, clientY) }
    })
  }, [toStagePoint])

  // Click / tap: open the details popover at the pointer.
  const onSelect = useCallback(
    (item: Item, clientX: number, clientY: number) => {
      setSelected({ item, ...toStagePoint(clientX, clientY) })
      setPopoverOpen(true)
    },
    [toStagePoint],
  )

  // Show the tooltip only after the pointer rests on a tile.
  const hoveredId = hover?.item.id ?? null
  useEffect(() => {
    if (!hoveredId) return
    const timer = window.setTimeout(() => setSettledId(hoveredId), TOOLTIP_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [hoveredId])
  const tooltipOpen = hoveredId !== null && settledId === hoveredId && !isPopoverOpen

  return (
    <div className="disco-view">
      <div ref={containerRef} className="disco-stage" data-hovered={hover ? '' : undefined}>
        <Canvas
          camera={{ position: [0, 0, 4.2], fov: 40 }}
          dpr={[1, 2]}
          gl={{ alpha: true }}
          aria-hidden
          onPointerMissed={() => onHover(null)}
        >
          <Suspense fallback={null}>
            <DiscoBall
              songs={songs}
              auto={auto}
              activeId={isPopoverOpen ? (selected?.item.id ?? null) : hoveredId}
              paused={hover !== null || isPopoverOpen}
              fallbackColor={colors.accent}
              onHover={onHover}
              onSelect={onSelect}
            />
          </Suspense>

          {/* Procedural club: coloured panels for the mirror tiles to reflect. */}
          <Environment resolution={256} frames={1}>
            {/* Dim fill so no tile reflects pure black. */}
            <mesh scale={20}>
              <sphereGeometry />
              <meshBasicMaterial color={colors.ambient} side={BackSide} />
            </mesh>
            <Lightformer form="rect" intensity={6} color={colors.accent} position={[3, 2, 3]} scale={[3, 2, 1]} target={[0, 0, 0]} />
            <Lightformer form="rect" intensity={6} color={colors.secondary} position={[-3, -1, 3]} scale={[3, 2, 1]} target={[0, 0, 0]} />
            <Lightformer form="ring" intensity={8} color="#ffffff" position={[0, 4, 1]} scale={2} target={[0, 0, 0]} />
            <Lightformer form="rect" intensity={3} color={colors.warm} position={[0, -4, -2]} scale={[4, 1, 1]} target={[0, 0, 0]} />
            {SPOTS.map(({ position, tint }, index) => (
              <Lightformer
                key={index}
                form="circle"
                intensity={5}
                color={colors[tint]}
                position={position}
                scale={0.6}
                target={[0, 0, 0]}
              />
            ))}
          </Environment>

          <EffectComposer>
            <Bloom mipmapBlur levels={5} radius={0.55} luminanceThreshold={0.75} luminanceSmoothing={0.2} intensity={0.8} />
          </EffectComposer>
        </Canvas>

        <div
          ref={tooltipAnchorRef}
          className="disco-anchor"
          style={hover ? { left: hover.x, top: hover.y } : undefined}
        />
        <Tooltip triggerRef={tooltipAnchorRef} isOpen={tooltipOpen} placement="top">
          {hover && <ItemSummary item={hover.item} />}
        </Tooltip>

        <div
          ref={popoverAnchorRef}
          className="disco-anchor"
          style={selected ? { left: selected.x, top: selected.y } : undefined}
        />
        <Popover
          triggerRef={popoverAnchorRef}
          isOpen={isPopoverOpen}
          onOpenChange={setPopoverOpen}
          placement="top"
          aria-label={selected?.item.title}
        >
          {selected && <ItemDetails item={selected.item} onLinkOpen={() => setPopoverOpen(false)} />}
        </Popover>
      </div>

      <div className="disco-controls">
        <ToggleButton isSelected={auto} onChange={setAuto}>
          Auto
        </ToggleButton>
        <span className="disco-hint">Drag to spin · scroll or pinch to zoom · tap a tile for links</span>
      </div>

      {/* The canvas is not accessible: the same links for keyboard and screen readers. */}
      <VisuallyHidden isFocusable elementType="nav" aria-label="Songs" className="disco-links">
        <ul className="disco-links-list">
          {songs.map((item) => (
            <li key={item.id}>
              {item.title}:{' '}
              {item.links.map((link) => (
                <Link key={link.platform} className="disco-links-link" href={link.url} externalMark={false}>
                  {link.label}
                </Link>
              ))}
            </li>
          ))}
        </ul>
      </VisuallyHidden>
    </div>
  )
}
