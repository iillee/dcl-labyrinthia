/**
 * cisternPick.ts — deterministic cistern sites. Pure: no engine imports, so headless scripts can call it.
 *
 * A cistern starts as a 4-sided level hole. Neighbouring holes on the same deck join into one larger
 * cistern, up to CONFIG.cisterns.maxHoles, when every outer arch can take a wall. Shared sides stay open
 * and the water continues under that walkway. Bowl holes are left open.
 */
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, TILE_SCALE, Placed } from './generator'
import { tileWalkBoxes, cisternIsClear } from './walkBoxes'
import { findVoidCandidates, Void } from './voids'

const HALF = CELL / 2
/** Native half-thickness of the infill (back x=0 .. moulding x=10) at TILE_SCALE. */
const HALF_THICK = 5 * TILE_SCALE
const PIER = 5 * TILE_SCALE
/** Keep the wall test off the pier faces at each end of the arch. */
const WALL_INSET = 1.5

type Bay = Pick<Void, 'corner' | 'walkTopY' | 'deckLevel'>

export interface CisternPick {
  holes: Bay[]
  walls: Array<{ x: number; y: number; z: number; r: number }>
  /** Water rectangles: each hole, plus the strip under a walkway that joins two holes. */
  pools: Array<{ x: number; z: number; sx: number; sz: number }>
  center: { x: number; z: number }
  walkTopY: number
  deckLevel: number
}

const holeKey = (h: Bay) => `${h.corner.lat}:${h.corner.a}:${h.corner.b}`

/** Lattice corner of the hole. Void.center can shift if the pink box was trimmed. */
export function holeXZ(h: Bay): { x: number; z: number } {
  return {
    x: h.corner.a * CELL + MAZE_ORIGIN + (h.corner.lat ? HALF : 0),
    z: h.corner.b * CELL + MAZE_ORIGIN + (h.corner.lat ? HALF : 0),
  }
}

function tileCenter(p: Placed): { x: number; z: number } {
  return {
    x: p.x * CELL + HALF + MAZE_ORIGIN + (p.lat ? HALF : 0),
    z: p.z * CELL + HALF + MAZE_ORIGIN + (p.lat ? HALF : 0),
  }
}

function rotateLocal(x: number, z: number, r: number): [number, number] {
  switch (((r % 4) + 4) % 4) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

/** World XZ rectangle of one placed infill, inset so the end piers do not count as a crossing. */
function wallFootprint(w: { x: number; z: number; r: number }): { x0: number; x1: number; z0: number; z1: number } {
  const corners: Array<[number, number]> = [[0, -11], [0, 11], [-10, -11], [-10, 11]]
  const xs: number[] = [], zs: number[] = []
  for (const [lx, lz] of corners) {
    const [rx, rz] = rotateLocal(lx, lz, w.r)
    xs.push(w.x + rx * TILE_SCALE)
    zs.push(w.z + rz * TILE_SCALE)
  }
  return {
    x0: Math.min(...xs) + WALL_INSET, x1: Math.max(...xs) - WALL_INSET,
    z0: Math.min(...zs) + WALL_INSET, z1: Math.max(...zs) - WALL_INSET,
  }
}

const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: { x0: number; x1: number; z0: number; z1: number }) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1

/** True when another tile's path or pier passes through the arch under this wall. The two tiles that form the arch are ignored. */
function pathCutsUnder(w: { x: number; y: number; z: number; r: number }, side: Placed[], tiles: Placed[]): boolean {
  const foot = wallFootprint(w)
  for (const p of tiles) {
    if (side.includes(p)) continue
    const c = tileCenter(p)
    const pier = { x0: c.x - PIER, x1: c.x + PIER, z0: c.z - PIER, z1: c.z + PIER }
    // A pier standing in the opening, or any other walkway whose deck covers this arch.
    if (overlaps(foot, pier)) return true
    for (const box of tileWalkBoxes(p)) if (overlaps(foot, box)) return true
  }
  return false
}

type SideName = 'W' | 'E' | 'S' | 'N'
const SIDE_STEP: Record<SideName, [number, number]> = { W: [-1, 0], E: [1, 0], S: [0, -1], N: [0, 1] }

/** One arch wall. Null if the side tiles are missing or a path already cuts under that arch. */
function wallOn(hole: Bay, side: SideName, tiles: Placed[]): { wall: CisternPick['walls'][number]; ta: Placed; tb: Placed } | null {
  const lat = hole.corner.lat
  const a = hole.corner.a, b = hole.corner.b
  const at = (x: number, z: number) => tiles.find(p => (p.lat ? 1 : 0) === lat && p.x === x && p.z === z)
  // Side tiles from voids.ts SIDES. Entity origin is the back face; the mesh runs toward local -X.
  const spec: Record<SideName, { ta: Placed | undefined; tb: Placed | undefined; r: number; back: 'x-' | 'x+' | 'z-' | 'z+' }> = {
    W: { ta: at(a - 1, b - 1), tb: at(a - 1, b), r: 2, back: 'x-' },
    E: { ta: at(a, b - 1), tb: at(a, b), r: 0, back: 'x+' },
    S: { ta: at(a - 1, b - 1), tb: at(a, b - 1), r: 1, back: 'z-' },
    N: { ta: at(a - 1, b), tb: at(a, b), r: 3, back: 'z+' },
  }
  const s = spec[side]
  if (!s.ta || !s.tb) return null
  const ca = tileCenter(s.ta), cb = tileCenter(s.tb)
  const mx = (ca.x + cb.x) / 2, mz = (ca.z + cb.z) / 2
  const y = Math.min(s.ta.y, s.tb.y)
  let x = mx, z = mz
  if (s.back === 'x-') x = mx - HALF_THICK
  else if (s.back === 'x+') x = mx + HALF_THICK
  else if (s.back === 'z-') z = mz - HALF_THICK
  else z = mz + HALF_THICK
  const wall = { x, y, z, r: s.r }
  if (pathCutsUnder(wall, [s.ta, s.tb], tiles)) return null
  return { wall, ta: s.ta, tb: s.tb }
}

function poolsFor(holes: Bay[]): CisternPick['pools'] {
  const pools: CisternPick['pools'] = []
  const span = CONFIG.cisterns.waterSize
  const gap = CELL - span
  // Meet both hole edges without coplanar overlap.
  const join = gap
  for (const h of holes) {
    const c = holeXZ(h)
    pools.push({ x: c.x, z: c.z, sx: span, sz: span })
  }
  const set = new Set(holes.map(holeKey))
  for (const h of holes) {
    const c = holeXZ(h)
    const east = holes.find(o => o.corner.lat === h.corner.lat && o.corner.a === h.corner.a + 1 && o.corner.b === h.corner.b)
    const north = holes.find(o => o.corner.lat === h.corner.lat && o.corner.a === h.corner.a && o.corner.b === h.corner.b + 1)
    if (east && set.has(holeKey(east))) {
      const e = holeXZ(east)
      pools.push({ x: (c.x + e.x) / 2, z: c.z, sx: join, sz: span })
    }
    if (north && set.has(holeKey(north))) {
      const n = holeXZ(north)
      pools.push({ x: c.x, z: (c.z + n.z) / 2, sx: span, sz: join })
    }
  }
  return pools
}

/** Outer walls of a group. Shared sides stay open so the holes read as one cistern. */
function wallsForGroup(holes: Bay[], tiles: Placed[]): CisternPick['walls'] | null {
  const set = new Set(holes.map(holeKey))
  const walls: CisternPick['walls'] = []
  for (const h of holes) {
    for (const side of ['W', 'E', 'S', 'N'] as SideName[]) {
      const [da, db] = SIDE_STEP[side]
      if (set.has(`${h.corner.lat}:${h.corner.a + da}:${h.corner.b + db}`)) continue
      const hit = wallOn(h, side, tiles)
      if (!hit) return null
      walls.push(hit.wall)
    }
  }
  return walls
}

function groupCenter(holes: Bay[]): { x: number; z: number } {
  const pts = holes.map(holeXZ)
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    z: pts.reduce((s, p) => s + p.z, 0) / pts.length,
  }
}

// Carving removes the inner decks, so the individual bays no longer
// satisfy findVoidCandidates. Use the generator's exact outer boundary.
export function carvedPool(cells: {x:number; z:number}[], lat: 0 | 1,
  deckLevel: number, walkTopY: number, tiles: Placed[]): CisternPick | null {
  const origin = MAZE_ORIGIN + lat * HALF
  const holes = cells.map(c => ({
    corner: { lat, a: (c.x - origin) / CELL, b: (c.z - origin) / CELL },
    deckLevel, walkTopY,
  }))
  const walls = wallsForGroup(holes, tiles)
  if (!walls) return null
  return { holes, walls, pools: poolsFor(holes), center: groupCenter(holes), walkTopY, deckLevel }
}

function extentOf(pools: CisternPick['pools']): number {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const p of pools) {
    x0 = Math.min(x0, p.x - p.sx / 2); x1 = Math.max(x1, p.x + p.sx / 2)
    z0 = Math.min(z0, p.z - p.sz / 2); z1 = Math.max(z1, p.z + p.sz / 2)
  }
  return Math.max(x1 - x0, z1 - z0) / 2
}

/** Deterministic cistern sites for this layout. Pure: no engine. */
export function pickCisterns(tiles: Placed[], seed: number, bowls: Array<{ x: number; z: number }>, stageWaters: number[], reserved: CisternPick[] = []): CisternPick[] {
  const cfg = CONFIG.cisterns
  if (!cfg.enabled || cfg.count <= 0) return []
  const voidCfg = { ...CONFIG.voids, minSides: 4, heightTol: 0.4, minQuality: -1, bonusQuality: -1, minSpacing: 0, targetCount: 999, maxCount: 999 }
  const holes = findVoidCandidates(tiles, seed, voidCfg as typeof CONFIG.voids).filter(h => h.sides >= 3.99)
  const clear = cfg.bowlClear
  const open = holes.filter(h => !bowls.some(b => Math.hypot(b.x - h.center.x, b.z - h.center.z) < clear))
  // Prefer holes the drain reveals: rim under the starting water, still above the last stage.
  const last = stageWaters.length ? stageWaters[stageWaters.length - 1] : CONFIG.water.y
  const start = stageWaters.length ? stageWaters[0] : CONFIG.water.y
  const drop = cfg.waterDrop
  // Pool must sit clear of the water stage that first drops below the rim, or the cistern stays hidden.
  const waterOk = (h: Void) => {
    if (h.walkTopY <= last + 2 || h.walkTopY >= start + 4) return false
    const poolY = h.walkTopY - drop
    const below = stageWaters.filter(w => w < h.walkTopY - 0.4)
    const reveal = below.length ? Math.max(...below) : last
    return poolY > reveal + 0.4
  }
  const candidates = open.filter(h => (h.deckLevel === 6 || h.deckLevel === 4) && waterOk(h))
  const built: Array<CisternPick & { quality: number; spawnDist: number; extent: number }> = []
  const emit = (group: Void[], walls: CisternPick['walls']) => {
    const pools = poolsFor(group)
    const boxes = pools.map(p => ({
      x0: p.x - p.sx / 2, x1: p.x + p.sx / 2,
      z0: p.z - p.sz / 2, z1: p.z + p.sz / 2,
    }))
    if (!cisternIsClear(boxes, group[0].walkTopY, tiles, bowls)) return
    built.push({
      holes: group, walls, pools, center: groupCenter(group), walkTopY: group[0].walkTopY, deckLevel: group[0].deckLevel,
      quality: Math.max(...group.map(h => h.quality)), spawnDist: Math.min(...group.map(h => h.spawnDist)), extent: extentOf(pools),
    })
  }
  // Every connected group up to maxHoles whose outer arches can take a wall. A bigger cluster stays
  // available as smaller cisterns instead of swallowing the deck.
  const maxHoles = Math.max(1, cfg.maxHoles)
  const byKey = new Map(candidates.map(h => [holeKey(h), h]))
  const seenGroup = new Set<string>()
  const consider = (group: Void[]) => {
    const id = group.map(holeKey).sort().join('|')
    if (seenGroup.has(id)) return
    seenGroup.add(id)
    const walls = wallsForGroup(group, tiles)
    if (walls) emit(group, walls)
    if (group.length >= maxHoles) return
    const set = new Set(group.map(holeKey))
    for (const h of group) {
      for (const side of ['W', 'E', 'S', 'N'] as SideName[]) {
        const [da, db] = SIDE_STEP[side]
        const nb = byKey.get(`${h.corner.lat}:${h.corner.a + da}:${h.corner.b + db}`)
        if (!nb || set.has(holeKey(nb)) || nb.deckLevel !== h.deckLevel || Math.abs(nb.walkTopY - h.walkTopY) > 0.2) continue
        consider(group.concat(nb))
      }
    }
  }
  for (const h of candidates) consider([h])
  // More holes first, then the tighter footprint, so a square join beats a long run of the same size.
  built.sort((p, q) => q.holes.length - p.holes.length || p.extent - q.extent || q.quality - p.quality || p.spawnDist - q.spawnDist)
  const chosen: typeof built = reserved.map(p => ({ ...p, extent: extentOf(p.pools), quality: 0, spawnDist: 0 }))
  const used = new Set(reserved.flatMap(p => p.holes.map(holeKey)))
  const far = (c: (typeof built)[number]) =>
    c.holes.every(h => !used.has(holeKey(h))) &&
    chosen.every(o => Math.hypot(o.center.x - c.center.x, o.center.z - c.center.z) >= Math.max(cfg.minSpacing, o.extent + c.extent + 24))
  const take = (c: (typeof built)[number]) => {
    chosen.push(c)
    for (const h of c.holes) used.add(holeKey(h))
  }
  const decks = [...new Set(built.map(c => c.deckLevel))].sort((p, q) => q - p)
  for (const deck of decks) {
    if (chosen.length >= cfg.count) break
    const hit = built.find(c => c.deckLevel === deck && far(c))
    if (hit) take(hit)
  }
  for (const c of built) {
    if (chosen.length >= cfg.count) break
    if (!far(c)) continue
    take(c)
  }
  return chosen.map(({ quality, spawnDist, extent, ...pick }) => pick)
}
