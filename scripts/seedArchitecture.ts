/**
 * Filled holes, walls, doors and cisterns for one seed of the seed maze, from the daily level's own rules applied to the tiles the seed
 * really has: fitWall (cityPlan.ts) decides full wall, shortened wall or doorway, carvedPool / pickCisterns
 * (cisternPick.ts) decide where water may go, finishArchitecture does the final repairs. Used by make-seed-mazes.ts.
 */
import { archInstance } from '../src/level/architectureMesh'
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
import { auditBuildingOverlaps } from '../src/level/buildingOverlap'
import { quarterRotate } from '../src/level/architectureMesh'
import { TOWER_HEIGHT_VARIANTS, towerModelSrc } from '../src/level/towerHeights'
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
const FILL = 0.7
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

/** The highest deck a glide from a tower could be meant for. */
export const highestNear = (nodes: { cx: number; cz: number; y: number }[], h: { x: number; z: number }): number => Math.max(...nodes.filter(n => Math.hypot(n.cx - h.x, n.cz - h.z) <= GLIDE_REACH).map(n => n.y + 0.5))
/** Towers and huts to add. avoid: gates, orbs, bowls and the exit, which are never inside a building (Luke). */
export interface Raise { towers: number; /** So many of the towers are tall ones on a low deck: their updraft is the way back up. */ lifts: number; huts: number; avoid: Building[] }
/** Nothing is built above this height, as in the daily levels (cityPlan.ts). */
const LIFT_DECK = 120, LIFT_HEIGHT = 108
/** An updraft takes you to the roof, so a roof is at most this far above the highest deck within reach of a glide (Luke: some launch you way too high). */
export const ROOF_OVER = 30, GLIDE_REACH = 250, FEW_TOWERS = 3
const CEILING = 329.5, TOWER_RISE = 6.05
/** A hut is this high above its deck; a tower or hut reaches this far from the middle of its hole. */
const HUT_HEIGHT = 59.3, RAISED_HALF = 42.5
const ALIGN = { turn: 0, cross: 0, 'fork-a': 1, 'fork-b': 2 } as const
const CENTRE = { turn: [32, 32], cross: [32, 32], 'fork-a': [0, 32], 'fork-b': [0, 0] } as const
/**
 * The daily level's towers and huts, by its own rules (assignInfillTypologies and applyTowerAltTiles in cityPlan.ts): a hole
 * with walkways on all four sides, nothing above it, no roof beside it and no other tower near. The four tiles around the
 * hole become quarters of the building; you can walk through it. Heights vary, and the full tower only fits on low decks.
 */
function raiseBuildings(day: PrebuiltDay, strings: string[], boxSets: number[][], seed: number, plan: Raise): { day: PrebuiltDay; raised: Building[] } {
  const intern = (s: string) => { const i = strings.indexOf(s); return i < 0 ? strings.push(s) - 1 : i }
  const nodes = new DeckNetwork(day, strings, boxSets).nodes, tiles = placedOf(nodes), lt = day.lt.slice(), cb = day.cb.slice(), bw: number[] = []
  const flats: Building[] = []
  for (let i = 0; i < day.bw.length; i += 10) flats.push({ x: day.bw[i + 1], z: day.bw[i + 3], top: day.bw[i + 2] + 0.5 })
  const standing = buildingsOf({ ...day, bw: [] } as unknown as PrebuiltDay, nodes), raised: Building[] = [...standing.filter(b => nodes.some(n => (n.kind === 'tower' || n.kind === 'hut') && Math.hypot(n.hutX - b.x, n.hutZ - b.z) < 1))], out: Building[] = []
  const rowOf = new Map<string, number>()
  for (let i = 0; i < lt.length; i += 10) rowOf.set(lt.slice(i, i + 5).join(), i)
  const same = (a: Building, b: Building) => Math.abs(a.top - b.top) < 1
  // A connector tile joins a walkway with its side. Where that walkway would become a tower wall, there is no tower.
  const joints = nodes.filter(n => n.kind === 'transition' && !n.removed).map(n => ({ y: n.y, x: n.cx + [0, 1, 0, -1][n.transitionSide] * 32.6, z: n.cz + [1, 0, -1, 0][n.transitionSide] * 32.6 }))
  const joined = (n: DeckNode, d: number) => joints.some(j => {
    const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][d], along = (j.x - n.cx) * dx + (j.z - n.cz) * dz
    return Math.abs(j.y - n.y) < 1.5 && along > 10 && along < 33 && Math.abs((j.z - n.cz) * dx - (j.x - n.cx) * dz) < 11
  })
  const quarters = (h: Building) => [0, 1, 2, 3].map(q => {
    const [dx, dz] = quarterRotate(-32, -32, q), n = nodes.find(n => n.kind === 'flat' && Math.abs(n.y + 0.5 - h.top) < 1 && Math.hypot(n.cx - h.x - dx, n.cz - h.z - dz) < 1)
    return n && !n.city && n.ports.has(q) && n.ports.has(mod(q + 1)) && !joined(n, q) && !joined(n, mod(q + 1)) ? { n, q } : null
  })
  const clear = (h: Building, height: number) => {
    const foot = { x0: h.x - RAISED_HALF, x1: h.x + RAISED_HALF, z0: h.z - RAISED_HALF, z1: h.z + RAISED_HALF }, hits = (b: { x0: number; x1: number; z0: number; z1: number }) => b.x0 < foot.x1 && b.x1 > foot.x0 && b.z0 < foot.z1 && b.z1 > foot.z0
    return !tiles.some(t => t.y + 0.5 + (t.type === 'ramp' ? STEP : 0) > h.top + 0.3 && t.y - ARCH_HANG < h.top + height && tileWalkBoxes(t).some(hits))
      && ![...flats, ...standing].some(b => b.top > h.top + 0.3 && b.top - ROOF_DEPTH < h.top + height && hits({ x0: b.x - 22, x1: b.x + 22, z0: b.z - 22, z1: b.z + 22 }))
  }
  const put = (h: Building, src: (shape: string) => string) => {
    for (const s of quarters(h)) {
      const { n, q } = s!, a = n.ports.has(mod(3 + q)), b = n.ports.has(mod(2 + q)), v = a && b ? 'cross' : a ? 'fork-a' : b ? 'fork-b' : 'turn', r = mod(q + ALIGN[v])
      const i = rowOf.get(n.row.slice(0, 5).join())!, c = quarterRotate(CENTRE[v][0] * 2, CENTRE[v][1] * 2, r)
      lt.splice(i, 10, intern(src(v)), r3(h.x - c[0]), n.row[2], r3(h.z - c[1]), r * 90, 2, n.row[6], n.row[7], n.row[8], -1)
    }
    raised.push(h); out.push(h)
  }
  const near = (h: Building) => raised.some(o => same(o, h) && Math.abs(o.x - h.x) <= 2 * CELL + 0.01 && Math.abs(o.z - h.z) <= 2 * CELL + 0.01)
  const inUse = (h: Building) => plan.avoid.some(p => Math.abs(p.top - h.top) < 8 && Math.abs(p.x - h.x) < RAISED_HALF + 12 && Math.abs(p.z - h.z) < RAISED_HALF + 12)
  // The daily level's own towers keep their place, but not a roof far above everything around them.
  for (const n of nodes) {
    const shape = n.kind === 'tower' && /tower05-(turn|fork-a|fork-b|cross)(?:-([cs]\d+))?/.exec(n.src)
    if (!shape) continue
    const limit = highestNear(nodes, { x: n.hutX, z: n.hutZ }) + ROOF_OVER - n.y - 0.5, own = TOWER_HEIGHT_VARIANTS.find(v => v.id === (shape[2] ?? 'tower05'))!
    if (own.height <= limit) continue
    const low = [...TOWER_HEIGHT_VARIANTS].sort((a, b) => b.height - a.height), fits = low.find(v => v.height <= limit) ?? low[low.length - 1]
    lt[rowOf.get(n.row.slice(0, 5).join())!] = intern(towerModelSrc(shape[1], fits.id))
  }

  const hash = (h: Building, k: number) => { const v = Math.sin(seed * 0.61 + h.x * 12.9898 + h.z * 78.233 + h.top * 3.7 + k * 17.17) * 43758.5453; return v - Math.floor(v) }
  const used = new Map<string, number>(), capped: Building[] = []
  const holes = fillSites(tiles, standing, [], seed).sort((a, b) => hash(a, 0) - hash(b, 0))
  const roofBeside = (h: Building) => flats.some(o => same(o, h) && Math.hypot(o.x - h.x, o.z - h.z) > 1 && Math.abs(o.x - h.x) + Math.abs(o.z - h.z) <= CELL + 1)
  const huts: Building[] = []
  const addHuts = () => { for (const h of holes) if (huts.length < plan.huts && quarters(h).every(Boolean) && !near(h) && !inUse(h) && !roofBeside(h) && clear(h, HUT_HEIGHT) && ![...flats, ...plan.avoid].some(p => roofOver(p, h))) { put(h, v => 'assets/models/infill/orb-hut-peak-' + v + '.glb'); huts.push(h) } }
  // The ways back up first, then towers that suit their surroundings, and ones that stand above everything only if there are few.
  for (const turn of ['lift', 'fit', 'rest']) for (const h of holes) {
    const lift = turn === 'lift'
    if (capped.length >= (lift ? plan.lifts : turn === 'fit' ? plan.towers : Math.min(plan.towers, FEW_TOWERS))) break
    if (lift && h.top > LIFT_DECK) continue
    if (!quarters(h).every(Boolean) || near(h)) continue
    if (inUse(h) || roofBeside(h)) continue
    const room = TOWER_HEIGHT_VARIANTS.filter(v => (!lift || v.height >= LIFT_HEIGHT) && h.top + v.height + TOWER_RISE <= CEILING && clear(h, v.height)), limit = highestNear(nodes, h) + ROOF_OVER
    // As varied as the decks around it allow; where even the lowest tower is above them all, the lowest.
    const fits = room.filter(v => h.top + v.height <= limit).sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0) || hash(h, a.height) - hash(h, b.height))[0] ?? (turn !== 'rest' ? undefined : room.sort((a, b) => a.height - b.height)[0])
    if (!fits) continue
    used.set(fits.id, (used.get(fits.id) ?? 0) + 1)
    put(h, v => towerModelSrc(v, fits.id)); capped.push(h)
    cb.push(CB_KIND_ROOF, intern(CONFIG.infillTypologies.raisedPavilionCapSrc), h.x, r3(h.top - 0.5), h.z, 0, 2, 3, 0, r3(h.top - 0.5 - 31))
  }
  addHuts()
  for (const h of huts) if (!flats.some(o => same(o, h) && Math.hypot(o.x - h.x, o.z - h.z) < 1)) bw.push(intern(CONFIG.pinkzone.flatTileSrc), h.x, r3(h.top - 0.5), h.z, 0, 2, 1, -1, 0, 0)
  for (let i = 0; i < day.bw.length; i += 10) if (!capped.some(h => Math.hypot(h.x - day.bw[i + 1], h.z - day.bw[i + 3]) < 1 && Math.abs(h.top - 0.5 - day.bw[i + 2]) < 1)) bw.push(...day.bw.slice(i, i + 10))
  return { day: { ...day, lt, cb, bw }, raised: out }
}

/** A roof or platform is 44 m wide. Roof b hangs over platform a when its walls come down on a. */
export const roofOver = (a: Building, b: Building) => b.top - a.top > 30 && b.top - a.top < 50 && Math.abs(a.x - b.x) < 43 && Math.abs(a.z - b.z) < 43
/**
 * Roof panels and infill panels do not overlap (Luke): the filled hole below a roof is left open. Where the lower one has to
 * stay (a gate, the exit, a bowl, or a walkway ends on it) the upper one goes. Null if neither can go.
 */
function openUnderRoofs(day: PrebuiltDay, strings: string[], boxSets: number[][], more: Building[], fills: Building[], fixed: Building[]): { day: PrebuiltDay; fills: Building[] } | null {
  const same = (a: Building, b: Building) => Math.hypot(a.x - b.x, a.z - b.z) < 4 && Math.abs(a.top - b.top) < 1
  let bw = day.bw
  const without = (p: Building) => { const out: number[] = []; for (let i = 0; i < bw.length; i += 10) if (!same(p, { x: bw[i + 1], z: bw[i + 3], top: bw[i + 2] + 0.5 })) out.push(...bw.slice(i, i + 10)); return out }
  const gone = new Set<Building>()
  const remove = (p: Building): boolean => {
    if (fixed.some(f => same(f, p))) return false
    if (!fills.includes(p)) {
      const rest = without(p)
      if (rest.length === bw.length || new DeckNetwork({ ...day, bw: rest }, strings, boxSets).openEnds().length) return false
      bw = rest
    }
    gone.add(p)
    return true
  }
  const kept: Building[] = []
  for (const p of [...buildingsOf(day, []), ...more, ...fills].sort((a, b) => b.top - a.top)) {
    const above = kept.filter(q => !gone.has(q) && roofOver(p, q))
    if (above.length && remove(p)) continue
    if (!above.every(remove)) return null
    kept.push(p)
  }
  return { day: { ...day, bw }, fills: fills.filter(f => !gone.has(f)) }
}

/**
 * Does this piece stand on an infill or come down through it? Cut with a plane just above the infill's top, with the real
 * mesh: pillars of higher tiles and walls of higher buildings reach all the way down.
 */
export function cutsInfill(f: Building, src: string, x: number, y: number, z: number, yaw: number, s: number): boolean {
  const a = archInstance(src, x, y, z, yaw, s), Y = f.top + 0.4, half = 21.6
  if (!a || y < f.top + 3 || a.lo[1] > Y || a.hi[1] < Y || a.lo[0] > f.x + half || a.hi[0] < f.x - half || a.lo[2] > f.z + half || a.hi[2] < f.z - half) return false
  const t = a.mesh.tri
  for (let k = 0; k < t.length; k += 9) for (let j = 0; j < 3; j++) {
    const p = k + j * 3, q = k + (j + 1) % 3 * 3, h0 = t[p + 1] * s + y - Y, h1 = t[q + 1] * s + y - Y
    if (h0 > 0 === h1 > 0) continue
    const m = h0 / (h0 - h1), [u, w] = quarterRotate((t[p] + (t[q] - t[p]) * m) * s, (t[p + 2] + (t[q + 2] - t[p + 2]) * m) * s, a.r)
    if (Math.abs(u + x - f.x) < half && Math.abs(w + z - f.z) < half) return true
  }
  return false
}
/** The same rule for walls and pillars (Luke, Jan 2): an infill that one of them runs through is left open. Gates, bowls, the exit and walkway ends keep theirs. */
function openUnderWalls(day: PrebuiltDay, strings: string[], boxSets: number[][], fills: Building[], fixed: Building[], wallsFor: (day: PrebuiltDay, fills: Building[]) => number[][]): { day: PrebuiltDay; fills: Building[] } {
  const same = (a: Building, b: Building) => Math.hypot(a.x - b.x, a.z - b.z) < 4 && Math.abs(a.top - b.top) < 1, stays = new Set<string>()
  for (;;) {
    const pieces = [...Array.from({ length: day.lt.length / 10 }, (_, i) => [strings[day.lt[i * 10]], ...day.lt.slice(i * 10 + 1, i * 10 + 6)]),
      ...wallsFor(day, fills).map(w => [srcOf.get(w)!, ...w.slice(2, 7)])] as [string, number, number, number, number, number][]
    const cut = (f: Building) => !fixed.some(p => same(p, f)) && pieces.some(p => cutsInfill(f, ...p))
    const open = fills.filter(f => !cut(f))
    let bw = day.bw
    for (let i = bw.length - 10; i >= 0; i -= 10) {
      const f = { x: bw[i + 1], z: bw[i + 3], top: bw[i + 2] + 0.5 }, key = [f.x, f.z, f.top].join()
      if (stays.has(key) || !cut(f)) continue
      const rest = [...bw.slice(0, i), ...bw.slice(i + 10)]
      if (new DeckNetwork({ ...day, bw: rest }, strings, boxSets).openEnds().length) stays.add(key)
      else bw = rest
    }
    // Walls of an opened infill are gone as well, and with them their own overlaps.
    if (open.length === fills.length && bw.length === day.bw.length) return { day, fills }
    fills = open; day = { ...day, bw }
  }
}

export interface FinishedSeed { day: PrebuiltDay; net: DeckNetwork; cisterns: number; filled: number; raised: number }
/** Walls, doors and cisterns for a seed, or null when something would be left open. day.cb: roofs and ruins only. must: holes that get a platform in any case (gates stand there). */
export function finishSeed(day: PrebuiltDay, hadWalls: WallSpot[], never: Set<string>, hadPools: number[][],
  strings: string[], boxSets: number[][], seed: number, cisterns: number, must: Building[] = [], raise?: Raise): FinishedSeed | null {
  const intern = (s: string) => { const i = strings.indexOf(s); return i < 0 ? strings.push(s) - 1 : i }
  let raised: Building[] = []
  if (raise) ({ day, raised } = raiseBuildings(day, strings, boxSets, seed, raise))
  const nodes = new DeckNetwork(day, strings, boxSets).nodes, tiles = placedOf(nodes)
  let buildings = buildingsOf(day, nodes)
  const floors = buildingsOf(day, []), more = must.filter(m => !floors.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 4 && Math.abs(b.top - m.top) < 1)), built = [...buildings, ...more.filter(m => !buildings.some(b => Math.hypot(b.x - m.x, b.z - m.z) < 4 && Math.abs(b.top - m.top) < 1))]
  const picks = planCisterns(hadPools, tiles, built, seed, cisterns)
  let filled = planFills(tiles, built, picks, seed).filter(f => !raised.some(h => Math.abs(h.top - f.top) < 1 && Math.abs(h.x - f.x) + Math.abs(h.z - f.z) <= CELL + 1))
  if (raise) {
    const open = openUnderRoofs(day, strings, boxSets, more, filled, [...must, ...raise.avoid])
    if (!open) return null
    day = open.day; filled = open.fills
    const clear = openUnderWalls(day, strings, boxSets, filled, [...must, ...raise.avoid], (d, f) => planWalls([...buildingsOf(d, nodes), ...more, ...f], tiles, hadWalls, never))
    day = clear.day; filled = clear.fills; buildings = buildingsOf(day, nodes)
  }
  const fills = [...more, ...filled], roof = intern(CONFIG.pinkzone.flatTileSrc)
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
  if (net.openEnds().length || auditPathWalls(done, strings, boxSets).some(c => c.status === 'closed') || auditCisterns(done, strings).length || auditBuildingOverlaps(done, strings).length) return null
  return { day: done, net, cisterns: picks.length, filled: fills.length, raised: raised.length }
}
