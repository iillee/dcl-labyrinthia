/**
 * Filled holes, walls, doors and cisterns for one seed of the seed maze, from the daily level's own rules applied to the tiles the seed
 * really has: fitWall (cityPlan.ts) decides full wall, shortened wall or doorway, carvedPool / pickCisterns
 * (cisternPick.ts) decide where water may go, finishArchitecture does the final repairs. Used by make-seed-mazes.ts.
 */
import { CONFIG } from '../src/config'
import { auditCisterns } from '../src/level/cisternEnclosure'
import { carvedPool, CisternPick, pickCisterns } from '../src/level/cisternPick'
import { CityStats, fitWall, sideWall } from '../src/level/cityPlan'
import { DeckNetwork, DeckNode } from '../src/level/deckEnds'
import { finishArchitecture } from '../src/level/finishArchitecture'
import { CELL, MAZE_ORIGIN, MIN_Y, Placed, STACK_DROP, STEP } from '../src/level/generator'
import { auditPathWalls } from '../src/level/pathDoors'
import { CB_KIND_ROOF, CB_KIND_WALL, PrebuiltDay } from '../src/level/prebuiltTypes'
import { openingsAt, TileType } from '../src/level/tiles'
import { tileWalkBoxes } from '../src/level/walkBoxes'

/** Water under the rim of a cistern: SEA_DECK_GAP in src/level/cisterns.ts. */
export const POOL_DROP = MIN_Y + 0.5 - CONFIG.water.y
const SIDES = [['N', 0, 1], ['E', 1, 0], ['S', 0, -1], ['W', -1, 0]] as const
const mod = (n: number) => ((n % 4) + 4) % 4
const r3 = (v: number) => Math.round(v * 1000) / 1000

/** 1 = on the grid shifted by half a tile. */
export const gridOf = (n: { cx: number }) => Math.abs(Math.round((n.cx - MAZE_ORIGIN) / (CELL / 2))) % 2 === 0 ? 1 : 0

function fit(dirs: Set<number>): { type: TileType; r: number } {
  for (const type of ['end', 'straight', 'turn', 'fork', 'cross'] as TileType[]) for (let r = 0; r < 4; r++) {
    const o = openingsAt(type, r)
    if (o.size === dirs.size && [...dirs].every(d => o.has(d as 0))) return { type, r }
  }
  throw new Error('no tile with openings ' + [...dirs])
}
/** The tiles as the generator describes them. */
export function placedOf(nodes: DeckNode[]): Placed[] {
  return nodes.filter(n => !n.removed).map((n, order) => {
    const lat = gridOf(n), cell = (v: number) => Math.round((v - MAZE_ORIGIN - CELL / 2 - lat * CELL / 2) / CELL)
    const base = { x: cell(n.cx), z: cell(n.cz), y: n.y, order, ...(lat ? { lat: 1 as const } : {}) }
    if (n.kind === 'transition') return { ...base, type: 'straight', r: n.transitionSide, kind: 'transition-b' } as Placed
    if (n.kind === 'ramp') return { ...base, type: 'ramp', r: [...n.ports].find(([, h]) => h > n.y + 2)![0] } as Placed
    // A quarter of a tower or hut always runs along both inner sides.
    const dirs = new Set(n.ports.keys())
    if (n.kind !== 'flat') { dirs.add(mod(n.quadrant)); dirs.add(mod(n.quadrant + 1)) }
    return { ...base, ...fit(dirs) } as Placed
  })
}

export interface WallSpot { x: number; y: number; z: number; r: number }
export const wallKey = (w: WallSpot) => [w.x, w.y, w.z].map(Math.round).join() + ',' + w.r

export interface Building { x: number; z: number; top: number }
/** Filled holes: platforms, roofs, and the middle of towers and huts. */
export function buildingsOf(day: PrebuiltDay, nodes: DeckNode[]): Building[] {
  const out: Building[] = []
  const add = (x: number, z: number, top: number) => { if (!out.some(b => Math.abs(b.x - x) < 1 && Math.abs(b.z - z) < 1 && Math.abs(b.top - top) < 1)) out.push({ x, z, top }) }
  for (let i = 0; i < day.bw.length; i += 10) add(day.bw[i + 1], day.bw[i + 3], day.bw[i + 2] + 0.5)
  for (let i = 0; i < day.cb.length; i += 10) if (day.cb[i] === CB_KIND_ROOF) add(day.cb[i + 2], day.cb[i + 4], day.cb[i + 3] + 0.5)
  for (const n of nodes) if (n.kind === 'hut' || n.kind === 'tower') add(n.hutX, n.hutZ, n.y + 0.5)
  return out
}

/** cb rows for the walls: every framed outer side of a building, plus the sides that already had a wall. never: sides the daily level left open. */
export function planWalls(buildings: Building[], tiles: Placed[], had: WallSpot[], never: Set<string> = new Set()): number[][] {
  const at = new Map(tiles.map(t => [[t.lat ? 1 : 0, t.x, t.z].join(), t]))
  const stats = { wallsShortened: 0 } as CityStats, rows = new Map<string, number[]>()
  const level = (t: Placed | undefined, top: number) => !!t && t.type !== 'ramp' && t.kind !== 'transition-b' && Math.abs(t.y + 0.5 - top) < 1
  const add = (base: { x: number; z: number; r: number }, top: number, lat: 0 | 1) => {
    const k = [base.x, top, base.z].map(Math.round).join() + ',' + base.r
    if (rows.has(k) || never.has(wallKey({ ...base, y: top - 0.5 }))) return
    const w = fitWall(base, top, top, lat, tiles, CONFIG.cityBuildings.headroom, stats)
    if (w) rows.set(k, [CB_KIND_WALL, 0, r3(w.x), r3(w.y), r3(w.z), w.r * 90, 2, 1, 0, r3(w.bottomY)])
    if (w) srcOf.set(rows.get(k)!, w.src)
  }
  for (const b of buildings) {
    const lat = Math.abs(Math.round((b.x - MAZE_ORIGIN) / (CELL / 2))) % 2 as 0 | 1
    const a = Math.round((b.x - MAZE_ORIGIN - lat * CELL / 2) / CELL), c = Math.round((b.z - MAZE_ORIGIN - lat * CELL / 2) / CELL)
    for (const [side, dx, dz] of SIDES) {
      // Two joined holes of one building have no wall between them.
      if (buildings.some(o => Math.abs(o.x - b.x - dx * CELL) < 1 && Math.abs(o.z - b.z - dz * CELL) < 1 && Math.abs(o.top - b.top) < 1)) continue
      const lo = at.get([lat, dx === 1 ? a : a - 1, dz === 1 ? c : c - 1].join()), hi = at.get([lat, dx === -1 ? a - 1 : a, dz === -1 ? c - 1 : c].join())
      if (!level(lo, b.top) || !level(hi, b.top)) continue
      const along = dx ? 0 : 1
      if (openingsAt(lo!.type, lo!.r).has(along as 0) && openingsAt(hi!.type, hi!.r).has((along + 2) as 2)) add(sideWall(b.x, b.z, side), b.top, lat)
    }
  }
  for (const w of had) {
    const host = tiles.find(t => Math.abs(t.y - w.y) < 1.5 && t.type !== 'ramp' && !t.kind && Math.abs(t.x * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0) - w.x) <= 43 && Math.abs(t.z * CELL + CELL / 2 + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0) - w.z) <= 43)
    if (host) add({ x: w.x, z: w.z, r: w.r }, w.y + 0.5, host.lat ? 1 : 0)
  }
  return [...rows.values()]
}
const srcOf = new WeakMap<number[], string>()

/** Cisterns of the daily level whose whole rim is here, then more where the rules allow it, up to `count`. */
export function planCisterns(pools: number[][], tiles: Placed[], buildings: Building[], seed: number, count: number): CisternPick[] {
  const holes = pools.filter(p => p[2] === 44 && p[3] === 44), kept: CisternPick[] = [], seen = new Set<number[]>()
  for (const h of holes) {
    if (seen.has(h)) continue
    const group = [h]; seen.add(h)
    for (const g of group) for (const o of holes) if (!seen.has(o) && Math.abs(o[4] - g[4]) < 0.1 && Math.abs(Math.abs(o[0] - g[0]) + Math.abs(o[1] - g[1]) - CELL) < 1) { seen.add(o); group.push(o) }
    const lat = Math.abs(Math.round((h[0] - MAZE_ORIGIN) / (CELL / 2))) % 2 as 0 | 1, top = h[4] + POOL_DROP
    const pick = carvedPool(group.map(g => ({ x: g[0], z: g[1] })), lat, Math.round((top - 0.5 + STACK_DROP - MIN_Y) / STEP), top, tiles)
    if (pick && !buildings.some(b => Math.abs(b.top - top) < 1 && group.some(g => Math.hypot(b.x - g[0], b.z - g[1]) < 4))) kept.push(pick)
  }
  // New ones cover one hole: joining holes would take walkways away.
  const cfg = CONFIG.cisterns as { count: number; maxHoles: number }, was = { ...cfg }
  cfg.count = Math.max(count, kept.length); cfg.maxHoles = 1
  const out = pickCisterns(tiles, seed, buildings, [400, 0], kept, [...new Set(tiles.map(t => Math.round((t.y + STACK_DROP - MIN_Y) / STEP)))])
  Object.assign(cfg, was)
  return out
}

/** Share of the empty framed holes that become buildings. The rest stay open, so you can still look down. */
const FILL = 0.75
/** A roof reaches this far below its deck top (CAP_DEPTH in cityPlan.ts); an arch hangs this far below its tile. */
const ROOF_DEPTH = 31, ARCH_HANG = 31

/** Empty holes to close with a roof, by the daily level's courtyard rule: three or four framed sides at one height, no walkway through it, no cistern in or under it. */
export function fillSites(tiles: Placed[], buildings: Building[], picks: CisternPick[], seed: number): Building[] {
  const at = new Map(tiles.map(t => [[t.lat ? 1 : 0, t.x, t.z].join(), t])), found: (Building & { framed: number; order: number })[] = []
  const top = (t: Placed) => t.y + 0.5 + (t.type === 'ramp' ? STEP : 0)
  const hash = (x: number, z: number, y: number) => { const v = Math.sin(seed * 0.37 + x * 12.9898 + z * 78.233 + y * 3.7) * 43758.5453; return v - Math.floor(v) }
  const corners = new Set(tiles.flatMap(t => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dz]) => [t.lat ? 1 : 0, t.x + dx, t.z + dz].join())))
  for (const key of corners) {
    const [lat, a, c] = key.split(',').map(Number), get = (x: number, z: number) => at.get([lat, x, z].join())
    const sw = get(a - 1, c - 1), se = get(a, c - 1), nw = get(a - 1, c), ne = get(a, c)
    const x = a * CELL + MAZE_ORIGIN + lat * CELL / 2, z = c * CELL + MAZE_ORIGIN + lat * CELL / 2
    for (const y of new Set([sw, se, nw, ne].flatMap(t => t ? [t.y] : []))) {
      const arm = (t: Placed | undefined, d: number) => !!t && t.type !== 'ramp' && !t.kind && Math.abs(t.y - y) < 0.1 && openingsAt(t.type, t.r).has(d as 0)
      const framed = [arm(sw, 0) && arm(nw, 2), arm(se, 0) && arm(ne, 2), arm(sw, 1) && arm(se, 3), arm(nw, 1) && arm(ne, 3)].filter(Boolean).length
      if (framed < 3 || buildings.some(b => Math.hypot(b.x - x, b.z - z) < 4 && Math.abs(b.top - y - 0.5) < 1)) continue
      const inside = (b: { x0: number; x1: number; z0: number; z1: number }) => b.x0 < x + 21.5 && b.x1 > x - 21.5 && b.z0 < z + 21.5 && b.z1 > z - 21.5
      if (picks.some(p => p.pools.some(q => inside({ x0: q.x - q.sx / 2, x1: q.x + q.sx / 2, z0: q.z - q.sz / 2, z1: q.z + q.sz / 2 })))) continue
      // Walkways may run under the roof or over it, with room to walk.
      if (tiles.some(t => top(t) > y + 0.5 - ROOF_DEPTH - CONFIG.cityBuildings.headroom && t.y - ARCH_HANG < y + 0.5 + CONFIG.cityBuildings.headroom && tileWalkBoxes(t).some(inside))) continue
      found.push({ x, z, top: y + 0.5, framed, order: hash(x, z, y) })
    }
  }
  found.sort((p, q) => q.framed - p.framed || p.order - q.order)
  return found.map(({ x, z, top: t }) => ({ x, z, top: t }))
}
export function planFills(tiles: Placed[], buildings: Building[], picks: CisternPick[], seed: number): Building[] {
  const all = fillSites(tiles, buildings, picks, seed)
  return all.slice(0, Math.round(all.length * FILL))
}

export interface FinishedSeed { day: PrebuiltDay; net: DeckNetwork; cisterns: number; filled: number }
/** Walls, doors and cisterns for a seed, or null when something would be left open. day.cb: roofs and ruins only. must: holes that get a platform in any case (gates stand there). */
export function finishSeed(day: PrebuiltDay, hadWalls: WallSpot[], never: Set<string>, hadPools: number[][],
  strings: string[], boxSets: number[][], seed: number, cisterns: number, must: Building[] = []): FinishedSeed | null {
  const intern = (s: string) => { const i = strings.indexOf(s); return i < 0 ? strings.push(s) - 1 : i }
  const nodes = new DeckNetwork(day, strings, boxSets).nodes, tiles = placedOf(nodes), buildings = buildingsOf(day, nodes)
  const more = must.filter(m => !buildings.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 4 && Math.abs(b.top - m.top) < 1)), built = [...buildings, ...more]
  const picks = planCisterns(hadPools, tiles, built, seed, cisterns)
  const fills = [...more, ...planFills(tiles, built, picks, seed)], roof = intern(CONFIG.pinkzone.flatTileSrc)
  const walls = planWalls([...buildings, ...fills], tiles, hadWalls, never)
  for (const w of walls) w[1] = intern(srcOf.get(w)!)
  const wet = new Set(picks.flatMap(p => p.walls.map(wallKey)))
  const solid = intern(CONFIG.cisterns.src)
  const full: PrebuiltDay = {
    ...day,
    bw: [...day.bw, ...fills.flatMap(f => [roof, f.x, r3(f.top - 0.5), f.z, 0, 2, 1, -1, 0, 0])],
    cb: [...day.cb, ...walls.filter(w => !wet.has(wallKey({ x: w[2], y: w[3], z: w[4], r: w[5] / 90 }))).flat()],
    cw: picks.flatMap(p => p.walls.flatMap(w => [solid, r3(w.x), r3(w.y), r3(w.z), w.r * 90, 2, 0])),
    cp: picks.flatMap(p => p.pools.flatMap(q => [q.x, q.z, q.sx, q.sz, r3(p.walkTopY - POOL_DROP), 0])),
  }
  const done = finishArchitecture(full, strings, boxSets)
  const net = new DeckNetwork(done, strings, boxSets)
  if (net.openEnds().length || auditPathWalls(done, strings, boxSets).some(c => c.status === 'closed') || auditCisterns(done, strings).length) return null
  return { day: done, net, cisterns: picks.length, filled: fills.length }
}
