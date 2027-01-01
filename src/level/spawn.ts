/**
 * spawn.ts — Layer 1 spawn: where the player stands after each level build (first load and every seed change).
 *
 * Layer 1 = the top pink-zone level = deck levels top and top-1 (CONFIG.voids.levelBands[0], counted down from the
 * highest deck). The spawn is always on a real tile surface:
 *   1. Candidates: flat tiles (no ramps, no transitions) on the highest deck that has any, else flat tiles one deck lower.
 *   2. Ideal spot: on those tiles, the walkway point (tile centre square or an arm) nearest the Layer 1 pink zone box,
 *      at least EDGE_CLEAR m inside the walkway edge and not inside the pink box.
 *   3. Spawn = the ideal spot itself (on that tile's walkway surface, EDGE_CLEAR m inside its edge). If the ideal spot
 *      were more than MAX_IDEAL_DIST m from its tile, the next best tile's centre would be used instead (cannot happen
 *      with 64 m cells: any walkway point is within ~32 m of its tile centre).
 *   4. No pink zone: the Layer 1 tile centre nearest the scene centre.
 * Height: tile surface (p.y + deck top 0.5) + 1 m. Pure and deterministic: same tiles + seed → same spawn.
 */
import { CONFIG } from '../config'
import { Placed, CELL, MAZE_ORIGIN, STEP, MIN_Y, STACK_DROP, TILE_SCALE, GRID_W } from './generator'
import { openingsAt, DX, DZ, Dir } from './tiles'
import { findLevelVoids, topDeckLevel } from './levelVoids'

export interface SpawnPick {
  pos: { x: number; y: number; z: number }
  tile: Placed
  /** Deck level (L index) of the spawn tile. */
  deckLevel: number
  topDeckLevel: number
  /** Ideal spot (walkway point nearest the pink zone), if a pink zone exists. */
  ideal: { x: number; z: number } | null
  /** Planar metres from the spawn to the ideal spot. */
  idealDist: number
  /** Planar metres from the spawn to the pink zone box edge (0 = inside). */
  pinkDist: number
  pink: { x: number; z: number; sx: number; sz: number } | null
  note: string
}

const HALF = CELL / 2
const ARM_HALF_W = 5 * TILE_SCALE      // walkway arms are 10 m each side of the centre line (20 m wide)
const DECK_TOP = 0.25 * TILE_SCALE     // walkway surface above the tile origin (0.5 m)
const FEET = 1.0                       // spawn this far above the surface
const EDGE_CLEAR = 3                   // ideal spot stays this far inside the walkway edge
const MAX_IDEAL_DIST = 40              // a walkway point is at most ~32 m from its own tile centre
const SAMPLE = 1                       // ideal-spot search step, metres

type Rect = { x0: number; x1: number; z0: number; z1: number }
const lvlOf = (p: Placed) => Math.round((p.y + STACK_DROP - MIN_Y) / STEP)
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
const centreOf = (p: Placed) => ({
  x: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
  z: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
})

/** Walkway rectangles of a flat tile, shrunk by EDGE_CLEAR. */
function walkRects(p: Placed): Rect[] {
  const c = centreOf(p), w = ARM_HALF_W - EDGE_CLEAR
  const out: Rect[] = [{ x0: c.x - w, x1: c.x + w, z0: c.z - w, z1: c.z + w }]
  for (const d of openingsAt(p.type, p.r)) {
    const dir = d as Dir
    const ax = c.x + DX[dir] * (HALF - EDGE_CLEAR), az = c.z + DZ[dir] * (HALF - EDGE_CLEAR)
    const xs = [c.x, ax], zs = [c.z, az]
    out.push(DX[dir] !== 0
      ? { x0: Math.min(...xs), x1: Math.max(...xs), z0: c.z - w, z1: c.z + w }
      : { x0: c.x - w, x1: c.x + w, z0: Math.min(...zs), z1: Math.max(...zs) })
  }
  return out
}

const inRect = (r: Rect, x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1
/** Planar distance from (x, z) to a box centred at (bx, bz) with size sx × sz; 0 inside. */
function boxDist(x: number, z: number, bx: number, bz: number, sx: number, sz: number): number {
  const dx = Math.max(Math.abs(x - bx) - sx / 2, 0), dz = Math.max(Math.abs(z - bz) - sz / 2, 0)
  return Math.hypot(dx, dz)
}

export type PinkBox = { x: number; z: number; sx: number; sz: number }

/** pinkGiven: the Layer 1 pink zone already found by session.ts (undefined = find it here; null = none). */
export function pickLayer1Spawn(tiles: Placed[], seed: number, pinkGiven?: PinkBox | null): SpawnPick | null {
  if (!tiles.length) return null
  const top = topDeckLevel(tiles)
  const bandLo = top - Math.max(...(CONFIG.voids.levelBands[0] ?? [1]))
  const flat = tiles.filter(p => !isRamp(p) && !p.kind)
  // Highest deck (top, or top-1 if the top has only ramp ends) with flat tiles; never below Layer 1 unless nothing else.
  let deck = top
  while (deck > bandLo && !flat.some(p => lvlOf(p) === deck)) deck--
  let cands = flat.filter(p => lvlOf(p) === deck)
  let note = 'highest deck L' + deck
  if (!cands.length) { cands = flat.filter(p => lvlOf(p) >= bandLo); note = 'no flat tile on the highest decks: any flat Layer 1 tile' }
  if (!cands.length) { cands = flat.length ? flat : tiles; deck = Math.max(...cands.map(lvlOf)); cands = cands.filter(p => lvlOf(p) === deck); note = 'no flat Layer 1 tile: highest flat deck L' + deck }

  let pink: SpawnPick['pink'] = pinkGiven ?? null
  if (pinkGiven === undefined) try {
    if (CONFIG.voids.enabled && CONFIG.voids.perLevel) {
      const pz = findLevelVoids(tiles, seed, CONFIG.voids).picks.find(v => v.level === 0)
      if (pz) pink = { x: pz.center.x, z: pz.center.z, sx: pz.size.x, sz: pz.size.z }
    }
  } catch { pink = null }

  const sceneC = GRID_W * CELL / 2 + MAZE_ORIGIN
  const targetDist = (x: number, z: number) => pink ? boxDist(x, z, pink.x, pink.z, pink.sx, pink.sz) : Math.hypot(x - sceneC, z - sceneC)
  const insidePink = (x: number, z: number) => !!pink && Math.abs(x - pink.x) < pink.sx / 2 && Math.abs(z - pink.z) < pink.sz / 2

  // Ideal spot: sampled walkway points, nearest to the pink box (outside it).
  let ideal: { x: number; z: number } | null = null, idealTile: Placed | null = null, bestD = Infinity
  for (const p of cands) {
    for (const r of walkRects(p)) {
      for (let x = r.x0; x <= r.x1 + 1e-6; x += SAMPLE) for (let z = r.z0; z <= r.z1 + 1e-6; z += SAMPLE) {
        if (insidePink(x, z)) continue
        const d = targetDist(x, z)
        if (d < bestD - 1e-6) { bestD = d; ideal = { x, z }; idealTile = p }
      }
    }
  }
  if (!pink) { ideal = null; idealTile = null }

  // Spawn: on the ideal spot itself; without a pink zone, the candidate tile centre nearest the scene centre.
  let p: Placed, x: number, z: number, idealDist = 0
  if (ideal && idealTile) {
    p = idealTile; x = ideal.x; z = ideal.z
    const c = centreOf(p)
    if (Math.hypot(c.x - x, c.z - z) > MAX_IDEAL_DIST) {
      const alt = cands.filter(q => q !== p).map(q => ({ q, c: centreOf(q) })).sort((a, b) => Math.hypot(a.c.x - x, a.c.z - z) - Math.hypot(b.c.x - x, b.c.z - z))[0]
      if (alt) { p = alt.q; idealDist = Math.hypot(alt.c.x - x, alt.c.z - z); x = alt.c.x; z = alt.c.z; note += '; ideal far from its tile: next best tile' }
    }
  } else {
    const ranked = cands.map((q, i) => { const c = centreOf(q); return { q, i, c, d: Math.hypot(c.x - sceneC, c.z - sceneC) } }).sort((a, b) => a.d - b.d || a.i - b.i)
    p = ranked[0].q; x = ranked[0].c.x; z = ranked[0].c.z
  }
  return {
    pos: { x, y: p.y + DECK_TOP + FEET, z },
    tile: p, deckLevel: lvlOf(p), topDeckLevel: top,
    ideal, idealDist,
    pinkDist: pink ? boxDist(x, z, pink.x, pink.z, pink.sx, pink.sz) : -1,
    pink, note: note + (pink ? '' : '; no Layer 1 pink zone'),
  }
}

