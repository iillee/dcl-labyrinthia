/**
 * levelVoids.ts — one pink zone per water level: assigns exactly one void to each of the top CONFIG.voids.levelCount levels.
 *
 * Levels are deck levels (L index, y = MIN_Y + L × STEP; the generator's tiers overlap in height, so a tier is not a level).
 * "Top" = the highest deck level in the generated city. Each pink-zone level is a band of deck levels given as offsets below
 * the top (CONFIG.voids.levelBands, default [[0,1],[2,3],[4,5]]: top L6–L7, L4–L5, L2–L3 when the top is L7).
 * A void's level = the deck level of its lowest framing deck (Void.deckLevel).
 *
 * Per band, top band first: the best-quality candidate inside the band (existing scoring), not already used, at least
 * minSpacing (plan) from voids already picked for other bands. If the band has none, relax step by step and say so:
 *   1. spacing minSpacing → half → 0
 *   2. drop minQuality
 *   3. minSides 3 → 2.5 → 2 (holes framed on fewer sides)
 *   4. widen the band by 1..3 deck levels (with minSides 2)
 *   5. last resort: the unused candidate nearest in height
 * A band that still has nothing is reported as missing (never silently skipped).
 * Pure and deterministic: same tiles + seed → same result.
 */
import { CONFIG } from '../config'
import { Placed, STEP, MIN_Y } from './generator'
import { findVoidCandidates, Void, VoidsCfg } from './voids'

export interface LevelVoid extends Void {
  /** Pink-zone level: 0 = top band, 1 = next band down, … */
  level: number
  /** Deck levels the band covers, e.g. "L6–L7". */
  band: string
  /** '' when picked under the normal rules, otherwise what was relaxed. */
  relaxed: string
}
export interface LevelVoidResult {
  topDeckLevel: number
  /** Deck level indices used, top first (one per pink-zone level). */
  levels: number[]
  picks: LevelVoid[]
  /** Bands that got no void at all. */
  missing: number[]
  lines: string[]
}

const lvlOfY = (y: number) => Math.round((y - MIN_Y) / STEP)
const key = (v: Void) => `${v.corner.lat},${v.corner.a},${v.corner.b}`
const bandName = (lo: number, hi: number) => lo === hi ? `L${lo}` : `L${lo}–L${hi}`

export function topDeckLevel(tiles: Placed[]): number {
  let top = -Infinity
  for (const p of tiles) top = Math.max(top, lvlOfY(p.y) + (p.type === 'ramp' && !p.kind ? 1 : 0))
  return top
}

export function findLevelVoids(tiles: Placed[], seed: number, cfg: VoidsCfg = CONFIG.voids): LevelVoidResult {
  const bands = cfg.levelBands.slice(0, Math.max(1, cfg.levelCount))
  const top = tiles.length ? topDeckLevel(tiles) : 0
  const levels = bands.map(b => top - b[0])
  const out: LevelVoidResult = { topDeckLevel: top, levels, picks: [], missing: [], lines: [] }
  if (!tiles.length) { out.missing = bands.map((_, i) => i); return out }

  // Candidate pools: normal framing, then relaxed minSides. Sorted by quality (best first) by the finder.
  const sideSteps = [cfg.minSides, ...cfg.relaxSides.filter(s => s < cfg.minSides)]
  const poolCache = new Map<number, Void[]>()
  const pool = (sides: number) => {
    let p = poolCache.get(sides)
    if (!p) {
      p = findVoidCandidates(tiles, seed, { ...cfg, minSides: sides, minQuality: -1, bonusQuality: -1, targetCount: 999, maxCount: 999, minSpacing: 0 })
      poolCache.set(sides, p)
    }
    return p
  }

  const used = new Set<string>()
  bands.forEach((b, li) => {
    const lo = top - b[1], hi = top - b[0]
    const inBand = (v: Void, extra: number) => v.deckLevel >= lo - extra && v.deckLevel <= hi + extra
    const spaced = (v: Void, sp: number) => out.picks.every(o => Math.hypot(o.center.x - v.center.x, o.center.z - v.center.z) >= sp)
    type Try = { sides: number; q: number; sp: number; extra: number; note: string }
    const tries: Try[] = []
    const sp0 = cfg.minSpacing
    for (const sp of [sp0, sp0 / 2, 0]) tries.push({ sides: cfg.minSides, q: cfg.minQuality, sp, extra: 0, note: sp === sp0 ? '' : `spacing ${sp0}→${sp} m` })
    tries.push({ sides: cfg.minSides, q: -1, sp: 0, extra: 0, note: `minQuality ${cfg.minQuality} dropped` })
    for (const s of sideSteps.slice(1)) tries.push({ sides: s, q: -1, sp: 0, extra: 0, note: `minQuality dropped, minSides ${cfg.minSides}→${s}` })
    const loosest = sideSteps[sideSteps.length - 1]
    for (let e = 1; e <= 3; e++) tries.push({ sides: loosest, q: -1, sp: 0, extra: e, note: `band widened by ${e} deck level${e > 1 ? 's' : ''}, minSides ${loosest}` })

    let chosen: Void | null = null, note = ''
    for (const t of tries) {
      const c = pool(t.sides).find(v => !used.has(key(v)) && inBand(v, t.extra) && v.quality >= t.q && spaced(v, t.sp))
      if (c) { chosen = c; note = t.note; break }
    }
    if (!chosen) {
      const mid = (lo + hi) / 2
      const rest = pool(loosest).filter(v => !used.has(key(v)))
        .sort((x, y) => Math.abs(x.deckLevel - mid) - Math.abs(y.deckLevel - mid) || y.quality - x.quality)
      if (rest.length) { chosen = rest[0]; note = `no void in the band even widened: nearest by height, L${chosen.deckLevel}` }
    }
    const band = bandName(lo, hi)
    if (!chosen) {
      out.missing.push(li)
      out.lines.push(`Layer ${li + 1} (${band}): NO VOID even after relaxing`)
      return
    }
    used.add(key(chosen))
    out.picks.push({ ...chosen, level: li, band, relaxed: note })
    out.lines.push(`Layer ${li + 1} (${band}): ${chosen.kind}, deck L${chosen.deckLevel}, ${chosen.size.x}×${chosen.size.z} m, q ${chosen.quality}, `
      + `at (${chosen.center.x}, ${chosen.center.y}, ${chosen.center.z})${note ? ` · relaxed: ${note}` : ''}`)
  })
  return out
}

/** One log line per seed. */
export function logLevelVoids(seed: number, r: LevelVoidResult, ms: number): void {
  const relaxed = r.picks.filter(p => p.relaxed).length
  console.log(`[Voids] seed ${seed}: top deck L${r.topDeckLevel}, levels ${r.levels.map(l => 'L' + l).join(', ')} · ${r.picks.length}/${r.levels.length} pink zones`
    + `${relaxed ? ` · ${relaxed} relaxed` : ''}${r.missing.length ? ` · MISSING Layer(s) ${r.missing.map(i => i + 1).join(', ')}` : ''} · ${ms} ms`)
  for (const l of r.lines) console.log(`[Voids]   ${l}`)
}
