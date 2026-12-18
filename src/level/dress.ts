/**
 * dress.ts — seeded dressing pass: picks which tiles show a cosmetic variant model.
 *
 * Pure and deterministic: same tiles + seed → same `variant` fields on every client. Own RNG
 * (mulberry32 of seed * 31 + 7), never Math.random. Never touches transitions, 'end' tiles, the
 * spawn tile or its neighbours, and only uses variants listed in CONFIG.dress.catalogue.
 * The walkable layout is unchanged; only `p.variant` is written.
 *
 * Steps:
 *   1. Candidates = eligible tiles whose type has a catalogue entry ("swappable").
 *   2. Target count = aim × candidates, clamped to [min, max] share. Split into per-variant quotas
 *      ∝ weight × tiles of that variant's type (largest remainder), so the mix is the same every seed.
 *   3. Districts: seeded centres spread over (x, z, tier) (k-means++ style), each with a theme.
 *   4. Every (tile, variant) option is scored (scoreOption) and taken greedily, best first, while it
 *      respects its quota, same-variant spacing on its tier, and no swapped walkway neighbour.
 *      Leftover slots are filled ignoring quotas; if still under min, spacing is relaxed to 1 cell.
 */
import { CONFIG } from '../config'
import { Placed, STEP, baseSpawnTile } from './generator'
import { DX, DZ, OPP, highDirAt, openingsAt } from './tiles'

export interface DressStats { swapped: number; eligible: number; byVariant: Record<string, number> }

type DressCfg = typeof CONFIG.dress
type Pos = { x: number; z: number; tier: number }
interface District extends Pos { theme: string }

/** '<type>:<variant>', the key used in CONFIG.dress.variants / themes and DressStats.byVariant. */
export const variantKey = (type: string, variant: string) => `${type}:${variant}`

function mulberry32(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tierOf = (p: Placed) => p.tier ?? 0
/** Cell-unit position; the shifted lattice sits half a cell off in x and z. */
const posOf = (p: Placed): Pos => ({ x: p.x + (p.lat ? 0.5 : 0), z: p.z + (p.lat ? 0.5 : 0), tier: tierOf(p) })
const planar = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.z - b.z)
const r3 = (y: number) => Math.round(y * 1000) / 1000
const edgeY = (p: Placed, d: number) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
const isTransition = (p: Placed) => !!p.kind || !!p.model

function cfgVariant(cfg: DressCfg, key: string): { weight: number; spacing: number } {
  return cfg.variants[key] ?? { weight: 1, spacing: 2 }
}

/** Variants the catalogue offers for a tile's type (empty for transitions and uncatalogued types). */
export function variantsFor(p: Placed, cfg: DressCfg = CONFIG.dress): string[] {
  if (isTransition(p) || p.type === 'end') return []
  const list = (cfg.catalogue as Record<string, string[] | undefined>)[p.type] ?? []
  return list.filter(v => cfgVariant(cfg, variantKey(p.type, v)).weight > 0)
}

/** Base eligibility (before the catalogue): not a transition, not 'end', not within spawnClear of the spawn tile. */
export function isEligible(p: Placed, spawn: Placed | undefined, cfg: DressCfg = CONFIG.dress): boolean {
  if (isTransition(p) || p.type === 'end') return false
  if (!spawn) return true
  if (p === spawn) return false
  return !(planar(posOf(p), posOf(spawn)) <= cfg.spawnClear + 0.001 && Math.abs(p.y - spawn.y) <= STEP + 0.01)
}

/** Same-lattice tiles joined to p by matched openings at the same edge height (transitions excluded). */
function walkwayLinks(tiles: Placed[]): Map<Placed, Placed[]> {
  const at = new Map<string, Placed>()
  for (const p of tiles) if (!isTransition(p)) at.set((p.lat ? 1 : 0) + '|' + p.x + ',' + p.z, p)
  const out = new Map<Placed, Placed[]>()
  for (const p of tiles) {
    if (isTransition(p)) continue
    const list: Placed[] = []
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.lat ? 1 : 0) + '|' + (p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (q && openingsAt(q.type, q.r).has(OPP[d]) && edgeY(q, OPP[d]) === edgeY(p, d)) list.push(q)
    }
    out.set(p, list)
  }
  return out
}

function districtDist(a: Pos, b: Pos, cfg: DressCfg): number {
  const dt = (a.tier - b.tier) * cfg.districts.tierScale
  return Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2 + dt * dt)
}

function pickWeighted<T>(items: T[], weight: (t: T) => number, rand: () => number): T {
  const total = items.reduce((s, t) => s + Math.max(0, weight(t)), 0)
  if (total <= 0) return items[Math.floor(rand() * items.length)]
  let u = rand() * total
  for (const t of items) { u -= Math.max(0, weight(t)); if (u <= 0) return t }
  return items[items.length - 1]
}

/** Seeded district centres over the candidates: first uniform, then ∝ squared distance to the nearest centre. */
export function makeDistricts(cands: Placed[], rand: () => number, cfg: DressCfg = CONFIG.dress): District[] {
  const dc = cfg.districts
  const k = Math.min(cands.length, Math.max(dc.minCount, Math.round(cands.length / Math.max(1, dc.perTiles))))
  const themes = Object.keys(dc.themes)
  const out: District[] = []
  const pts = cands.map(posOf)
  for (let i = 0; i < k; i++) {
    const c = i === 0 ? pts[Math.floor(rand() * pts.length)]
      : pickWeighted(pts, p => Math.min(...out.map(o => districtDist(p, o, cfg))) ** 2, rand)
    const theme = themes.length ? pickWeighted(themes, t => dc.themes[t].weight, rand) : ''
    out.push({ ...c, theme })
  }
  return out
}

/** Desirability of giving tile p variant `key` (before jitter). Planner rules plug in here. */
export function scoreOption(p: Placed, key: string, districts: District[], cfg: DressCfg = CONFIG.dress): number {
  const dc = cfg.districts
  const pos = posOf(p)
  let aff = dc.outside
  for (const d of districts) {
    const f = Math.exp(-((districtDist(pos, d, cfg) / dc.radius) ** 2)) * (dc.themes[d.theme]?.mult[key] ?? 1)
    if (f > aff) aff = f
  }
  return cfgVariant(cfg, key).weight * aff
}

/** Split `total` into integer quotas ∝ shares (largest remainder; ties by key order). */
function apportion(shares: Record<string, number>, total: number): Record<string, number> {
  const keys = Object.keys(shares).sort()
  const sum = keys.reduce((s, k) => s + shares[k], 0)
  const out: Record<string, number> = {}
  if (sum <= 0) { for (const k of keys) out[k] = 0; return out }
  const rem: Array<[string, number]> = []
  let given = 0
  for (const k of keys) {
    const exact = (total * shares[k]) / sum
    out[k] = Math.floor(exact); given += out[k]
    rem.push([k, exact - out[k]])
  }
  rem.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  for (let i = 0; given < total && i < rem.length; i++, given++) out[rem[i][0]]++
  return out
}

/** Choose variants for `tiles` in place (clears any previous `variant` first). */
export function dressLevel(tiles: Placed[], seed: number): DressStats {
  for (const p of tiles) delete p.variant
  const cfg = CONFIG.dress
  const stats: DressStats = { swapped: 0, eligible: 0, byVariant: {} }
  if (!cfg.enabled) return stats
  const rand = mulberry32((Math.imul(seed | 0, 31) + 7) | 0)

  // The player lands on the tier-0 main tile at cell (0, 0) (render.ts spawnPoint); baseSpawnTile can return an upper-tier tile.
  const spawn = tiles.find(p => p.x === 0 && p.z === 0 && !p.lat && !p.kind && (p.tier ?? 0) === 0) ?? baseSpawnTile(1, tiles)
  const order = (a: Placed, b: Placed) => tierOf(a) - tierOf(b) || (a.lat ?? 0) - (b.lat ?? 0) || a.x - b.x || a.z - b.z || a.y - b.y
  const cands = tiles.filter(p => isEligible(p, spawn, cfg) && variantsFor(p, cfg).length > 0).sort(order)
  stats.eligible = cands.length
  if (!cands.length) return stats

  const { min, aim, max } = cfg.targetShare
  const n = cands.length
  const minCount = Math.ceil(min * n - 1e-9)
  const target = Math.max(minCount, Math.min(Math.floor(max * n + 1e-9), Math.round(aim * n)))

  const shares: Record<string, number> = {}
  for (const p of cands) for (const v of variantsFor(p, cfg)) {
    const key = variantKey(p.type, v)
    shares[key] = (shares[key] ?? 0) + cfgVariant(cfg, key).weight
  }
  const quota = apportion(shares, target)

  const districts = makeDistricts(cands, rand, cfg)
  const options: Array<{ p: Placed; v: string; key: string; score: number }> = []
  for (const p of cands) for (const v of variantsFor(p, cfg)) {
    const key = variantKey(p.type, v)
    options.push({ p, v, key, score: scoreOption(p, key, districts, cfg) + cfg.districts.jitter * rand() })
  }
  options.sort((a, b) => b.score - a.score)

  const links = walkwayLinks(tiles)
  const placed = new Map<string, Pos[]>()
  const used: Record<string, number> = {}
  const fits = (o: { p: Placed; key: string }, spacing: number) => {
    if (o.p.variant) return false
    if (cfg.noAdjacent && (links.get(o.p) ?? []).some(q => !!q.variant)) return false
    const pos = posOf(o.p)
    return !(placed.get(o.key) ?? []).some(q => q.tier === pos.tier && planar(q, pos) < spacing - 0.001)
  }
  const take = (o: { p: Placed; v: string; key: string }) => {
    o.p.variant = o.v
    const list = placed.get(o.key) ?? []
    list.push(posOf(o.p)); placed.set(o.key, list)
    used[o.key] = (used[o.key] ?? 0) + 1
    stats.swapped++
  }
  // 1: quotas; 2: any variant up to target; 3: spacing relaxed to 1 cell, up to min.
  for (const o of options) {
    if (stats.swapped >= target) break
    if ((used[o.key] ?? 0) < (quota[o.key] ?? 0) && fits(o, cfgVariant(cfg, o.key).spacing)) take(o)
  }
  for (const o of options) {
    if (stats.swapped >= target) break
    if (fits(o, cfgVariant(cfg, o.key).spacing)) take(o)
  }
  for (const o of options) {
    if (stats.swapped >= minCount) break
    if (fits(o, Math.min(1, cfgVariant(cfg, o.key).spacing))) take(o)
  }
  for (const k of Object.keys(used).sort()) stats.byVariant[k] = used[k]
  return stats
}
