import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from 'three'

export interface Facet {
  /** Facet centre on the sphere; the mesh is positioned here. */
  centroid: Vector3
  /** Outward unit normal. */
  normal: Vector3
  /** Triangle relative to the centroid, with UVs mapping the image onto it. */
  geometry: BufferGeometry
}

/** Gap between tiles, as a fraction of the tile size. */
const GROUT = 0.06

/**
 * Low-poly sphere split into separate triangular tiles.
 * detail 1 = 80 facets: big enough for thumbnails to stay readable.
 */
export function createFacets(radius = 1, detail = 1): Facet[] {
  const source = new IcosahedronGeometry(radius, detail)
  const positions = source.getAttribute('position')
  const facets: Facet[] = []

  for (let i = 0; i < positions.count; i += 3) {
    const corners = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(positions, i + k))
    const centroid = new Vector3().add(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3)
    const normal = new Vector3()
      .subVectors(corners[1], corners[0])
      .cross(new Vector3().subVectors(corners[2], corners[0]))
      .normalize()

    const local = corners.map((corner) => corner.sub(centroid).multiplyScalar(1 - GROUT))
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(local.flatMap((v) => v.toArray()), 3))
    // Image triangle: bottom-left, bottom-right, top-centre.
    geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    geometry.computeVertexNormals()

    facets.push({ centroid, normal, geometry })
  }

  source.dispose()
  return facets
}

/**
 * Picks `count` facet indices spread evenly over the sphere
 * (greedy farthest-point sampling), so images do not cluster.
 */
export function spreadFacetIndices(facets: Facet[], count: number): number[] {
  const n = Math.min(count, facets.length)
  if (n === 0) return []

  const chosen = [0]
  const minDistance = facets.map((facet) => facet.centroid.distanceToSquared(facets[0].centroid))

  while (chosen.length < n) {
    let best = -1
    for (let i = 0; i < facets.length; i++) {
      if (best === -1 || minDistance[i] > minDistance[best]) best = i
    }
    chosen.push(best)
    for (let i = 0; i < facets.length; i++) {
      minDistance[i] = Math.min(minDistance[i], facets[i].centroid.distanceToSquared(facets[best].centroid))
    }
  }

  return chosen
}
