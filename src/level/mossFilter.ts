/** Moss belongs only on exposed, outward-facing convex edges, plus the hut oculus rim. */
import { towerVariantOf } from './towerHeights'
import { PrebuiltDay } from './prebuiltTypes'
import {
  ArchitectureScene, ArchInstance, V3, archEdges, archInside, archRay,
  architectureSrc, quarterRotate, archInstance,
} from './architectureMesh'

const HANG: Record<string, number> = { 'drape-a': 5.6, 'drape-b': 7.2, 'tuft-a': 2.2, corner: 3.0 }
const HALF: Record<string, number> = { 'drape-a': 1.55, 'drape-b': .93, 'tuft-a': .81, corner: 1.14 }

export interface MossCandidate {
  x: number; y: number; z: number; yaw: number
  model: string
  sx?: number; sy?: number
}
export interface MossCheck {
  reason: string | null
  oculus: boolean
  owner: string
}

function local(i: ArchInstance, x: number, z: number): [number, number] {
  return quarterRotate((x - i.x) / i.s, (z - i.z) / i.s, -i.r)
}

function hutCenter(src: string): [number, number] {
  return src.includes('fork-a') ? [0, 32] : src.includes('fork-b') ? [0, 0] : [32, 32]
}

export function isOculusEdge(src: string, x: number, y: number, z: number, nx: number, nz: number): boolean {
  if (!src.includes('/orb-hut-') && !src.includes('/tower05-')) return false
  const top = src.includes('/tower05-') ? towerVariantOf(src).topNative : 29.65
  if (Math.abs(y - top) > .25) return false
  const c = hutCenter(src)
  const dx = x - c[0], dz = z - c[1], d = Math.hypot(dx, dz)
  return d >= 5.5 && d <= 7.8 && (dx * nx + dz * nz) / (d || 1) < -.65
}

/** Local model-edge filter, applied before moss candidates are considered. */
const localCache = new Map<string, string | null>()
export function mossLocalEdgeIssue(src: string, e: readonly number[]): string | null {
  const k = architectureSrc(src) + ':' + e.join(',')
  if (localCache.has(k)) return localCache.get(k)!
  const result = computeLocal(src, e)
  localCache.set(k, result)
  return result
}
function computeLocal(src: string, e: readonly number[]): string | null {
  if (src.includes('/archinfill/')) return 'wall'
  const i = archInstance(src, 0, 1000, 0, 0, 2)
  if (!i) return null
  const x = (e[0] + e[2]), z = (e[1] + e[3]), y = 1000 + e[4] * 2
  const n: [number, number] = [e[5], e[6]]
  if (isOculusEdge(src, x / 2, e[4], z / 2, n[0], n[1])) return null
  return singleIssue(i, x, y, z, n)
}

function singleIssue(i: ArchInstance, x: number, y: number, z: number, n: [number, number]): string | null {
  const at = (out: number, dy: number): V3 => [x + n[0] * out, y + dy, z + n[1] * out]
  const l = local(i, x, z), ly = (y - i.y) / i.s
  const ln = quarterRotate(n[0], n[1], -i.r)
  if (isOculusEdge(i.src, l[0], ly, l[1], ln[0], ln[1])) return null

  // The front of a convex lip must be open immediately above and below the edge.
  if (archInside(i, at(.2, .25)) || archInside(i, at(-.12, .45))) return 'concave-joint'
  if (archInside(i, at(.2, -.3))) return 'covered-edge'
  if (!archInside(i, at(-.2, -.3)) && !archInside(i, at(-.45, -.3))) return 'not-top-edge'

  if (i.src.includes('/orb-hut-') || i.src.includes('/tower05-')) {
    const c = hutCenter(i.src)
    // A roof directly overhead means the anchor is inside the building or its doorway.
    const front = at(.7, .3), back = at(-.5, .3)
    if (archRay(i, front, [0, 1, 0], 250, true).length || archRay(i, back, [0, 1, 0], 250, true).length)
      return 'interior'
    // Floor-level edges facing into the building are interior thresholds.
    const inward = (c[0] - l[0]) * ln[0] + (c[1] - l[1]) * ln[1]
    if (ly < 1 && inward > 1) return 'interior-threshold'
  }
  return null
}

function ownersOf(sc: ArchitectureScene, c: MossCandidate, near: ArchInstance[]): Array<{ i: ArchInstance; dot: number }> {
  const r = c.yaw * Math.PI / 180, nx = Math.sin(r), nz = Math.cos(r)
  const out: Array<{ i: ArchInstance; dot: number }> = []
  for (const i of near) {
    if (c.x < i.lo[0] - .3 || c.x > i.hi[0] + .3 || c.z < i.lo[2] - .3 || c.z > i.hi[2] + .3) continue
    const l = local(i, c.x, c.z), ly = (c.y - i.y) / i.s
    const ln = quarterRotate(nx, nz, -i.r)
    let best = -2
    for (const e of archEdges(i.src)) {
      if (Math.abs(e[4] - ly) > .04) continue
      const dx = e[2] - e[0], dz = e[3] - e[1], ll = dx * dx + dz * dz
      if (ll < 1e-8) continue
      const t = Math.max(0, Math.min(1, ((l[0] - e[0]) * dx + (l[1] - e[1]) * dz) / ll))
      if (Math.hypot(l[0] - e[0] - dx * t, l[1] - e[1] - dz * t) > .08) continue
      best = Math.max(best, e[5] * ln[0] + e[6] * ln[1])
    }
    if (best > -2) out.push({ i, dot: best })
  }
  void sc
  return out
}

export function checkMoss(sc: ArchitectureScene, c: MossCandidate): MossCheck {
  const yaw = c.yaw * Math.PI / 180
  const n: [number, number] = [Math.sin(yaw), Math.cos(yaw)]
  const t: [number, number] = [n[1], -n[0]]
  const hang = (HANG[c.model] ?? 3) * (c.sy ?? 1)
  const half = (HALF[c.model] ?? 1) * (c.sx ?? 1) * .8
  const radius = half + 2
  const near = sc.near([c.x - radius, c.y - Math.max(hang, 2) - 1, c.z - radius], [c.x + radius, c.y + 250, c.z + radius])
  const owners = ownersOf(sc, c, near)
  if (!owners.length) return { reason: 'unsupported', oculus: false, owner: '' }
  const aligned = owners.filter(o => o.dot > .7)
  if (!aligned.length) return { reason: 'inward-facing', oculus: false, owner: owners[0].i.src }

  let oculus = false
  const reasons: string[] = []
  let owner: ArchInstance | null = null
  for (const o of aligned) {
    const l = local(o.i, c.x, c.z), ln = quarterRotate(n[0], n[1], -o.i.r)
    if (isOculusEdge(o.i.src, l[0], (c.y - o.i.y) / o.i.s, l[1], ln[0], ln[1])) {
      oculus = true; owner = o.i; break
    }
    const issue = o.i.src.includes('/archinfill/') ? 'wall' : singleIssue(o.i, c.x, c.y, c.z, n)
    if (!issue) { owner = o.i; break }
    reasons.push(issue)
  }
  if (!owner) return { reason: reasons[0] ?? 'unsupported', oculus: false, owner: aligned[0].i.src }

  const result = (reason: string | null): MossCheck => ({ reason, oculus, owner: owner!.src })
  const samples = c.model === 'corner' ? [0] : [-half, 0, half]
  for (const a of samples) {
    const bx = c.x + t[0] * a, bz = c.z + t[1] * a
    const at = (out: number, dy: number): V3 => [bx + n[0] * out, c.y + dy, bz + n[1] * out]
    for (const i of near) {
      if (i === owner) continue
      // Neighbouring tiles or walls covering the lip, or rising just behind it.
      for (const p of [at(.15, -.18), at(.45, -.18), at(.15, .2), at(-.15, .25)]) {
        if (archInside(i, p)) return result('covered-edge')
      }
      // A neighbouring surface directly in front indicates a seam between tiles.
      if (archRay(i, at(.02, -.2), [n[0], 0, n[1]], .65, true).length) return result('seam')
      // Other buildings and roofs overhead enclose the edge.
      if (!oculus && (i.src.includes('/orb-hut-') || i.src.includes('/tower05-'))) {
        if (archRay(i, at(.5, .3), [0, 1, 0], 200, true).length &&
            archRay(i, at(-.5, .3), [0, 1, 0], 200, true).length) return result('interior')
      }
    }
    // Open air must continue below the drape itself.
    const down = at(.3, -.12)
    for (const i of near) {
      const depth = Math.max(.8, Math.min(hang, 2.5))
      if (archRay(i, down, [0, -1, 0], depth, true).length) return result('no-air-below')
    }
  }
  return result(null)
}

export function mossCandidate(day: PrebuiltDay, strings: readonly string[], i: number): MossCandidate {
  const m = day.ms
  return { model: strings[m[i]] ?? '', x: m[i + 1], y: m[i + 2], z: m[i + 3], yaw: m[i + 4], sx: m[i + 5], sy: m[i + 6] }
}

export function auditMoss(day: PrebuiltDay, strings: readonly string[]): Array<MossCheck & { index: number; x: number; y: number; z: number }> {
  if (!day.ms.length) return []
  const sc = new ArchitectureScene(day, strings)
  const out: Array<MossCheck & { index: number; x: number; y: number; z: number }> = []
  for (let i = 0; i < day.ms.length; i += 9) {
    const c = mossCandidate(day, strings, i)
    out.push({ ...checkMoss(sc, c), index: i, x: c.x, y: c.y, z: c.z })
  }
  return out
}

export function filterMoss(day: PrebuiltDay, strings: readonly string[]): PrebuiltDay {
  const checks = auditMoss(day, strings)
  if (checks.every(c => !c.reason)) return day
  const ms: number[] = []
  for (const c of checks) if (!c.reason) ms.push(...day.ms.slice(c.index, c.index + 9))
  return { ...day, ms }
}
