/** Vegetation must rest on final architecture at its own height and appear no earlier than that architecture. */
import { PrebuiltDay } from './prebuiltTypes'
import { ArchitectureScene, ArchInstance, archRay } from './architectureMesh'
import { TOWER_SHAPE_RE } from './towerHeights'

/** Maximum vertical gap between a vegetation anchor and its supporting surface, in metres. */
export const VEGETATION_TOLERANCE = 0.15
/** Default height of a lily pad above its water surface (src/client/lilypads.ts). */
export const LILYPAD_ABOVE_WATER = 0.05

export interface VegetationAnchor {
  model: string
  x: number; y: number; z: number
  yaw: number
}
export interface VegetationSupport {
  instance: ArchInstance
  surfaceY: number
  stage: number
}
export interface VegetationIssue {
  type: 'moss' | 'lilypad'
  index: number
  reason: 'unsupported' | 'support-not-revealed' | 'invalid-record'
  model: string
  x: number; y: number; z: number
  stage: number | null
  supportStage: number | null
}

function supportStage(day: PrebuiltDay, i: ArchInstance): number {
  switch (i.key) {
    case 'lt': return day.lt[i.index + 8]
    case 'cb': return day.cb[i.index + 8]
    case 'cw': return day.cw[i.index + 6]
    case 'bw': return 0 // Bowls and court caps are spawned immediately.
    default: return Infinity
  }
}

/** Cast short downward rays just inside the lip, where the top of the moss meets the deck. */
export function vegetationSupports(day: PrebuiltDay, sc: ArchitectureScene, c: VegetationAnchor): VegetationSupport[] {
  if (![c.x, c.y, c.z, c.yaw].every(Number.isFinite)) return []
  const a = c.yaw * Math.PI / 180
  const nx = Math.sin(a), nz = Math.cos(a)
  // Local +X tangent, corresponding to quarter rotation [x, z] -> [z, -x] at yaw 90.
  const tx = Math.cos(a), tz = -Math.sin(a)
  const tol = VEGETATION_TOLERANCE
  const near = sc.near([c.x - 1, c.y - tol, c.z - 1], [c.x + 1, c.y + tol, c.z + 1])
  const probes: Array<[number, number]> = c.model === 'corner'
    ? [[-.16, -.16], [-.3, -.3], [-.45, -.16], [-.16, -.45]]
    : [[0, -.16], [0, -.3], [0, -.45]]
  const out: VegetationSupport[] = []
  for (const i of near) {
    let best = Infinity, surfaceY = 0
    for (const [side, outDist] of probes) {
      const p: [number, number, number] = [
        c.x + tx * side + nx * outDist,
        c.y + tol,
        c.z + tz * side + nz * outDist,
      ]
      for (const h of archRay(i, p, [0, -1, 0], tol * 2)) {
        const y = p[1] - h, gap = Math.abs(y - c.y)
        if (gap <= tol + 1e-6 && gap < best) { best = gap; surfaceY = y }
      }
    }
    if (Number.isFinite(best)) out.push({ instance: i, surfaceY, stage: supportStage(day, i) })
  }
  return out
}

export function earliestSupport(supports: VegetationSupport[]): VegetationSupport | undefined {
  let best: VegetationSupport | undefined
  for (const s of supports) {
    if (!Number.isInteger(s.stage) || s.stage < 0) continue
    if (!best || s.stage < best.stage) best = s
  }
  return best
}

function anchor(day: PrebuiltDay, strings: readonly string[], i: number): VegetationAnchor {
  const m = day.ms
  return { model: strings[m[i]] ?? '', x: m[i + 1], y: m[i + 2], z: m[i + 3], yaw: m[i + 4] }
}

function lilyIssue(day: PrebuiltDay, i: number): VegetationIssue | null {
  const l = day.lp
  const offset = l[i + 4] ?? 0
  let badStage: number | null = null
  if (!day.w || !day.w.length || !l.slice(i, i + 5).every(Number.isFinite) || l[i + 2] <= 0) {
    return { type: 'lilypad', index: i, reason: 'invalid-record', model: 'lilypad', x: l[i], y: NaN, z: l[i + 1], stage: null, supportStage: null }
  }
  for (let s = 0; s < day.w.length; s++) {
    if (!Number.isFinite(day.w[s]) || Math.abs(LILYPAD_ABOVE_WATER + offset) > VEGETATION_TOLERANCE + 1e-6) {
      badStage = s
      break
    }
  }
  if (badStage === null) return null
  return {
    type: 'lilypad', index: i, reason: 'unsupported', model: 'lilypad',
    x: l[i], y: day.w[badStage] + LILYPAD_ABOVE_WATER + offset, z: l[i + 1],
    stage: badStage, supportStage: null,
  }
}

/** Every moss drape and fixed lily pad, including support at every water stage. */
export function auditVegetation(day: PrebuiltDay, strings: readonly string[]): VegetationIssue[] {
  const out: VegetationIssue[] = []
  const ms = day.ms ?? [], lp = day.lp ?? []
  if (ms.length % 9) out.push({ type: 'moss', index: ms.length - ms.length % 9, reason: 'invalid-record', model: '', x: NaN, y: NaN, z: NaN, stage: null, supportStage: null })
  if (lp.length % 5) out.push({ type: 'lilypad', index: lp.length - lp.length % 5, reason: 'invalid-record', model: 'lilypad', x: NaN, y: NaN, z: NaN, stage: null, supportStage: null })
  if (ms.length) {
    const sc = new ArchitectureScene(day, strings)
    for (let i = 0; i + 8 < ms.length; i += 9) {
      const c = anchor(day, strings, i)
      const supports = vegetationSupports(day, sc, c)
      const best = earliestSupport(supports)
      const stage = ms[i + 8]
      let reason: VegetationIssue['reason'] | null = null
      if (!Number.isInteger(stage) || stage < 0) reason = 'invalid-record'
      else if (!best) reason = 'unsupported'
      else if (stage < best.stage) reason = 'support-not-revealed'
      if (reason) out.push({ type: 'moss', index: i, reason, model: c.model, x: c.x, y: c.y, z: c.z, stage, supportStage: best ? best.stage : null })
    }
  }
  for (let i = 0; i + 4 < lp.length; i += 5) {
    const issue = lilyIssue(day, i)
    if (issue) out.push(issue)
  }
  return out
}

/**
 * Towers fused into level tiles rise above the initial water just like city towers,
 * which are always visible. Restore that same initial visibility after all architecture edits.
 */
export function revealFusedTowers(day: PrebuiltDay, strings: readonly string[]): PrebuiltDay {
  let lt = day.lt
  for (let i = 0; i < day.lt.length; i += 10) {
    if (day.lt[i + 8] <= 0 || !TOWER_SHAPE_RE.test(strings[day.lt[i]] ?? '')) continue
    if (lt === day.lt) lt = day.lt.slice()
    lt[i + 8] = 0
  }
  return lt === day.lt ? day : { ...day, lt }
}

/** Remove physically unsupported moss and delay every remaining piece until its support exists. */
export function fixVegetationSupport(day: PrebuiltDay, strings: readonly string[]): PrebuiltDay {
  let result = day
  const ms = day.ms ?? []
  if (ms.length) {
    const sc = new ArchitectureScene(day, strings)
    const next: number[] = []
    let changed = ms.length % 9 !== 0
    for (let i = 0; i + 8 < ms.length; i += 9) {
      const best = earliestSupport(vegetationSupports(day, sc, anchor(day, strings, i)))
      if (!best) { changed = true; continue }
      const row = ms.slice(i, i + 9)
      const stage = row[8]
      if (!Number.isInteger(stage) || stage < 0) {
        row[8] = best.stage
        changed = true
      } else if (stage < best.stage) {
        row[8] = best.stage
        changed = true
      }
      next.push(...row)
    }
    if (changed) result = { ...result, ms: next }
  }
  const lp = day.lp ?? []
  let nextLp: number[] | null = null
  for (let i = 0; i + 4 < lp.length; i += 5) {
    const issue = lilyIssue(day, i)
    if (!issue) continue
    if (!nextLp) nextLp = lp.slice()
    if (Number.isFinite(lp[i + 4]) && issue.reason === 'unsupported') nextLp[i + 4] = 0
  }
  if (nextLp) result = { ...result, lp: nextLp }
  return result
}
