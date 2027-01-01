/**
 * generate.ts - builds one partial seed around fixed gate tiles. Pure, no engine.
 *
 * Same steps as the net generator in level/generator.ts (height regions, ramps, links, prune dead ends, thin), with two
 * differences: gate tiles are fixed before anything else, and a seed can hold several separate zones. Zones never link
 * to each other, so getting from one to the other takes a trip through other seeds.
 * Every opening joins a neighbour at the same height: no dead ends and no walkway that stops in the air.
 */
import { ALL_DIRS, Dir, DX, DZ, OPP } from '../level/tiles'

export interface Spot { col: number; row: number; tier: number }
export interface ZoneSpec {
  /** Gate tiles (and the spawn): flat, at this height, all connected to each other. */
  fixed: Spot[]
  /** Cells the zone may claim before pruning, min and max. */
  claim: readonly [number, number]
  /** Extra height regions, for more ramps. */
  extraRegions: number
}
/** tier = deck level; for a ramp, the level of its low end. up = uphill side of a ramp. arms = open sides. */
export interface Cell { col: number; row: number; tier: number; zone: number; up?: Dir; arms: Dir[] }
export type Plan = Map<string, Cell>

export const cellKey = (col: number, row: number) => col + ',' + row
/** Row 0 is the north edge, so north (+z) is row - 1. */
export const step = (col: number, row: number, d: Dir) => ({ col: col + DX[d], row: row - DZ[d] })

const ATTEMPTS = 4000
const CANDIDATES = 10
const MAX_TIER = 3
/** Share of the flat links that thinning tries to remove: more = winding paths, less = an open grid. */
const THIN_MIN = 0.3, THIN_MAX = 0.7

export function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Best of a few valid layouts, or null if none came up. */
export function generatePlan(zones: readonly ZoneSpec[], cols: number, rows: number, rand: () => number): Plan | null {
  let best: Plan | null = null, bestScore = -1, found = 0
  for (let i = 0; i < ATTEMPTS && found < CANDIDATES; i++) {
    const plan = attempt(zones, cols, rows, rand)
    if (!plan) continue
    found++
    // Ramps first, then junctions; a four-way crossing costs, as many of them read as a flat grid.
    let score = rand() * 3, ramps = 0
    for (const c of plan.values()) {
      if (c.up !== undefined) ramps++
      else score += c.arms.length === 3 ? 0.5 : c.arms.length === 4 ? -0.8 : 0.3
    }
    score += Math.min(ramps, 5) * 3
    if (score > bestScore) { best = plan; bestScore = score }
  }
  return best
}

function attempt(zones: readonly ZoneSpec[], cols: number, rows: number, rand: () => number): Plan | null {
  const pick = <T>(a: T[]): T => a[Math.floor(rand() * a.length)]
  const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  const plan: Plan = new Map(), fixed = new Set<string>()
  const near = (c: Cell, d: Dir) => { const n = step(c.col, c.row, d); return plan.get(cellKey(n.col, n.row)) }

  // 1. Height regions: grow every zone outward from its fixed tiles; a new cell takes the height of the cell it grew from.
  for (let z = 0; z < zones.length; z++) for (const s of zones[z].fixed) {
    plan.set(cellKey(s.col, s.row), { ...s, zone: z, arms: [] })
    fixed.add(cellKey(s.col, s.row))
  }
  const todo = zones.map(z => z.claim[0] + Math.floor(rand() * (z.claim[1] - z.claim[0] + 1)) - z.fixed.length)
  const extra = zones.map(z => z.extraRegions)
  while (todo.some(n => n > 0)) {
    const z = pick(todo.map((n, i) => n > 0 ? i : -1).filter(i => i >= 0))
    todo[z]--
    const edge: Cell[] = []
    for (const c of plan.values()) if (c.zone === z) for (const d of ALL_DIRS) {
      const n = step(c.col, c.row, d)
      if (n.col >= 0 && n.row >= 0 && n.col < cols && n.row < rows && !plan.has(cellKey(n.col, n.row))) edge.push({ ...n, tier: c.tier, zone: z, arms: [] })
    }
    if (!edge.length) { todo[z] = 0; continue }
    const c = pick(edge)
    if (extra[z] > 0 && rand() < 0.4) { extra[z]--; c.tier = Math.max(1, Math.min(MAX_TIER, c.tier + (rand() < 0.5 ? 1 : -1))) }
    plan.set(cellKey(c.col, c.row), c)
  }

  // 2. Ramps: low neighbour behind, high neighbour ahead, never two ramps side by side.
  const ramps: [Cell, Dir][] = []
  for (const c of plan.values()) if (!fixed.has(cellKey(c.col, c.row))) for (const d of ALL_DIRS) {
    const hi = near(c, d), lo = near(c, OPP[d])
    if (hi?.zone === c.zone && lo?.zone === c.zone && hi.tier === lo.tier + 1 && (c.tier === lo.tier || c.tier === hi.tier)) ramps.push([c, d])
  }
  for (const [c, d] of shuffle(ramps)) {
    if (c.up !== undefined || ALL_DIRS.some(q => near(c, q)?.up !== undefined)) continue
    if (rand() < 0.25) continue
    c.up = d
    c.tier = near(c, OPP[d])!.tier
  }

  // 3. Links: flat neighbours on one level, and the two ends of each ramp.
  const meets = (c: Cell, d: Dir): number | null => c.up === undefined ? c.tier : d === c.up ? c.tier + 1 : d === OPP[c.up] ? c.tier : null
  for (const c of plan.values()) c.arms = ALL_DIRS.filter(d => {
    const n = near(c, d), h = meets(c, d)
    return n !== undefined && n.zone === c.zone && h !== null && meets(n, OPP[d]) === h
  })

  // 4. Prune dead ends, then drop whatever is not connected to the zone's fixed tiles.
  const drop = (c: Cell) => { plan.delete(cellKey(c.col, c.row)); for (const d of c.arms) { const n = near(c, d); if (n) n.arms = n.arms.filter(q => q !== OPP[d]) } }
  const prune = () => { for (let again = true; again;) { again = false; for (const c of [...plan.values()]) if (c.arms.length < 2) { drop(c); again = true } } }
  const reach = (from: Cell) => {
    const seen = new Set<Cell>([from]), queue = [from]
    while (queue.length) { const c = queue.pop()!; for (const d of c.arms) { const n = near(c, d)!; if (!seen.has(n)) { seen.add(n); queue.push(n) } } }
    return seen
  }
  prune()
  const keep = new Set<Cell>()
  for (const z of zones) {
    const first = plan.get(cellKey(z.fixed[0].col, z.fixed[0].row))
    if (!first) return null
    const zone = reach(first)
    for (const s of z.fixed) { const c = plan.get(cellKey(s.col, s.row)); if (!c || !zone.has(c)) return null }
    for (const c of zone) keep.add(c)
  }
  for (const c of [...plan.values()]) if (!keep.has(c)) drop(c)

  // 5. Thin: take out flat links while every tile keeps two and the zone stays in one piece.
  const links: [Cell, Dir][] = []
  for (const c of plan.values()) if (c.up === undefined) for (const d of [0, 1] as Dir[]) if (c.arms.includes(d) && near(c, d)!.up === undefined) links.push([c, d])
  let cut = Math.floor(links.length * (THIN_MIN + rand() * (THIN_MAX - THIN_MIN)))
  for (const [c, d] of shuffle(links)) {
    if (cut <= 0) break
    const n = near(c, d)!
    if (c.arms.length < 3 || n.arms.length < 3) continue
    const ca = c.arms, na = n.arms
    c.arms = ca.filter(q => q !== d)
    n.arms = na.filter(q => q !== OPP[d])
    if (!reach(c).has(n)) { c.arms = ca; n.arms = na } else cut--
  }
  return plan
}
