/**
 * underTileColliders.ts — restores collision for the parts of a tiles32 tile that sit below its deck.
 *
 * CONFIG.masonry 'plain' loads assets/models/tiles32_shortcol, whose tile_collider was clamped so it
 * stays above world y = 0 (shortcol.cjs, Dec 17). That clamp flattened everything more than 2 native
 * below the deck (ramps: 12) onto one plane, so the arch band under the deck and the central pier
 * have no collider. With the dense stacked layout, upper-layer piers drop through lower walkways,
 * infill caps and cisterns, and the player walks straight through them.
 *
 * These invisible box colliders follow the tiles32_tall tile_collider cross-sections (measured per
 * tile type), parented to the tile so they share its position and rotation, and clipped at y = 0.
 * DCL's glTF import mirrors X, so the box X ranges are the negated glTF ranges (see orbTileColliders.ts).
 * Each band uses the solid cross-section at its BOTTOM, so the boxes stay inside the visible stone
 * and never fill an arch opening.
 */
import { engine, Entity, Transform, MeshCollider, ColliderLayer } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'

/** Local-space rectangle in DCL native units: [x0, x1, z0, z1]. DCL mirrors glTF X, so these are the
 *  tiles32_tall collider cross-sections with X negated (straight deck: glTF x -21..-11 -> DCL x 11..21). */
type Rect = [number, number, number, number]
/** Band from yTop down to yBottom (native, relative to the tile origin) filled with these rectangles. */
type Band = { top: number; bottom: number; rects: Rect[] }

const PIER: Rect = [11, 21, 11, 21]

const STRAIGHT: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const CROSS: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32], [21, 32, 11, 21], [0, 11, 11, 21]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26], [21, 26, 11, 21], [6, 11, 11, 21]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23], [21, 23, 11, 21], [9, 11, 11, 21]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5], [21, 21.5, 11, 21], [10.5, 11, 11, 21]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const FORK: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32], [0, 11, 11, 21]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26], [5.9, 11, 11, 21]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23], [8.8, 11, 11, 21]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5], [10.5, 11, 11, 21]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const TURN: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 32, 11, 20.84], [11, 20.84, 20.84, 32]] },
  { top: -4.3, bottom: -6, rects: [[11, 26.09, 11, 20.84], [11, 20.84, 20.84, 26.09]] },
  { top: -6, bottom: -9, rects: [[11, 23.14, 11, 20.84], [11, 20.84, 20.84, 23.14]] },
  { top: -9, bottom: -12, rects: [[11, 21.5, 11, 20.84], [11, 20.84, 20.84, 21.5]] },
  { top: -12, bottom: -15.5, rects: [[11, 20.84, 11, 20.84]] },
]
// Ramp: the short collider already reaches native -12 and follows the slope, so only the lower part is missing.
const RAMP: Band[] = [
  { top: -12, bottom: -14, rects: [[11, 21, 11, 21]] },
  { top: -14, bottom: -15.5, rects: [PIER] },
]
const TRANS_B: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 27]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const TRANS_A: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 31.8], [21, 27, 27.17, 37]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 5.78, 26.02], [21.75, 27, 27.17, 37]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23.12], [25, 27, 27.17, 37]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.41, 21.39], [26.5, 27, 27.17, 37]] },
  { top: -12, bottom: -15.5, rects: [[11, 21, 10.98, 20.81]] },
]
const TRANS_A_MIRROR: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 31.8], [5, 11, 27.17, 37]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 5.78, 26.02], [5, 10.25, 27.17, 37]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23.12], [5, 7, 27.17, 37]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.41, 21.39], [5, 5.5, 27.17, 37]] },
  { top: -12, bottom: -15.5, rects: [[11, 21, 10.98, 20.81]] },
]

function bandsFor(src: string): { bands: Band[]; pier: Rect } | null {
  const name = src.split('/').pop() ?? ''
  if (name.includes('ruin')) return null // ruin colliders already run down the broken column
  if (name.includes('transition-a-mirror')) return { bands: TRANS_A_MIRROR, pier: [11, 21, 10.98, 20.81] }
  if (name.includes('transition-a')) return { bands: TRANS_A, pier: [11, 21, 10.98, 20.81] }
  if (name.includes('transition-b')) return { bands: TRANS_B, pier: PIER }
  if (name.includes('ramp')) return { bands: RAMP, pier: PIER }
  if (name.includes('cross')) return { bands: CROSS, pier: PIER }
  if (name.includes('fork')) return { bands: FORK, pier: PIER }
  if (name.includes('turn')) return { bands: TURN, pier: [11, 20.84, 11, 20.84] }
  if (name.includes('tile32-cap')) return {
    bands: [
      { top: -2, bottom: -4.3, rects: [[11, 21, 11, 32]] },
      { top: -4.3, bottom: -15.5, rects: [PIER] },
    ],
    pier: PIER,
  }
  if (name.includes('straight')) return { bands: STRAIGHT, pier: PIER }
  return null
}

const tracked: Entity[] = []

function box(parent: Entity, r: Rect, yTop: number, yBottom: number, parentY: number, scale: number): void {
  // Clip at world y = 0 (the reason the short collider exists), in the parent's local units.
  const floorLocal = (0.02 - parentY) / scale
  const bottom = Math.max(yBottom, floorLocal)
  if (yTop - bottom < 0.02) return
  const e = engine.addEntity()
  Transform.create(e, {
    parent,
    position: Vector3.create((r[0] + r[1]) / 2, (yTop + bottom) / 2, (r[2] + r[3]) / 2),
    scale: Vector3.create(r[1] - r[0], yTop - bottom, r[3] - r[2]),
  })
  MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
  tracked.push(e)
}

/**
 * Adds the missing arch-band and pier colliders under one tile entity.
 * parentY: tile origin world Y. scale: tile entity scale (children inherit it).
 * Returns the created entities (already parented; removed with the tile, or by clearUnderTileColliders).
 */
export function addUnderTileColliders(parent: Entity, src: string, parentY: number, scale = 1): Entity[] {
  if (!src.includes('tiles32_shortcol/')) return []
  const spec = bandsFor(src)
  if (!spec) return []
  const before = tracked.length
  for (const b of spec.bands) for (const r of b.rects) box(parent, r, b.top, b.bottom, parentY, scale)
  // Central pier from the arch springing down to the ground.
  box(parent, spec.pier, -15.5, -1e6, parentY, scale)
  return tracked.slice(before)
}

/** Removes every under-tile collider still alive (call when the level or city buildings are cleared). */
export function clearUnderTileColliders(): void {
  for (const e of tracked) if (Transform.getOrNull(e)) engine.removeEntity(e)
  tracked.length = 0
}

