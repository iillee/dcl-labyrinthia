/** Keep deck paths, ramps and bridges from running into closed arch-infill walls. */
import { PrebuiltDay } from './prebuiltTypes'
import { DeckNetwork, DeckNode } from './deckEnds'
import { CELL } from './generator'

const DX = [0, 1, 0, -1]
const DZ = [1, 0, -1, 0]
export const OPEN_DOOR = 'assets/models/archinfill/arch-infill-door.glb'
const mod = (n: number) => ((n % 4) + 4) % 4
export const pathRotate = (x: number, z: number, r: number): [number, number] => {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}
const rot = pathRotate

export interface PathWall {
  kind: 'cb' | 'cw'
  index: number
  src: string
  x: number; y: number; z: number
  r: number
  s: number
  cx: number; cz: number
}

export interface PathWallContact {
  wall: PathWall
  node: DeckNode
  d: number
  center: boolean
  height: number
  heights: number[]
  perpendicular: boolean
  lateral: number
  status: 'open' | 'closed'
}

export function pathWalls(day: PrebuiltDay, strings: readonly string[]): PathWall[] {
  const out: PathWall[] = []
  for (const kind of ['cb', 'cw'] as const) {
    const arr = day[kind] || []
    const stride = kind === 'cb' ? 10 : 7
    const o = kind === 'cb' ? 1 : 0
    for (let i = 0; i < arr.length; i += stride) {
      if (kind === 'cb' && arr[i] !== 0) continue
      const src = strings[arr[i + o]] ?? ''
      if (!src.includes('/archinfill/')) continue
      const x = arr[i + o + 1], y = arr[i + o + 2], z = arr[i + o + 3]
      const r = mod(Math.round(arr[i + o + 4] / 90)), s = arr[i + o + 5]
      const c = rot(-5 * s, 0, r)
      out.push({ kind, index: i, src, x, y, z, r, s, cx: x + c[0], cz: z + c[1] })
    }
  }
  return out
}

/** Highest native Y open across at least 2 m in both the visible body and collider.
 * The diamond engravings higher up on s-series panels are decorative and closed. */
export function doorClearTop(src: string): number | null {
  if (src === OPEN_DOOR) return -10.45
  const m = /arch-infill-door-s(\d+)\.glb$/.exec(src)
  if (!m) return null
  const k = Number(m[1])
  if (k < 3 || k > 14) return null
  return -19.25 - (k - 3) * 10.767
}

export function wallBottom(src: string): number {
  const m = /arch-infill-b(\d+)\.glb$/.exec(src)
  return m ? -Number(m[1]) : -160.25
}

export function doorwayClears(w: PathWall, src: string, perpendicular: boolean, lateral: number, heights: number[]): boolean {
  const top = doorClearTop(src)
  if (top === null || !perpendicular) return false
  const corridor = Math.max(-4 * w.s, Math.min(4 * w.s, lateral))
  if (Math.abs(corridor - lateral) > 3 * w.s) return false
  const heightLimit = Math.abs(corridor) < 0.1 ? top : Math.min(top, top - 1.0 - Math.abs(corridor / w.s) * 0.8)
  return heights.every(h => h + 3 <= w.y + heightLimit * w.s + 0.001 && h >= w.y + wallBottom(src) * w.s - 0.5)
}

export function nodeHeight(n: DeckNode, x: number, z: number): number {
  if (n.kind !== 'ramp') return n.y + 0.5
  const o = n.city ? 1 : 0
  const r = mod(Math.round(n.row[o + 4] / 90))
  const hs = [...n.ports.values()]
  const lo = hs.length ? Math.min(...hs) : n.y + 0.5
  const hi = hs.length ? Math.max(...hs) : lo
  const t = (x - n.cx) * DX[r] + (z - n.cz) * DZ[r]
  const f = 2 * n.row[o + 5]
  const u = Math.max(0, Math.min(1, (t + CELL / 2 - f) / (CELL - 2 * f)))
  return lo + (hi - lo) * u
}

export function auditPathWalls(day: PrebuiltDay, strings: string[], boxes: number[][] = [], existing?: DeckNetwork): PathWallContact[] {
  const net = existing ?? new DeckNetwork(day, strings, boxes)
  const walls = pathWalls(day, strings)
  const hash = new Map<string, PathWall[]>()
  for (const w of walls) {
    const k = Math.floor(w.cx / 128) + ',' + Math.floor(w.cz / 128)
    if (!hash.has(k)) hash.set(k, [])
    hash.get(k)!.push(w)
  }
  const out: PathWallContact[] = []
  for (const n of net.nodes) {
    if (n.removed) continue
    const near: PathWall[] = []
    const gx = Math.floor(n.cx / 128), gz = Math.floor(n.cz / 128)
    for (let a = gx - 1; a <= gx + 1; a++) for (let b = gz - 1; b <= gz + 1; b++) {
      const l = hash.get(a + ',' + b)
      if (l) near.push(...l)
    }
    if (!near.length) continue
    const s = n.row[(n.city ? 1 : 0) + 5] / 2
    for (const w of near) {
      if (Math.abs(w.cx - n.cx) > 90 || Math.abs(w.cz - n.cz) > 90) continue
      const bottom = w.y + wallBottom(w.src) * w.s
      const top = w.y - 4.25 * w.s
      type Part = { cx: number; cz: number; d: number; t0: number; t1: number; center: boolean }
      const parts: Part[] = []
      if (n.kind === 'hut' || n.kind === 'tower') {
        for (let axis = 0; axis < 2; axis++) {
          let hx: number, hz: number, d: number
          if (axis === 0) {
            hx = n.hutX; hz = n.hutZ + (n.cz < n.hutZ ? -32 * s : 32 * s)
            d = n.cx < n.hutX ? 3 : 1
          } else {
            hx = n.hutX + (n.cx < n.hutX ? -32 * s : 32 * s); hz = n.hutZ
            d = n.cz < n.hutZ ? 2 : 0
          }
          parts.push({ cx: hx, cz: hz, d, t0: 0, t1: n.ports.has(d) ? 64 * s : 42 * s, center: false })
        }
      } else if (n.src.includes('tile32-transition-b')) {
        const back = [...n.ports.keys()][0] ?? 0
        parts.push({ cx: n.cx, cz: n.cz, d: back, t0: -22 * s, t1: 32, center: false })
      } else {
        const dirs = [...n.ports.keys()]
        const across = dirs.find(d => mod(d - w.r) % 2 === 1)
        parts.push({ cx: n.cx, cz: n.cz, d: across ?? dirs[0] ?? 0, t0: -10 * s, t1: 10 * s, center: true })
        for (const d of dirs) parts.push({ cx: n.cx, cz: n.cz, d, t0: 10 * s, t1: CELL / 2, center: false })
      }
      for (const part of parts) {
        const p = rot(part.cx - w.cx, part.cz - w.cz, -w.r)
        const v = rot(DX[part.d], DZ[part.d], -w.r)
        const perpendicular = Math.abs(v[0]) > 0.5
        let a = part.t0, z = part.t1
        const hw = 10 * s
        if (part.center) {
          const dn = Math.max(0, Math.abs(p[0]) - hw - 5 * w.s)
          const dt = Math.max(0, Math.abs(p[1]) - hw - 11 * w.s)
          if (Math.hypot(dn, dt) > 0.5) continue
        } else {
          const clip = (origin: number, dir: number, half: number): boolean => {
            if (Math.abs(dir) < 0.5) return Math.abs(origin) <= half + 1e-6
            let lo = (-half - origin) / dir, hi = (half - origin) / dir
            if (lo > hi) [lo, hi] = [hi, lo]
            a = Math.max(a, lo); z = Math.min(z, hi)
            return a <= z + 1e-6
          }
          if (!clip(p[0], v[0], 5 * w.s + (perpendicular ? 0.5 : hw + 0.5))) continue
          if (!clip(p[1], v[1], 11 * w.s + (perpendicular ? hw + 0.5 : 0.5))) continue
        }
        const heights: number[] = []
        const count = n.kind === 'ramp' ? Math.max(1, Math.ceil((z - a) / 1)) : 1
        for (let j = 0; j <= count; j++) {
          const t = a + (z - a) * j / count
          const h = n.kind === 'ramp' ? nodeHeight(n, part.cx + DX[part.d] * t, part.cz + DZ[part.d] * t) : n.y + 0.5
          if (h + 3 > bottom + 0.05 && h < top) heights.push(h)
        }
        if (!heights.length) continue
        const lateral = p[1]
        const open = doorwayClears(w, w.src, perpendicular || (part.center && Math.abs(lateral) < 0.1), lateral, heights)
        out.push({
          wall: w, node: n, d: part.d, center: part.center,
          height: heights[Math.floor(heights.length / 2)], heights,
          perpendicular: perpendicular || (part.center && Math.abs(lateral) < 0.1),
          lateral, status: open ? 'open' : 'closed',
        })
      }
    }
  }
  return out
}

export interface PathDoorStats {
  doors: number
  rerouted: number
  pruned: number
  removedTiles: number
  shortenedWalls?: number
  removedWalls: number
  details: string[]
}

export function pathComponents(net: DeckNetwork): number {
  const seen = new Set<DeckNode>()
  let count = 0
  const nodes = net.nodes.filter(n => !n.removed)
  // Build connectivity through the public port links.
  const adjacent = new Map<DeckNode, DeckNode[]>()
  const join = (a: DeckNode, b: DeckNode) => {
    if (!adjacent.has(a)) adjacent.set(a, [])
    if (!adjacent.has(b)) adjacent.set(b, [])
    adjacent.get(a)!.push(b)
    adjacent.get(b)!.push(a)
  }
  for (const n of nodes) {
    for (const d of n.ports.keys()) for (const m of net.links(n, d)) join(n, m)
    if (n.kind === 'hut' || n.kind === 'tower') {
      for (const m of nodes) {
        if (m !== n && m.kind === n.kind && m.group === n.group && Math.abs(m.hutX - n.hutX) < .1 &&
            Math.abs(m.hutZ - n.hutZ) < .1 && Math.abs(m.y - n.y) < .1) join(n, m)
      }
    }
  }
  for (const n of nodes) {
    if (seen.has(n)) continue
    count++
    seen.add(n)
    const q = [n]
    for (let i = 0; i < q.length; i++) for (const m of adjacent.get(q[i]) ?? []) {
      if (!seen.has(m)) { seen.add(m); q.push(m) }
    }
  }
  return count
}

function closed(day: PrebuiltDay, strings: string[], boxes: number[][], net?: DeckNetwork): PathWallContact[] {
  return auditPathWalls(day, strings, boxes, net).filter(c => c.status === 'closed')
}

export interface PathDoorOptions {
  protectedWalls?: (day: PrebuiltDay) => Set<string>
  canPlace?: (day: PrebuiltDay, wall: PathWall, src: string) => boolean
  interner?: DeckNetwork['interner']
}

function convertWalls(day: PrebuiltDay, strings: string[], boxes: number[][], stats: PathDoorStats, intern: (s: string) => number,
  protect: (day: PrebuiltDay, wall: PathWall) => boolean = (_d, w) => w.kind === 'cw'): PrebuiltDay {
  const contacts = auditPathWalls(day, strings, boxes)
  let result = day
  const byWall = new Map<string, PathWallContact[]>()
  for (const c of contacts) {
    const k = c.wall.kind + ':' + c.wall.index
    if (!byWall.has(k)) byWall.set(k, [])
    byWall.get(k)!.push(c)
  }
  for (const cs of byWall.values()) {
    if (!cs.some(c => c.status === 'closed')) continue
    const w = cs[0].wall
    if (protect(day, w)) continue
    const fits = cs.filter(c => doorwayClears(w, OPEN_DOOR, c.perpendicular, c.lateral, c.heights))
    if (!fits.some(c => c.status === 'closed')) continue
    // Replacing a lower decorative-panel variant must not close any existing passage.
    if (result === day) result = { ...day, cb: day.cb.slice(), cw: day.cw.slice() }
    const arr = w.kind === 'cb' ? result.cb : result.cw
    arr[w.index + (w.kind === 'cb' ? 1 : 0)] = intern(OPEN_DOOR)
    stats.doors++
  }
  return result
}

/** Final pass shared by stored levels, live generation and matched sessions. */
export function fixPathDoors(
  day: PrebuiltDay,
  strings: string[],
  boxes: number[][] = [],
  intern: (s: string) => number = s => {
    let i = strings.indexOf(s)
    if (i < 0) { i = strings.length; strings.push(s) }
    return i
  },
  stats: PathDoorStats = { doors: 0, rerouted: 0, pruned: 0, removedTiles: 0, removedWalls: 0, details: [] },
  options: PathDoorOptions = {},
): PrebuiltDay {
  const isProtected = (d: PrebuiltDay, w: PathWall): boolean =>
    w.kind === 'cw' || !!options.protectedWalls?.(d).has(w.kind + ':' + w.index)
  const skippedProtected = new Set<string>()
  let current = convertWalls(day, strings, boxes, stats, intern, isProtected)
  for (let iteration = 0; iteration < 100; iteration++) {
    const makeNet = (d: PrebuiltDay): DeckNetwork => {
      const result = new DeckNetwork(d, strings, boxes)
      result.interner = options.interner ?? null
      return result
    }
    const net = makeNet(current)
    const bad = closed(current, strings, boxes, net)
    if (!bad.length) break
    const c = bad.find(q => !skippedProtected.has([q.wall.kind, q.wall.x, q.wall.y, q.wall.z, q.wall.r].join(',')))
    if (!c) break
    const n = c.node
    const initialOpen = net.openEnds().length
    const initialComponents = pathComponents(net)
    let success = false

    type Attempt = { city: boolean; cx: number; cz: number; y: number; d: number; mode: 'reroute' | 'prune' | 'remove' }
    const attempts: Attempt[] = []
    const dirs = c.center ? [...n.ports.keys()] : [c.d]
    for (const mode of ['reroute', 'prune'] as const) {
      for (const d of dirs) {
        attempts.push({ city: n.city, cx: n.cx, cz: n.cz, y: n.y, d, mode })
        if (n.ports.has(d)) {
          for (const m of net.links(n, d)) {
            const back = mod(d + 2)
            if (m.ports.has(back)) attempts.push({ city: m.city, cx: m.cx, cz: m.cz, y: m.y, d: back, mode })
          }
        }
      }
    }
    attempts.push({ city: n.city, cx: n.cx, cz: n.cz, y: n.y, d: c.d, mode: 'remove' })

    for (const a of attempts) {
      const trial = makeNet(current)
      const target = trial.at(a.cx, a.cz).find(m => m.city === a.city && Math.abs(m.y - a.y) < .01)
      if (!target) continue
      if (!trial.changeWallPath(target, a.d, a.mode)) continue
      let written: PrebuiltDay
      try { written = trial.write() } catch { continue }
      const trialStats: PathDoorStats = { doors: 0, rerouted: 0, pruned: 0, removedTiles: 0, removedWalls: 0, details: [] }
      written = convertWalls(written, strings, boxes, trialStats, intern, isProtected)
      const check = makeNet(written)
      if (check.openEnds().length > initialOpen) continue
      // A door created for this reroute must still clear every building.
      if (options.canPlace && trialStats.doors) {
        const beforeWalls = new Set(pathWalls(current, strings).map(w => [w.kind, w.x, w.y, w.z, w.src].join(',')))
        if (pathWalls(written, strings).some(w => !beforeWalls.has([w.kind, w.x, w.y, w.z, w.src].join(',')) &&
            !options.canPlace!(written, w, w.src))) continue
      }
      if (pathComponents(check) > initialComponents) continue
      if (closed(written, strings, boxes, check).length >= bad.length) continue
      if (a.mode === 'reroute') stats.rerouted++
      else if (a.mode === 'prune') stats.pruned++
      else stats.removedTiles++
      stats.doors += trialStats.doors
      stats.details.push(a.mode + ' path at ' + [a.cx, a.y, a.cz].join(',') + ' near wall ' + [c.wall.cx, c.wall.y, c.wall.cz].join(','))
      current = written
      success = true
      break
    }
    if (success) continue

    // No safe path edit remains. Preserve as much of the upper wall as possible by
    // ending it above the conflicting paths, provided no existing passage is closed.
    const w = c.wall
    if (w.kind !== 'cw') {
      const all = auditPathWalls(current, strings, boxes, net).filter(q => q.wall.kind === w.kind && q.wall.index === w.index)
      const blocked = all.filter(q => q.status === 'closed')
      const highest = Math.max(...blocked.map(q => Math.max(...q.heights)))
      const native = Math.floor((w.y - highest - 3.5) / w.s / 4) * 4
      if (native >= 20 && native <= 156) {
        const short = 'assets/models/archinfill/arch-infill-b' + native + '.glb'
        if (!isProtected(current, w) && (!options.canPlace || options.canPlace(current, w, short))) {
          const arr = current[w.kind].slice()
          arr[w.index + 1] = intern(short)
          arr[w.index + 9] = Math.round((w.y + wallBottom(short) * w.s) * 1000) / 1000
          const trial = { ...current, [w.kind]: arr } as PrebuiltDay
          const remaining = auditPathWalls(trial, strings, boxes).filter(q => q.wall.kind === w.kind && q.wall.index === w.index && q.status === 'closed')
          if (!remaining.length && closed(trial, strings, boxes).length < bad.length) {
            current = trial
            stats.shortenedWalls = (stats.shortenedWalls ?? 0) + 1
            stats.details.push('shortened misaligned wall at ' + [w.cx, w.y, w.cz].join(',') + ' above the path')
            continue
          }
        }
      }
    }

    // Preserve containing walls. The caller must reroute the path or shrink the cistern.
    if (isProtected(current, w)) {
      stats.details.push('protected cistern wall at ' + [w.cx, w.y, w.cz].join(','))
      skippedProtected.add([w.kind, w.x, w.y, w.z, w.r].join(','))
      continue
    }

    // Final fallback: open the facade by removing only the conflicting wall panel.
    const stride = w.kind === 'cb' ? 10 : 7
    const arr = current[w.kind]
    current = { ...current, [w.kind]: [...arr.slice(0, w.index), ...arr.slice(w.index + stride)] }
    stats.removedWalls++
    stats.details.push('removed misaligned wall at ' + [w.cx, w.y, w.cz].join(',') + ' (' + w.kind + ')')
  }
  return current
}
