/**
 * cisternPick.ts — deterministic large columned cistern sites. Pure: no engine imports.
 *
 * Scans all 4-sided framed deck holes directly (instead of findVoidCandidates, which rejects holes
 * containing upper piers), so upper-layer tile piers dropping straight into the cistern interior are
 * explicitly welcome (Basilica Cistern vibe!). Neighbouring holes on the same deck join into large
 * vaulted chambers (2x2, 2x3, 3x3, up to CONFIG.cisterns.maxHoles) with arch-infill walls only on
 * the outer perimeter arches. Each seed gets a deterministic mix of shallow walkable cistern halls
 * and deeper flooded basins.
 */
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, MIN_Y, STACK_DROP, STEP, TILE_SCALE, Placed } from './generator'
import { tileWalkBoxes, cisternIsClear } from './walkBoxes'
import { DX, DZ, Dir, E, N, OPP, S, W as WDIR, highDirAt, openingsAt } from './tiles'
import { Void } from './voids'

const HALF = CELL / 2
const DECK_TOP = 0.25 * TILE_SCALE
/** Native half-thickness of the infill (back x=0 .. moulding x=10) at TILE_SCALE. */
const HALF_THICK = 5 * TILE_SCALE
const PIER = 5 * TILE_SCALE
/** Keep the wall test off the pier faces at each end of the arch. */
const WALL_INSET = 1.5

type Bay = Pick<Void, 'corner' | 'walkTopY' | 'deckLevel'>

export type CisternKind = 'shallow' | 'deep'

export interface CisternPick {
  holes: Bay[]
  walls: Array<{ x: number; y: number; z: number; r: number }>
  /** Water rectangles: each hole, plus the strip under a walkway that joins two holes. */
  pools: Array<{ x: number; z: number; sx: number; sz: number }>
  center: { x: number; z: number }
  walkTopY: number
  deckLevel: number
  /** 'shallow' = walkable stone floor with ankle-deep water; 'deep' = flooded swim basin. */
  kind?: CisternKind
  /** Number of upper-layer tile piers standing inside this cistern chamber. */
  pillars?: number
}

const holeKey = (h: Bay) => `${h.corner.lat}:${h.corner.a}:${h.corner.b}`

/** Lattice corner of the hole. */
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

/** True when another tile's pier passes through this wall or a same/lower walkway cuts under this arch. */
function pathCutsUnder(w: { x: number; y: number; z: number; r: number }, side: Placed[], tiles: Placed[]): boolean {
  const foot = wallFootprint(w)
  for (const p of tiles) {
    if (side.includes(p)) continue
    const c = tileCenter(p)
    const pier = { x0: c.x - PIER, x1: c.x + PIER, z0: c.z - PIER, z1: c.z + PIER }
    if (overlaps(foot, pier)) return true
    if (p.y <= w.y + 0.5) {
      for (const box of tileWalkBoxes(p)) if (overlaps(foot, box)) return true
    }
  }
  return false
}

type SideName = 'W' | 'E' | 'S' | 'N'
const SIDE_STEP: Record<SideName, [number, number]> = { W: [-1, 0], E: [1, 0], S: [0, -1], N: [0, 1] }

function wallOn(hole: Bay, side: SideName, tiles: Placed[]): { wall: CisternPick['walls'][number]; ta: Placed; tb: Placed } | null {
  const lat = hole.corner.lat
  const a = hole.corner.a, b = hole.corner.b
  const at = (x: number, z: number) => tiles.find(p => (p.lat ? 1 : 0) === lat && p.x === x && p.z === z)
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
      pools.push({ x: (c.x + e.x) / 2, z: c.z, sx: gap, sz: span })
    }
    if (north && set.has(holeKey(north))) {
      const n = holeXZ(north)
      pools.push({ x: c.x, z: (c.z + n.z) / 2, sx: span, sz: gap })
    }
  }
  return pools
}

/** Outer walls of a group. Shared interior sides stay open so the holes read as one grand cistern. */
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

/** Count upper-layer tile piers landing inside this cistern's open basin. */
export function countCisternPillars(pools: CisternPick['pools'], walkTopY: number, tiles: Placed[]): number {
  const boxes = pools.map(p => ({ x0: p.x - p.sx / 2, x1: p.x + p.sx / 2, z0: p.z - p.sz / 2, z1: p.z + p.sz / 2 }))
  let count = 0
  for (const t of tiles) {
    if (t.y <= walkTopY + 0.5) continue
    const c = tileCenter(t)
    const pier = { x0: c.x - PIER, x1: c.x + PIER, z0: c.z - PIER, z1: c.z + PIER }
    if (boxes.some(b => overlaps(b, pier))) count++
  }
  return count
}

export function carvedPool(cells: { x: number; z: number }[], lat: 0 | 1,
  deckLevel: number, walkTopY: number, tiles: Placed[]): CisternPick | null {
  const origin = MAZE_ORIGIN + lat * HALF
  const holes = cells.map(c => ({
    corner: { lat, a: (c.x - origin) / CELL, b: (c.z - origin) / CELL },
    deckLevel, walkTopY,
  }))
  const walls = wallsForGroup(holes, tiles)
  if (!walls) return null
  const pools = poolsFor(holes)
  return {
    holes, walls, pools, center: groupCenter(holes), walkTopY, deckLevel,
    kind: 'deep',
    pillars: countCisternPillars(pools, walkTopY, tiles),
  }
}

function extentOf(pools: CisternPick['pools']): number {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const p of pools) {
    x0 = Math.min(x0, p.x - p.sx / 2); x1 = Math.max(x1, p.x + p.sx / 2)
    z0 = Math.min(z0, p.z - p.sz / 2); z1 = Math.max(z1, p.z + p.sz / 2)
  }
  return Math.max(x1 - x0, z1 - z0) / 2
}

/** Find all 4-sided flat framed bays on target deck levels, allowing upper-layer piers inside! */
function scanFramedBays(tiles: Placed[], levels: readonly number[]): Array<Bay & { center: { x: number; z: number } }> {
  const byCell = new Map<string, Placed>()
  for (const t of tiles) {
    if (t.type === 'ramp' || t.kind === 'transition-b') continue
    byCell.set(`${t.lat ? 1 : 0}:${t.x}:${t.z}`, t)
  }
  const seen = new Set<string>()
  const out: Array<Bay & { center: { x: number; z: number } }> = []
  for (const t of tiles) {
    if (t.type === 'ramp' || t.kind === 'transition-b') continue
    const lat: 0 | 1 = t.lat ? 1 : 0
    const lv = Math.round((t.y + STACK_DROP - MIN_Y) / STEP)
    if (!levels.includes(lv)) continue
    for (const [da, db] of [[0, 0], [1, 0], [0, 1], [1, 1]] as Array<[number, number]>) {
      const a = t.x + da, b = t.z + db
      const k = `${lat}:${a}:${b}`
      if (seen.has(k)) continue
      seen.add(k)
      const sw = byCell.get(`${lat}:${a - 1}:${b - 1}`)
      const se = byCell.get(`${lat}:${a}:${b - 1}`)
      const nw = byCell.get(`${lat}:${a - 1}:${b}`)
      const ne = byCell.get(`${lat}:${a}:${b}`)
      if (!sw || !se || !nw || !ne) continue
      if (Math.round((sw.y + STACK_DROP - MIN_Y) / STEP) !== lv || Math.round((se.y + STACK_DROP - MIN_Y) / STEP) !== lv ||
          Math.round((nw.y + STACK_DROP - MIN_Y) / STEP) !== lv || Math.round((ne.y + STACK_DROP - MIN_Y) / STEP) !== lv) continue
      const oSW = openingsAt(sw.type, sw.r), oSE = openingsAt(se.type, se.r)
      const oNW = openingsAt(nw.type, nw.r), oNE = openingsAt(ne.type, ne.r)
      // All 4 perimeter edges must be joined by reciprocal arms
      if (!(oSW.has(E) && oSE.has(WDIR) && oNW.has(E) && oNE.has(WDIR) &&
            oSW.has(N) && oNW.has(S) && oSE.has(N) && oNE.has(S))) continue
      const bay: Bay = { corner: { lat, a, b }, deckLevel: lv, walkTopY: sw.y + DECK_TOP }
      out.push({ ...bay, center: holeXZ(bay) })
    }
  }
  return out
}

/** Deterministic large columned cistern sites for this layout. Pure: no engine. */
export function pickCisterns(tiles: Placed[], seed: number, bowls: Array<{ x: number; z: number }>, stageWaters: number[], reserved: CisternPick[] = [],
  levels: readonly number[] = [4, 2]): CisternPick[] {
  const cfg = CONFIG.cisterns
  if (!cfg.enabled || cfg.count <= 0) return []
  const bays = scanFramedBays(tiles, levels)
  const clear = cfg.bowlClear
  const open = bays.filter(h => !bowls.some(b => Math.hypot(b.x - h.center.x, b.z - h.center.z) < clear))
  const last = stageWaters.length ? stageWaters[stageWaters.length - 1] : CONFIG.water.y
  const start = stageWaters.length ? stageWaters[0] : CONFIG.water.y
  const drop = cfg.waterDrop
  const waterOk = (h: Bay) => {
    if (h.walkTopY <= last + 2 || h.walkTopY >= start + 4) return false
    const poolY = h.walkTopY - drop
    const below = stageWaters.filter(w => w < h.walkTopY - 0.4)
    const reveal = below.length ? Math.max(...below) : last
    return poolY > reveal + 0.4
  }
  const candidates = open.filter(waterOk)
  const built: Array<CisternPick & { extent: number; order: number }> = []
  const seenGroup = new Set<string>()
  const hash01 = (a: number, b: number, c: number) => {
    let x = Math.imul(seed ^ (a * 374761393) ^ (b * 668265263) ^ (c * 2147483647), 0x45d9f3b)
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296
  }
  const emit = (group: Bay[]) => {
    const id = group.map(holeKey).sort().join('|')
    if (seenGroup.has(id)) return
    seenGroup.add(id)
    const walls = wallsForGroup(group, tiles)
    if (!walls) return
    const pools = poolsFor(group)
    const span = CONFIG.cisterns.waterSize / 2
    // Check only the open 44x44 hole interiors (the 20x44 joining strips intentionally run under shared rim arches).
    const holeBoxes = group.map(h => {
      const c = holeXZ(h)
      return { x0: c.x - span, x1: c.x + span, z0: c.z - span, z1: c.z + span }
    })
    if (!cisternIsClear(holeBoxes, group[0].walkTopY, tiles, bowls)) return
    built.push({
      holes: group, walls, pools, center: groupCenter(group), walkTopY: group[0].walkTopY, deckLevel: group[0].deckLevel,
      pillars: countCisternPillars(pools, group[0].walkTopY, tiles),
      extent: extentOf(pools),
      order: hash01(group[0].corner.lat, group[0].corner.a, group[0].corner.b + group.length * 17),
    })
  }

  const maxHoles = Math.max(1, cfg.maxHoles)
  const byKey = new Map(candidates.map(h => [holeKey(h), h]))

  // 1. Rectangular multi-hole chamber templates (3x3, 2x4, 4x2, 2x3, 3x2, 2x2, 1x3, 3x1, 1x2, 2x1, 1x1)
  const rects: Array<[number, number]> = [[3, 3], [2, 4], [4, 2], [2, 3], [3, 2], [2, 2], [1, 3], [3, 1], [1, 2], [2, 1], [1, 1]]
  for (const h of candidates) {
    for (const [w, d] of rects) {
      if (w * d > maxHoles) continue
      const grp: Bay[] = []
      let ok = true
      for (let dx = 0; dx < w && ok; dx++) {
        for (let dz = 0; dz < d && ok; dz++) {
          const nb = byKey.get(`${h.corner.lat}:${h.corner.a + dx}:${h.corner.b + dz}`)
          if (!nb || nb.deckLevel !== h.deckLevel) ok = false
          else grp.push(nb)
        }
      }
      if (ok && grp.length) emit(grp)
    }
    // 2. Compact organic BFS cluster up to maxHoles (L/T/courtyard chambers)
    const grp: Bay[] = [h]
    const inGrp = new Set<string>([holeKey(h)])
    while (grp.length < maxHoles) {
      const frontier: Bay[] = []
      const seenF = new Set<string>()
      for (const g of grp) {
        for (const side of ['W', 'E', 'S', 'N'] as SideName[]) {
          const [da, db] = SIDE_STEP[side]
          const k = `${g.corner.lat}:${g.corner.a + da}:${g.corner.b + db}`
          if (inGrp.has(k) || seenF.has(k)) continue
          const nb = byKey.get(k)
          if (!nb || nb.deckLevel !== h.deckLevel) continue
          seenF.add(k)
          frontier.push(nb)
        }
      }
      if (!frontier.length) break
      frontier.sort((p, q) =>
        Math.hypot(p.corner.a - h.corner.a, p.corner.b - h.corner.b) -
        Math.hypot(q.corner.a - h.corner.a, q.corner.b - h.corner.b)
      )
      const next = frontier[0]
      grp.push(next)
      inGrp.add(holeKey(next))
      if (grp.length >= 2) emit(grp.slice())
    }
  }

  // Prefer large chambers (4-9 holes) with Basilica pillars inside and compact square footprints!
  built.sort((p, q) =>
    q.holes.length - p.holes.length ||
    (q.pillars ?? 0) - (p.pillars ?? 0) ||
    p.extent - q.extent ||
    p.order - q.order
  )
  const chosen: typeof built = reserved.map(p => ({ ...p, extent: extentOf(p.pools), order: 0 }))
  const used = new Set(reserved.flatMap(p => p.holes.map(holeKey)))
  const far = (c: (typeof built)[number]) =>
    c.holes.every(h => !used.has(holeKey(h))) &&
    chosen.every(o => {
      if (o.deckLevel !== c.deckLevel) return true
      return Math.hypot(o.center.x - c.center.x, o.center.z - c.center.z) >= Math.max(48, o.extent + c.extent + 8)
    })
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

  // Deterministic mix of shallow walkable cistern halls and deeper flooded basins.
  const startShallow = (Math.abs(seed) & 1) === 0
  return chosen.map(({ extent, order, ...pick }, idx) => ({
    ...pick,
    kind: pick.kind ?? ((idx % 2 === 0) === startShallow ? 'shallow' : 'deep'),
  }))
}

// ─── Continuous multi-hole cisterns (LAB-100) ─────────────────────────────────
// A multi-hole cistern is framed by walkways, and the walkway arms between two neighbouring holes
// (and the junction tile in the middle of a 2x2 block of holes) split it into separate square bays.
// Carve those interior dividers away so the holes read as one continuous open pool, but only when
// every remaining tile keeps at least 2 openings (no dead-end stubs), maps to a real tile32 piece,
// and the whole level stays connected on foot. The outer perimeter walkways are never touched.

const cellKeyOf = (t: { lat?: 1; x: number; z: number }) => (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z

function tileCentreOf(t: { lat?: 1; x: number; z: number }): { x: number; z: number } {
  return {
    x: t.x * CELL + HALF + MAZE_ORIGIN + (t.lat ? HALF : 0),
    z: t.z * CELL + HALF + MAZE_ORIGIN + (t.lat ? HALF : 0),
  }
}

function fitOpenings(dirs: Set<Dir>): { type: Placed['type']; r: number } | null {
  if (dirs.size < 2) return null
  for (const t of ['straight', 'turn', 'fork', 'cross'] as Placed['type'][]) {
    for (let r = 0; r < 4; r++) {
      const o = openingsAt(t, r)
      if (o.size === dirs.size && [...dirs].every(d => o.has(d))) return { type: t, r }
    }
  }
  return null
}

function transitionPartnerOf(tb: Placed, sh: Placed): boolean {
  if (tb.kind !== 'transition-b' || sh.lat !== 1) return false
  const r = tb.r as Dir
  let pair: Array<[number, number]>
  if (r === N) pair = [[tb.x - 1, tb.z], [tb.x, tb.z]]
  else if (r === E) pair = [[tb.x, tb.z - 1], [tb.x, tb.z]]
  else if (r === S) pair = [[tb.x - 1, tb.z - 1], [tb.x, tb.z - 1]]
  else pair = [[tb.x - 1, tb.z - 1], [tb.x - 1, tb.z]]
  return pair.some(([x, z]) => sh.x === x && sh.z === z)
}

const lvlOf = (t: Placed) => Math.round((t.y + STACK_DROP - MIN_Y) / STEP)

/** Number of connected components of the walkable tile graph (ramps, transition-b partners included). */
function walkComponents(list: Placed[]): number {
  const cellMap = new Map<string, number>()
  list.forEach((t, i) => { const k = cellKeyOf(t); if (!cellMap.has(k)) cellMap.set(k, i) })
  const parent = list.map((_, i) => i)
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i] } return i }
  let comps = list.length
  const link = (i: number, j: number) => { const a = find(i), b = find(j); if (a !== b) { parent[a] = b; comps-- } }
  for (let i = 0; i < list.length; i++) {
    const t = list[i]
    const lat = t.lat ? 1 : 0
    const lv = lvlOf(t)
    if (t.kind === 'transition-b') {
      for (let j = 0; j < list.length; j++) if (j !== i && transitionPartnerOf(t, list[j]) && lvlOf(list[j]) === lv) link(i, j)
      const bd = OPP[t.r as Dir]
      const nb = cellMap.get(lat + ',' + (t.x + DX[bd]) + ',' + (t.z + DZ[bd]))
      if (nb !== undefined) link(i, nb)
      continue
    }
    const ops = openingsAt(t.type, t.r)
    const hd = highDirAt(t.type, t.r)
    for (const d of ops) {
      const nbIdx = cellMap.get(lat + ',' + (t.x + DX[d]) + ',' + (t.z + DZ[d]))
      if (nbIdx === undefined || nbIdx === i) continue
      const nb = list[nbIdx]
      const expectedLv = hd === d ? lv + 1 : lv
      const nbHd = highDirAt(nb.type, nb.r)
      const nbOps = nb.kind === 'transition-b' ? new Set<Dir>([OPP[nb.r as Dir], nb.r as Dir]) : openingsAt(nb.type, nb.r)
      const nbLvAtFace = nbHd === OPP[d] ? lvlOf(nb) + 1 : lvlOf(nb)
      if (!nbOps.has(OPP[d]) || nbLvAtFace !== expectedLv) continue
      link(i, nbIdx)
    }
  }
  return comps
}

export interface CisternCarveStats {
  dividersCarved: number
  junctionsRemoved: number
  cornerTilesRemoved: number
  dividersKept: number
}

/**
 * Remove the interior dividing walkways of every multi-hole cistern in \`pools\` (mutates \`tiles\`),
 * then extend each cistern's water/floor rectangles over the opened strips' corner squares.
 */
export function carveContinuousCisterns(
  tiles: Placed[], pools: CisternPick[], protect: Array<{ x: number; z: number }> = [],
): CisternCarveStats {
  const stats: CisternCarveStats = { dividersCarved: 0, junctionsRemoved: 0, cornerTilesRemoved: 0, dividersKept: 0 }
  let comps = walkComponents(tiles)
  const isProtected = (t: Placed) => {
    const c = tileCentreOf(t)
    return protect.some(p => Math.hypot(p.x - c.x, p.z - c.z) < 1)
  }
  const find = (lat: number, x: number, z: number) => tiles.find(t => (t.lat ? 1 : 0) === lat && t.x === x && t.z === z)
  const editable = (t: Placed | undefined, lv: number): t is Placed =>
    !!t && !t.kind && t.type !== 'ramp' && t.type !== 'end' && lvlOf(t) === lv && !isProtected(t)
  const connected = () => walkComponents(tiles) === comps

  for (const pool of pools) {
    if (pool.holes.length < 2) { pool.pools = mergedPoolsFor(pool.holes); continue }
    const lat = pool.holes[0].corner.lat
    const lv = pool.deckLevel
    const set = new Set(pool.holes.map(holeKey))
    const inSet = (a: number, b: number) => set.has(lat + ':' + a + ':' + b)
    const snapshot = tiles.map(t => ({ ...t }))
    const before = { ...stats }

    // Interior divider edges: shared side between two holes of this cistern.
    type Divider = { s: Placed | undefined; n: Placed | undefined; dir: Dir; key: string }
    const dividers: Divider[] = []
    for (const h of pool.holes) {
      const { a, b } = h.corner
      if (inSet(a + 1, b)) dividers.push({ s: find(lat, a, b - 1), n: find(lat, a, b), dir: N, key: 'E' + a + ',' + b })
      if (inSet(a, b + 1)) dividers.push({ s: find(lat, a - 1, b), n: find(lat, a, b), dir: E, key: 'N' + a + ',' + b })
    }
    // Tiles touching 3 or 4 of this cistern's holes.
    const around = (x: number, z: number) => [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]].filter(([a, b]) => inSet(a, b)).length
    const junctions: Placed[] = []
    const corners: Placed[] = []
    const as = pool.holes.map(h => h.corner.a), bs = pool.holes.map(h => h.corner.b)
    for (let x = Math.min(...as) - 1; x <= Math.max(...as); x++) for (let z = Math.min(...bs) - 1; z <= Math.max(...bs); z++) {
      const n = around(x, z)
      const t = find(lat, x, z)
      if (!t) continue
      if (n === 4) junctions.push(t)
      else if (n === 3) corners.push(t)
    }

    const removeTile = (t: Placed) => { const i = tiles.indexOf(t); if (i >= 0) tiles.splice(i, 1) }
    const joined = (d: Divider) => !!d.s && !!d.n && !d.s.kind && !d.n.kind && d.s.type !== 'ramp' && d.n.type !== 'ramp'
      && openingsAt(d.s.type, d.s.r).has(d.dir) && openingsAt(d.n.type, d.n.r).has(OPP[d.dir])

    // 1. Interior junction tiles (surrounded by 4 holes): delete the tile and drop the inward arm of each neighbour.
    for (const j of junctions) {
      if (!tiles.includes(j) || !editable(j, lv)) continue
      const nbs: Array<{ t: Placed; d: Dir }> = []
      let ok = true
      for (const d of openingsAt(j.type, j.r)) {
        const nb = find(lat, j.x + DX[d], j.z + DZ[d])
        if (!nb) continue
        if (!editable(nb, lv) || !openingsAt(nb.type, nb.r).has(OPP[d])) { ok = false; break }
        nbs.push({ t: nb, d })
      }
      if (!ok) continue
      const saved = nbs.map(({ t }) => ({ ...t }))
      for (const { t, d } of nbs) {
        const o = openingsAt(t.type, t.r); o.delete(OPP[d])
        const fit = fitOpenings(o)
        if (!fit) { ok = false; break }
        t.type = fit.type; t.r = fit.r
      }
      if (ok) {
        removeTile(j)
        if (connected()) { stats.junctionsRemoved++; continue }
      }
      nbs.forEach(({ t }, i) => { t.type = saved[i].type; t.r = saved[i].r })
      if (!tiles.includes(j)) tiles.push(j)
    }

    // 2. Interior divider arms between the two end tiles of each shared side.
    for (const d of dividers) {
      if (!joined(d)) continue
      const s = d.s!, n = d.n!
      if (!editable(s, lv) || !editable(n, lv)) { stats.dividersKept++; continue }
      const so = openingsAt(s.type, s.r); so.delete(d.dir)
      const no = openingsAt(n.type, n.r); no.delete(OPP[d.dir])
      const sf = fitOpenings(so), nf = fitOpenings(no)
      if (sf && nf) {
        const ps = { type: s.type, r: s.r }, pn = { type: n.type, r: n.r }
        s.type = sf.type; s.r = sf.r; n.type = nf.type; n.r = nf.r
        if (connected()) { stats.dividersCarved++; continue }
        s.type = ps.type; s.r = ps.r; n.type = pn.type; n.r = pn.r
        stats.dividersKept++
        continue
      }
      // 3. An end tile would drop below 2 openings: if it is an inner-corner tile (3 holes), delete it
      //    and close the arm of its one remaining neighbour, provided that neighbour keeps 2+ openings.
      let removed = false
      for (const [bad, badFit] of [[s, sf], [n, nf]] as Array<[Placed, unknown]>) {
        if (badFit || !corners.includes(bad) || !editable(bad, lv)) continue
        const rest = openingsAt(bad.type, bad.r)
        rest.delete(bad === s ? d.dir : OPP[d.dir])
        if (rest.size > 1) continue
        let nb: Placed | undefined
        let nbFit: { type: Placed['type']; r: number } | null = null
        if (rest.size === 1) {
          const only = [...rest][0]
          nb = find(lat, bad.x + DX[only], bad.z + DZ[only])
          if (!nb || !editable(nb, lv)) continue
          const oo = openingsAt(nb.type, nb.r)
          if (!oo.has(OPP[only])) { nb = undefined } else { oo.delete(OPP[only]); nbFit = fitOpenings(oo); if (!nbFit) continue }
        }
        const po = nb ? { type: nb.type, r: nb.r } : null
        if (nb && nbFit) { nb.type = nbFit.type; nb.r = nbFit.r }
        removeTile(bad)
        if (connected()) { stats.dividersCarved++; stats.cornerTilesRemoved++; removed = true; break }
        if (nb && po) { nb.type = po.type; nb.r = po.r }
        tiles.push(bad)
      }
      if (!removed) stats.dividersKept++
    }

    // Safety: never leave the level worse connected than it started.
    if (!connected()) {
      tiles.splice(0, tiles.length, ...snapshot)
      Object.assign(stats, before)
    }
    pool.pools = mergedPoolsFor(pool.holes)
    pool.pillars = countCisternPillars(pool.pools, pool.walkTopY, tiles)
  }
  return stats
}

/** Hole squares, the strips between edge-adjacent holes, and the corner squares where 3-4 holes meet. */
function mergedPoolsFor(holes: Bay[]): CisternPick['pools'] {
  const pools = poolsFor(holes)
  if (holes.length < 2) return pools
  const lat = holes[0].corner.lat
  const set = new Set(holes.map(holeKey))
  const gap = CELL - CONFIG.cisterns.waterSize
  const as = holes.map(h => h.corner.a), bs = holes.map(h => h.corner.b)
  for (let x = Math.min(...as) - 1; x <= Math.max(...as); x++) for (let z = Math.min(...bs) - 1; z <= Math.max(...bs); z++) {
    const n = [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]].filter(([a, b]) => set.has(lat + ':' + a + ':' + b)).length
    if (n < 3) continue
    const c = tileCentreOf({ lat: (lat ? 1 : undefined) as 1 | undefined, x, z })
    pools.push({ x: c.x, z: c.z, sx: gap, sz: gap })
  }
  return pools
}
