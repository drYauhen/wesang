import { useTexture } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import { MathUtils, SRGBColorSpace, type Group, type Mesh, type MeshStandardMaterial, type Texture } from 'three'
import type { Item } from '@wesang/shared'
import { createFacets, spreadFacetIndices, type Facet } from './facets'
import { useBallControls } from './useBallControls'

/** Clicks that moved more than this (px) were drags, not clicks. */
const CLICK_TOLERANCE = 6
const HOVER_LIFT = 0.06

export interface DiscoBallProps {
  clips: Item[]
  auto: boolean
  /** Stop smoothly (hovered tile, open popover). */
  paused: boolean
  /** Highlighted tile. */
  activeId: string | null
  /** Accent for clips without a thumbnail. */
  fallbackColor: string
  onHover: (item: Item | null, clientX?: number, clientY?: number) => void
  onSelect: (item: Item, clientX: number, clientY: number) => void
}

export function DiscoBall({ clips, auto, paused, activeId, fallbackColor, onHover, onSelect }: DiscoBallProps) {
  const group = useRef<Group>(null)
  const facets = useMemo(() => createFacets(1, 1), [])
  const isDragging = useBallControls(group, { auto, paused })

  const tiles = useMemo(() => {
    const indices = spreadFacetIndices(facets, clips.length)
    const byFacet = new Map(indices.map((facetIndex, i) => [facetIndex, clips[i]]))
    return facets.map((facet, index) => ({ facet, item: byFacet.get(index) ?? null }))
  }, [facets, clips])

  // Inside every tile, so far-side tiles are hidden from the pointer too.
  const coreRadius = useMemo(
    () => Math.min(...facets.map((facet) => facet.centroid.length())) * 0.98,
    [facets],
  )

  const urls = useMemo(
    () => tiles.flatMap((tile) => (tile.item?.thumbnailUrl ? [tile.item.thumbnailUrl] : [])),
    [tiles],
  )

  const tileEvents = (item: Item) => ({
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation()
      if (!isDragging.current) onHover(item, event.nativeEvent.clientX, event.nativeEvent.clientY)
    },
    onPointerOut: () => onHover(null),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation()
      if (event.delta <= CLICK_TOLERANCE) onSelect(item, event.nativeEvent.clientX, event.nativeEvent.clientY)
    },
  })

  return (
    <group ref={group}>
      <mesh
        onPointerOver={(event) => {
          event.stopPropagation()
          onHover(null)
        }}
      >
        <sphereGeometry args={[coreRadius, 48, 24]} />
        <meshStandardMaterial color="#000000" roughness={0.9} />
      </mesh>

      <MirrorTiles facets={tiles.filter((tile) => !tile.item).map((tile) => tile.facet)} />

      {urls.length > 0 && (
        <ImageTiles
          tiles={tiles.filter((tile) => tile.item?.thumbnailUrl)}
          urls={urls}
          activeId={activeId}
          events={tileEvents}
        />
      )}

      {tiles
        .filter((tile) => tile.item && !tile.item.thumbnailUrl)
        .map(({ facet, item }) => (
          <Tile key={item!.id} facet={facet} hovered={activeId === item!.id} {...tileEvents(item!)}>
            <meshStandardMaterial color={fallbackColor} metalness={0.6} roughness={0.25} />
          </Tile>
        ))}
    </group>
  )
}

function MirrorTiles({ facets }: { facets: Facet[] }) {
  return facets.map((facet, index) => (
    <mesh key={index} geometry={facet.geometry} position={facet.centroid}>
      <meshStandardMaterial color="#ffffff" metalness={1} roughness={0.18} />
    </mesh>
  ))
}

/** Centre-crops any image to a square, like CSS object-fit: cover. */
function coverCrop(texture: Texture) {
  const image = texture.image as { width?: number; height?: number } | undefined
  const aspect = image?.width && image.height ? image.width / image.height : 1
  if (aspect > 1) {
    texture.repeat.set(1 / aspect, 1)
    texture.offset.set((1 - 1 / aspect) / 2, 0)
  } else {
    texture.repeat.set(1, aspect)
    texture.offset.set(0, (1 - aspect) / 2)
  }
}

interface ImageTilesProps {
  tiles: Array<{ facet: Facet; item: Item | null }>
  urls: string[]
  activeId: string | null
  events: (item: Item) => Partial<TileProps>
}

function ImageTiles({ tiles, urls, activeId, events }: ImageTilesProps) {
  const textures = useTexture(urls, (loaded) => {
    for (const texture of loaded as Texture[]) {
      texture.colorSpace = SRGBColorSpace
      coverCrop(texture)
    }
  })

  return tiles.map(({ facet, item }, index) => (
    <Tile key={item!.id} facet={facet} hovered={activeId === item!.id} {...events(item!)}>
      <meshStandardMaterial
        map={textures[index]}
        emissive="#ffffff"
        emissiveMap={textures[index]}
        emissiveIntensity={0.3}
        metalness={0.25}
        roughness={0.35}
      />
    </Tile>
  ))
}

interface TileProps {
  facet: Facet
  hovered: boolean
  children: ReactNode
  onPointerOver?: (event: ThreeEvent<PointerEvent>) => void
  onPointerOut?: (event: ThreeEvent<PointerEvent>) => void
  onClick?: (event: ThreeEvent<MouseEvent>) => void
}

/** A clip tile: lifts out of the ball and glows while hovered. */
function Tile({ facet, hovered, children, ...events }: TileProps) {
  const mesh = useRef<Mesh>(null)
  const lift = useRef(0)

  useFrame((_, delta) => {
    const tile = mesh.current
    if (!tile) return
    lift.current = MathUtils.damp(lift.current, hovered ? HOVER_LIFT : 0, 12, delta)
    tile.position.copy(facet.centroid).addScaledVector(facet.normal, lift.current)
    const material = tile.material as MeshStandardMaterial
    if (material.emissiveMap) {
      material.emissiveIntensity = MathUtils.damp(material.emissiveIntensity, hovered ? 0.75 : 0.3, 12, delta)
    }
  })

  return (
    <mesh ref={mesh} geometry={facet.geometry} position={facet.centroid} {...events}>
      {children}
    </mesh>
  )
}
