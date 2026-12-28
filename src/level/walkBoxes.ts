import { CELL, MAZE_ORIGIN, Placed, TILE_SCALE } from './generator'
import { Dir, E, N, OPP, S, W, openingsAt } from './tiles'

type Lat = 0 | 1
const HALF_CELL = CELL / 2
const PIER_HALF = 5 * TILE_SCALE
const DECK_TOP = 0.25 * TILE_SCALE
const ARCH_BAND = 15.5 * TILE_SCALE
export interface WalkBox { x0: number; x1: number; z0: number; z1: number }

export function cellCenter(lat: Lat, gx: number, gz: number): { x: number; z: number } {
  const off = lat === 1 ? CELL : HALF_CELL
  return { x: MAZE_ORIGIN + gx * CELL + off, z: MAZE_ORIGIN + gz * CELL + off }
}

export function tileWalkBoxes(p: Placed): WalkBox[] {
  const lat: Lat = p.lat ? 1 : 0
  const { x: cx, z: cz } = cellCenter(lat, p.x, p.z)
  const boxes: WalkBox[] = [{ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz - PIER_HALF, z1: cz + PIER_HALF }]
  const dirs: Dir[] = p.kind === 'transition-b'
    ? [OPP[p.r as Dir], p.r as Dir]
    : [...openingsAt(p.type, p.r)]
  for (const d of dirs) {
    if (d === N) boxes.push({ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz + PIER_HALF, z1: cz + HALF_CELL })
    else if (d === S) boxes.push({ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz - HALF_CELL, z1: cz - PIER_HALF })
    else if (d === E) boxes.push({ x0: cx + PIER_HALF, x1: cx + HALF_CELL, z0: cz - PIER_HALF, z1: cz + PIER_HALF })
    else if (d === W) boxes.push({ x0: cx - HALF_CELL, x1: cx - PIER_HALF, z0: cz - PIER_HALF, z1: cz + PIER_HALF })
  }
  return boxes
}

/** Cisterns occupy open vaulted chambers at rimY. Same-level or lower walkways
 * and landmarks cannot cut through the basin. Upper-layer tiles whose arches
 * clear the rim ARE allowed to drop their central piers straight through the
 * cistern interior (Basilica Cistern effect). */
export function cisternIsClear(openings: WalkBox[], rimY: number, tiles: Placed[],
  landmarks: { x: number; z: number }[]): boolean {
  const hits = (b: WalkBox) => openings.some(a =>
    b.x0 < a.x1 && b.x1 > a.x0 && b.z0 < a.z1 && b.z1 > a.z0)
  if (landmarks.some(p => hits({ x0: p.x - 22, x1: p.x + 22, z0: p.z - 22, z1: p.z + 22 }))) return false
  for (const tile of tiles) {
    const boxes = tileWalkBoxes(tile)
    const tileTop = tile.y + DECK_TOP
    if (tileTop <= rimY + 0.01) {
      if (boxes.some(hits)) return false
    } else {
      // Upper tile: its central pier may stand inside the cistern, provided its arch clears the rim.
      if (boxes.some(hits) && tile.y - ARCH_BAND < rimY + 2.0) return false
    }
  }
  return true
}
