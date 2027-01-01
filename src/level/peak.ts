/**
 * peak.ts — dense peak prototype: Layer 1 checks + seed retry (CONFIG.peak).
 *
 * Layer 1 = the top pink-zone band (CONFIG.voids.levelBands[0]: the top deck and the one below).
 * A tile is in Layer 1 if its deck is in that band, or it is a ramp whose top reaches the band.
 * Connected = joined through matched walkway openings / transitions (the same adjacency scripts/shift-test.ts checks).
 * generatePeakLevel: main generator (startGenJob) → stacked tiers (startTierJob, held to the peak footprint in shift.ts)
 * → peak check. A seed that fails is skipped for the next one, up to CONFIG.peak.maxSeedTries; if none passes, the best
 * one (fewest Layer 1 pieces, then most top-deck flat tiles) is kept. CONFIG.peak.enabled = false: first seed, no check.
 * Pure and deterministic.
 */
import { CONFIG } from '../config'
import { startGenJob, Placed, STEP, MIN_Y, STACK_DROP } from './generator'
import { startTierJob, ShiftResult } from './shift'
import { openingsAt, highDirAt, rotDir, OPP, DX, DZ, S, Dir } from './tiles'
import { topDeckLevel } from './levelVoids'
import type { GenResult } from './generator'

const r3 = (y: number) => Math.round(y * 1000) / 1000
const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
const edgeY = (p: Placed, d: Dir) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
const lvlOf = (p: Placed) => Math.round((p.y + STACK_DROP - MIN_Y) / STEP)
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind

/** Walkable adjacency (matched openings at the same edge height, plus transitions), as in scripts/shift-test.ts. */
export function walkAdjacency(tiles: Placed[]): Map<Placed, Set<Placed>> {
  const adj = new Map<Placed, Set<Placed>>()
  tiles.forEach(p => adj.set(p, new Set()))
  const link = (a: Placed, b: Placed) => { adj.get(a)!.add(b); adj.get(b)!.add(a) }
  const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
  for (const p of tiles) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
  const isT = (p?: Placed) => !!p && !!p.kind
  for (const p of tiles) {
    if (p.kind) {
      const sd = rotDir(S, p.r), f = OPP[sd] as Dir
      const n = mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd]))
      if (n && !isT(n) && openingsAt(n.type, n.r).has(OPP[sd] as Dir) && eq(edgeY(n, OPP[sd] as Dir), p.y)) link(p, n)
      const corner = (side: Dir) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
      const right = rotDir(f, 1), left = rotDir(f, 3)
      if (p.kind === 'transition-b') {
        for (const [T, s] of [[corner(right), left], [corner(left), right]] as Array<[Placed | undefined, Dir]>)
          if (T && T.type !== 'ramp' && eq(T.y, p.y) && openingsAt(T.type, T.r).has(s)) link(p, T)
      } else {
        const T = p.mirror ? corner(left) : corner(right), side = p.mirror ? right : left
        if (T && T.type !== 'ramp' && eq(T.y, p.y) && (T.extra ?? []).includes(side) && !openingsAt(T.type, T.r).has(side)) link(p, T)
      }
      continue
    }
    const at = p.lat ? shAt : mainAt
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (q && !isT(q) && openingsAt(q.type, q.r).has(OPP[d] as Dir) && eq(edgeY(q, OPP[d] as Dir), edgeY(p, d))) link(p, q)
    }
  }
  return adj
}

export interface PeakCheck { ok: boolean; pieces: number; sizes: number[]; topFlat: number; top: number; reason: string }

export function layer1Tiles(tiles: Placed[]): Placed[] {
  const top = topDeckLevel(tiles)
  const band = CONFIG.voids.levelBands[0]
  const lo = top - Math.max(band[0], band[1])
  return tiles.filter(p => lvlOf(p) >= lo || (isRamp(p) && lvlOf(p) + 1 >= lo))
}

export function checkPeak(tiles: Placed[]): PeakCheck {
  const PK = CONFIG.peak
  const top = tiles.length ? topDeckLevel(tiles) : 0
  const l1 = layer1Tiles(tiles)
  const adj = walkAdjacency(tiles)
  const set = new Set(l1), seen = new Set<Placed>(), sizes: number[] = []
  for (const n of l1) {
    if (seen.has(n)) continue
    const comp = [n]; seen.add(n)
    for (let i = 0; i < comp.length; i++) for (const m of adj.get(comp[i])!) if (set.has(m) && !seen.has(m)) { seen.add(m); comp.push(m) }
    sizes.push(comp.length)
  }
  sizes.sort((a, b) => b - a)
  const topFlat = tiles.filter(p => lvlOf(p) === top && !isRamp(p) && !p.kind).length
  const reasons: string[] = []
  if (!l1.length) reasons.push('no Layer 1 tiles')
  if (PK.requireConnected && sizes.length > 1) reasons.push('Layer 1 in ' + sizes.length + ' pieces')
  if (topFlat < PK.minTopFlat) reasons.push('top deck flat tiles ' + topFlat + ' < ' + PK.minTopFlat)
  return { ok: reasons.length === 0, pieces: sizes.length, sizes, topFlat, top, reason: reasons.join(', ') }
}

export interface PeakLevel {
  startSeed: number
  /** Winning main-generator seed of the chosen level, null if no seed generated at all. */
  winning: number | null
  res: GenResult | null
  shift: ShiftResult | null
  check: PeakCheck | null
  /** Seeds tried (including the chosen one). */
  tries: number
  /** Seeds skipped because the peak check failed. */
  rejected: number
  passed: boolean
  ms: number
}

const better = (a: PeakCheck, b: PeakCheck) => a.pieces !== b.pieces ? a.pieces < b.pieces : a.topFlat > b.topFlat

/** Synchronous full level generation with the peak rule (tests / scripts). */
export function generatePeakLevel(startSeed: number): PeakLevel {
  const t0 = Date.now()
  const PK = CONFIG.peak
  const out: PeakLevel = { startSeed, winning: null, res: null, shift: null, check: null, tries: 0, rejected: 0, passed: false, ms: 0 }
  let best: PeakLevel | null = null
  let seed = startSeed
  const maxTries = PK.enabled ? Math.max(1, PK.maxSeedTries) : 1
  for (let n = 0; n < maxTries; n++) {
    const job = startGenJob(seed)
    let res = job.step(1e9)
    while (!res && !job.dead) res = job.step(1e9)
    out.tries++
    if (!res || res.winning === null) break
    const tj = startTierJob(res.tiles, res.winning)
    let sh = tj.step(1e9)
    while (!sh) sh = tj.step(1e9)
    const check = checkPeak(sh.tiles)
    const cand: PeakLevel = { ...out, winning: res.winning, res, shift: sh, check, passed: check.ok }
    if (!PK.enabled || check.ok) { Object.assign(out, cand); out.ms = Date.now() - t0; return out }
    out.rejected++
    if (!best || better(check, best.check!)) best = cand
    seed = res.winning + 1
  }
  if (best) Object.assign(out, best, { tries: out.tries, rejected: out.rejected })
  out.ms = Date.now() - t0
  return out
}

/** Time-sliced version for the scene: call step(budgetMs) once per frame until it returns the level. */
export interface PeakJob { step(budgetMs: number): PeakLevel | null }
export function startPeakJob(startSeed: number): PeakJob {
  const PK = CONFIG.peak
  const maxTries = PK.enabled ? Math.max(1, PK.maxSeedTries) : 1
  const t0 = Date.now()
  let seed = startSeed, n = 0
  let job: ReturnType<typeof startGenJob> | null = startGenJob(seed)
  let tj: ReturnType<typeof startTierJob> | null = null
  let res: GenResult | null = null
  const out: PeakLevel = { startSeed, winning: null, res: null, shift: null, check: null, tries: 0, rejected: 0, passed: false, ms: 0 }
  let best: PeakLevel | null = null
  let done: PeakLevel | null = null
  const finish = (pick: PeakLevel | null) => {
    if (pick) Object.assign(out, { winning: pick.winning, res: pick.res, shift: pick.shift, check: pick.check, passed: pick.passed })
    out.ms = Date.now() - t0
    done = out
    return out
  }
  const nextSeed = (from: number) => {
    n++
    if (n >= maxTries) return finish(best)
    seed = from
    job = startGenJob(seed); tj = null; res = null
    return null
  }
  return {
    step(budgetMs: number) {
      if (done) return done
      const t = Date.now()
      while (Date.now() - t < budgetMs) {
        if (job) {
          const r = job.step(Math.max(1, budgetMs - (Date.now() - t)))
          if (job.dead) return finish(best)
          if (!r) return null
          job = null
          out.tries++
          if (r.winning === null) return finish(best)
          res = r
          tj = startTierJob(r.tiles, r.winning)
          continue
        }
        if (tj && res) {
          const sh = tj.step(Math.max(1, budgetMs - (Date.now() - t)))
          if (!sh) return null
          const check = checkPeak(sh.tiles)
          const cand: PeakLevel = { ...out, winning: res.winning, res, shift: sh, check, passed: check.ok }
          if (!PK.enabled || check.ok) return finish(cand)
          out.rejected++
          if (!best || better(check, best.check!)) best = cand
          const nx = nextSeed(res.winning! + 1)
          if (nx) return nx
        }
      }
      return null
    },
  }
}
