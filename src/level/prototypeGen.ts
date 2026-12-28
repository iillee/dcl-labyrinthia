/**
 * prototypeGen.ts — seed-driven vertical 3-orb + White Finish procedural maze generator (real tiles32 GLBs).
 *
 * Pure TypeScript (no @dcl/sdk/ecs imports) so both the scene (prototypeLayout.ts) and headless
 * verification scripts can import and validate it deterministically across seeds.
 *
 * Magenta tutorial on Level 1. Yellow and the Green destination share
 * Level 2. Bring Green up from Level 3 and lift Yellow to refloat the crossing.
 */
import { cellCenter, tileWalkBoxes, cisternIsClear, WalkBox } from './walkBoxes'
export { tileWalkBoxes, cisternIsClear, WalkBox } from './walkBoxes'
import { CisternPick, carveContinuousCisterns, carvedPool, pickCisterns } from './cisternPick'
import { expedition, Court, Cistern, CisternShape, cisternTemplates } from './expedition'
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, MIN_Y, Placed, STEP, TILE_SCALE } from './generator'
import { ALL_DIRS, DX, DZ, Dir, E, N, OPP, S, W, rotDir } from './tiles'
import { SHIFT_MODELS, tileFor } from './shift'
import { BOWL_DRY_CLEARANCE, WAVE_CREST } from './waterLevel'

const DECK_TOP = 0.25 * TILE_SCALE
const PIER_HALF = 5 * TILE_SCALE // 10 m
const HALF_CELL = CELL / 2       // 32 m
const r3 = (v: number) => Math.round(v * 1000) / 1000

export const protoDeckTopY = (level: number): number => r3(MIN_Y + level * STEP + DECK_TOP)
export const protoTileY = (level: number): number => r3(MIN_Y + level * STEP)

/** Worst-case empty-handed drop + double-jump (3.5 m) + dash (25 m) + glide (5.5:1 ratio) horizontal reach. */
export function maxDropDashGlideReachM(dropM: number): number {
  return r3((Math.max(0, dropM) + 3.5) * 5.5 + 25.0)
}

export interface BowlSpot { x: number; z: number; top: number; deckLevel: number }
export interface OrbSpot { x: number; z: number; deck: number; deckLevel: number }
export interface BridgeLilyPad { x: number; z: number; diameter: number; yaw: number; yOffset: number }

export interface VerticalPrototypePlan {
  seed: number
  recipe?: ReturnType<typeof expedition>
  courts?: Court[]
  cistern?: Cistern
  pools?: CisternPick[]
  fallbackSeed?: number
  attempt: number
  tiles: Placed[]
  ramps: number
  spawn: { x: number; y: number; z: number }
  bowls: {
    magenta: BowlSpot
    blue: BowlSpot
    green: BowlSpot
    white: BowlSpot
  }
  orbs: {
    magenta: OrbSpot
    blue: OrbSpot
    green: OrbSpot
  }
  lilypads: BridgeLilyPad[]
  /** Level 2 shore edge centre facing the Green channel, with channel axis (a) and lateral axis (u). */
  lilyShore: { x: number; z: number; ux: number; uz: number; ax: number; az: number }
  /** Water heights for 0, 1, 2, 3 occupied bowls. */
  stageWaters: [number, number, number, number]
  metrics: {
    /** Level numbers with a second descent to the following level. */
    alternateDescents?: number[]
    layerCounts: {
      layer1: number
      layer2Blue: number
      layer2Throw: number
      layer2Green: number
      layer3: number
      finish: number
    }
    greenMinClearanceFromUpperM: number
    greenMinGlideMarginM: number
    greenMinClearanceFromL8M: number
    greenMinClearanceFromL9M: number
    blueThrowGapM: number
    blueThrowStepUpM: number
    verticalOverlayPairs: number
    lilypadChannelM: number
    lilypadMaxHopM: number
    lilypadMinDiaM: number
    lilypadMaxDiaM: number
    ambientLilypadField: boolean
    unmatchedOpenArms: number
  }
}

type Lat = 0 | 1

interface CellNode {
  lat: Lat
  gx: number
  gz: number
  level: number
  kind: 'flat' | 'ramp' | 'transition-b'
  open: Set<Dir>
  highDir?: Dir
  transR?: Dir
  tier: number
  tag: 'layer1' | 'desc12' | 'layer2Blue' | 'blueThrow' | 'layer2Green' | 'desc23' | 'layer3' | 'desc30' | 'finish'
}

function makeRng(seed: number): () => number {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(arr: readonly T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp
  }
  return a
}

function cornerWorld(lat: Lat, vx: number, vz: number): { x: number; z: number } {
  const off = lat === 1 ? HALF_CELL : 0
  return { x: MAZE_ORIGIN + vx * CELL + off, z: MAZE_ORIGIN + vz * CELL + off }
}

export function boxDistXZ(a: WalkBox, b: WalkBox): number {
  const dx = Math.max(0, Math.max(a.x0 - b.x1, b.x0 - a.x1))
  const dz = Math.max(0, Math.max(a.z0 - b.z1, b.z0 - a.z1))
  return Math.hypot(dx, dz)
}

export function minTileDistXZ(a: Placed, b: Placed): number {
  let best = Infinity
  for (const ba of tileWalkBoxes(a)) {
    for (const bb of tileWalkBoxes(b)) {
      const d = boxDistXZ(ba, bb)
      if (d < best) best = d
    }
  }
  return best
}

// ─── Cross-lattice overlap guard ─────────────────────────────────────────────
// Main lat=0 cell (x, z) and shifted lat=1 cells (x-1, z-1), (x, z-1), (x-1, z), (x, z) overlap in plan (half-cell offset).
// At the SAME height their walkways intersect (offset-lattice arm cutting through a same-level deck).
// Only transition-b tiles and the shifted tiles they are designed to T-join may touch at the same height.
function heightSpan(p: Placed): [number, number] {
  return p.type === 'ramp' && !p.kind ? [p.y, p.y + STEP] : [p.y, p.y]
}
function spansOverlap(a: Placed, b: Placed): boolean {
  const [a0, a1] = heightSpan(a), [b0, b1] = heightSpan(b)
  return a0 <= b1 + 0.05 && b0 <= a1 + 0.05
}
export function transitionPartner(tb: Placed, sh: Placed): boolean {
  if (tb.kind !== 'transition-b' || sh.lat !== 1) return false
  const r = tb.r as Dir
  let pair: Array<[number, number]>
  if (r === N) pair = [[tb.x - 1, tb.z], [tb.x, tb.z]]
  else if (r === E) pair = [[tb.x, tb.z - 1], [tb.x, tb.z]]
  else if (r === S) pair = [[tb.x - 1, tb.z - 1], [tb.x, tb.z - 1]]
  else pair = [[tb.x - 1, tb.z - 1], [tb.x - 1, tb.z]]
  return pair.some(([x, z]) => sh.x === x && sh.z === z)
}
export function crossLatticeConflicts(tiles: Placed[]): Array<{ a: Placed; b: Placed }> {
  const out: Array<{ a: Placed; b: Placed }> = []
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
    const a = tiles[i], b = tiles[j]
    if ((a.lat ? 1 : 0) === (b.lat ? 1 : 0)) continue
    if (!spansOverlap(a, b)) continue
    const m = a.lat ? b : a, sh = a.lat ? a : b
    if (transitionPartner(m, sh)) continue
    let hit = false
    for (const x of tileWalkBoxes(a)) {
      for (const y of tileWalkBoxes(b)) {
        const w = Math.min(x.x1, y.x1) - Math.max(x.x0, y.x0)
        const h = Math.min(x.z1, y.z1) - Math.max(x.z0, y.z0)
        if (w > 0.01 && h > 0.01) { hit = true; break }
      }
      if (hit) break
    }
    if (hit) out.push({ a, b })
  }
  return out
}

function transBShiftedPair(mx: number, mz: number, r: Dir): {
  s1: [number, number]; d1: Dir
  s2: [number, number]; d2: Dir
} {
  if (r === N) return { s1: [mx - 1, mz], d1: E, s2: [mx, mz], d2: W }
  if (r === E) return { s1: [mx, mz - 1], d1: N, s2: [mx, mz], d2: S }
  if (r === S) return { s1: [mx - 1, mz - 1], d1: E, s2: [mx, mz - 1], d2: W }
  return { s1: [mx - 1, mz - 1], d1: N, s2: [mx - 1, mz], d2: S }
}

function mainTransBCandidatesForShiftedEdge(
  s1x: number, s1z: number, d1: Dir,
): Array<{ mx: number; mz: number; r: Dir }> {
  if (d1 === E) return [{ mx: s1x + 1, mz: s1z, r: N }, { mx: s1x + 1, mz: s1z + 1, r: S }]
  if (d1 === W) return mainTransBCandidatesForShiftedEdge(s1x - 1, s1z, E)
  if (d1 === N) return [{ mx: s1x, mz: s1z + 1, r: E }, { mx: s1x + 1, mz: s1z + 1, r: W }]
  return mainTransBCandidatesForShiftedEdge(s1x, s1z - 1, N)
}

class Builder {
  weave = false

  // Each closed ring has four edges. A perpendicular upper walkway
  // crosses an edge at its midpoint, 32m clear of the lower pier axis.
  crossings(lat: Lat, vx: number, vz: number, level: number): number {
    const upper = this.get(lat ? 0 : 1, lat ? vx : vx-1, lat ? vz : vz-1)
    if (!upper || upper.level <= level) return 0
    let count = 0
    for (const d of upper.open) {
      const other = this.get(upper.lat, upper.gx + DX[d], upper.gz + DZ[d])
      if (other && other.level > level && other.open.has(OPP[d])) count++
    }
    return count
  }

  nodes = new Map<string, CellNode>()
  forbid = new Set<string>()
  /** Grid bounds: -7..11 covers world 192..1344 m inside the 1600 m scene (plenty of water margin). */
  minCoord = -8
  maxCoord = 12

  k(lat: Lat, gx: number, gz: number): string { return `${lat},${gx},${gz}` }
  inBounds(gx: number, gz: number): boolean {
    return gx >= this.minCoord && gx <= this.maxCoord && gz >= this.minCoord && gz <= this.maxCoord
  }
  isFree(lat: Lat, gx: number, gz: number): boolean {
    return this.inBounds(gx, gz) && !this.nodes.has(this.k(lat, gx, gz)) && !this.forbid.has(this.k(lat, gx, gz))
  }
  get(lat: Lat, gx: number, gz: number): CellNode | undefined { return this.nodes.get(this.k(lat, gx, gz)) }

  addFlat(lat: Lat, gx: number, gz: number, level: number, tier: number, tag: CellNode['tag']): CellNode {
    const n: CellNode = { lat, gx, gz, level, kind: 'flat', open: new Set<Dir>(), tier, tag }
    this.nodes.set(this.k(lat, gx, gz), n)
    return n
  }
  addRamp(lat: Lat, gx: number, gz: number, lowLevel: number, highDir: Dir, tier: number, tag: CellNode['tag']): CellNode {
    const n: CellNode = { lat, gx, gz, level: lowLevel, kind: 'ramp', open: new Set<Dir>([highDir, OPP[highDir]]), highDir, tier, tag }
    this.nodes.set(this.k(lat, gx, gz), n)
    return n
  }
  addTransB(mx: number, mz: number, level: number, r: Dir, tier: number, tag: CellNode['tag']): CellNode {
    const n: CellNode = { lat: 0, gx: mx, gz: mz, level, kind: 'transition-b', open: new Set<Dir>([OPP[r]]), transR: r, tier, tag }
    this.nodes.set(this.k(0, mx, mz), n)
    return n
  }
  linkFlat(a: CellNode, b: CellNode, d: Dir): void {
    a.open.add(d)
    b.open.add(OPP[d])
  }
  reserveBowlCorner(lat: Lat, vx: number, vz: number): void {
    if (lat === 0) this.forbid.add(this.k(1, vx - 1, vz - 1))
    else this.forbid.add(this.k(0, vx, vz))
  }
  isBowlCornerClear(lat: Lat, vx: number, vz: number): boolean {
    if (lat === 0) return !this.nodes.has(this.k(1, vx - 1, vz - 1))
    return !this.nodes.has(this.k(0, vx, vz))
  }
  overlayScore(lat: Lat, gx: number, gz: number, level?: number): number {
    const opp: Lat = lat === 0 ? 1 : 0
    let score = 0
    // the 4 opposite-lattice cells whose footprints share plan area with (lat, gx, gz)
    const shared: Array<[number, number]> = lat === 1 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [-1, 0], [0, -1], [-1, -1]]
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const o = this.nodes.get(this.k(opp, gx + dx, gz + dz))
        if (!o) continue
        if (level !== undefined && o.level <= level) continue
        const isShared = shared.some(([sx, sz]) => sx === dx && sz === dz)
        score += isShared ? 2 : 0.5
      }
    }
    return score
  }

    growRings(
    lat: Lat,
    level: number,
    tier: number,
    tag: CellNode['tag'],
    targetCount: number,
    rand: () => number,
    preferOverlay: boolean,
    biasDir?: Dir,
    extraFilter?: (gx: number, gz: number) => boolean,
    opts?: { attract?: { x: number; z: number }; attractW?: number; overlayW?: number; jitter?: number },
  ): CellNode[] {
    const mine = () => [...this.nodes.values()].filter(n => n.lat === lat && n.tag === tag && n.kind === 'flat')
    for (let iter = 0; iter < 160; iter++) {
      const cur = mine()
      if (cur.length >= targetCount) break
      type Cand = { vx: number; vz: number; add: Array<[number, number]>; score: number }
      const cands: Cand[] = []
      const seen = new Set<string>()
      for (const n of cur) {
        for (const [vx, vz] of [[n.gx, n.gz], [n.gx + 1, n.gz], [n.gx, n.gz + 1], [n.gx + 1, n.gz + 1]] as Array<[number, number]>) {
          const ck = `${vx},${vz}`
          if (seen.has(ck)) continue
          seen.add(ck)
          const ring: Array<[number, number]> = [[vx - 1, vz - 1], [vx, vz - 1], [vx - 1, vz], [vx, vz]]
          let ok = true
          const add: Array<[number, number]> = []
          let existingMine = 0
          for (const [rx, rz] of ring) {
            const ex = this.get(lat, rx, rz)
            if (ex) {
              if (ex.tag === tag && ex.kind === 'flat' && ex.level === level) existingMine++
              else { ok = false; break }
            } else {
              if (!this.isFree(lat, rx, rz) || (extraFilter && !extraFilter(rx, rz)) || !this.cellCrossOk(lat, rx, rz, level)) { ok = false; break }
              add.push([rx, rz])
            }
          }
          if (!ok || add.length === 0 || existingMine === 0) continue
          if (cur.length + add.length > targetCount + 2) continue
          let ov = 0
          let bias = 0
          for (const [rx, rz] of add) {
            ov += this.overlayScore(lat, rx, rz, level)
            if (biasDir !== undefined) bias += rx * DX[biasDir] + rz * DZ[biasDir]
          }
          let pull = 0
          if (opts?.attract) {
            for (const [rx, rz] of add) {
              const cc = cellCenter(lat, rx, rz)
              pull -= Math.hypot(cc.x - opts.attract.x, cc.z - opts.attract.z) / CELL
            }
            pull /= add.length
          }
          const score = (preferOverlay ? ov * (opts?.overlayW ?? 1.8) : 0) + (biasDir !== undefined ? bias * 1.4 : 0)
            + pull * (opts?.attractW ?? 0) + rand() * (opts?.jitter ?? 3.0) + (add.length === 1 ? 10.0 : -Math.abs(add.length - 2) * 0.4)
          const cover = this.weave ? this.crossings(lat, vx, vz, level) * (lat ? 6 : 25) : 0
          cands.push({ vx, vz, add, score: score + cover })
        }
      }
      if (!cands.length) break
      cands.sort((a, b) => b.score - a.score)
      const pick = cands[Math.floor(rand() * Math.min(this.weave && tag === 'layer3' ? 1 : 3, cands.length))]
      const { vx, vz } = pick
      for (const [rx, rz] of pick.add) this.addFlat(lat, rx, rz, level, tier, tag)
      const sw = this.get(lat, vx - 1, vz - 1)!
      const se = this.get(lat, vx, vz - 1)!
      const nw = this.get(lat, vx - 1, vz)!
      const ne = this.get(lat, vx, vz)!
      this.linkFlat(sw, se, E)
      this.linkFlat(nw, ne, E)
      this.linkFlat(sw, nw, N)
      this.linkFlat(se, ne, N)
    }
    return mine()
  }

  framedCorners(lat: Lat, level: number, tag: CellNode['tag']): Array<{ vx: number; vz: number }> {
    const out: Array<{ vx: number; vz: number }> = []
    const seen = new Set<string>()
    for (const n of this.nodes.values()) {
      if (n.lat !== lat || n.tag !== tag || n.kind !== 'flat' || n.level !== level) continue
      for (const [vx, vz] of [[n.gx, n.gz], [n.gx + 1, n.gz], [n.gx, n.gz + 1], [n.gx + 1, n.gz + 1]] as Array<[number, number]>) {
        const ck = `${vx},${vz}`
        if (seen.has(ck)) continue
        seen.add(ck)
        if (!this.isBowlCornerClear(lat, vx, vz)) continue
        const ring: Array<[number, number]> = [[vx - 1, vz - 1], [vx, vz - 1], [vx - 1, vz], [vx, vz]]
        if (ring.every(([rx, rz]) => {
          const e = this.get(lat, rx, rz)
          return !!e && e.tag === tag && e.kind === 'flat' && e.level === level
        })) {
          out.push({ vx, vz })
        }
      }
    }
    return out
  }

  placedOf(n: CellNode): Placed {
    const y = protoTileY(n.level)
    if (n.kind === 'ramp') return { type: 'ramp', r: n.highDir!, x: n.gx, z: n.gz, y, order: 0, ...(n.lat === 1 ? { lat: 1 as const } : {}) }
    if (n.kind === 'transition-b') return { type: 'straight', r: n.transR!, x: n.gx, z: n.gz, y, order: 0, kind: 'transition-b' }
    let tf = tileFor(n.open)
    if (!tf) { const only = [...n.open][0] ?? N; tf = { t: 'straight', r: only === E || only === W ? 1 : 0 } }
    return { type: tf.t, r: tf.r, x: n.gx, z: n.gz, y, order: 0, ...(n.lat === 1 ? { lat: 1 as const } : {}) }
  }
  allPlaced(): Placed[] { return [...this.nodes.values()].map(n => this.placedOf(n)) }
  /** A new cell (checked as a full cross, its largest footprint) may not share plan area with an opposite-lattice tile at an overlapping height. */
  cellCrossOk(lat: Lat, gx: number, gz: number, level: number): boolean {
    const cand: Placed = { type: 'cross', r: 0, x: gx, z: gz, y: protoTileY(level), order: 0, ...(lat === 1 ? { lat: 1 as const } : {}) }
    // Only the four offset cells sharing this footprint can intersect it.
    const offset = lat ? 0 : -1
    for (let x = gx + offset; x <= gx + offset + 1; x++) {
      for (let z = gz + offset; z <= gz + offset + 1; z++) {
        const n = this.get(lat ? 0 : 1, x, z)
        if (n && crossLatticeConflicts([this.placedOf(n), cand]).length) return false
      }
    }
    return true
  }
  layoutCrossOk(): boolean { return crossLatticeConflicts(this.allPlaced()).length === 0 }

  toPlaced(): Placed[] {
    const out: Placed[] = []
    let order = 0
    for (const n of this.nodes.values()) {
      const y = protoTileY(n.level)
      if (n.kind === 'ramp') {
        out.push({
          type: 'ramp', r: n.highDir!, x: n.gx, z: n.gz, y, order: order++,
          ...(n.lat === 1 ? { lat: 1 as const } : {}),
          tier: n.tier,
        })
      } else if (n.kind === 'transition-b') {
        out.push({
          type: 'straight', r: n.transR!, x: n.gx, z: n.gz, y, order: order++,
          kind: 'transition-b', model: SHIFT_MODELS['transition-b'],
          tier: n.tier,
        })
      } else {
        let tf = tileFor(n.open)
        if (!tf) {
          const only = [...n.open][0] ?? N
          tf = { t: 'straight', r: only === E || only === W ? 1 : 0 }
        }
        out.push({
          type: tf.t, r: tf.r, x: n.gx, z: n.gz, y, order: order++,
          ...(n.lat === 1 ? { lat: 1 as const } : {}),
          tier: n.tier,
        })
      }
    }
    return out
  }
}

// Follow reciprocal flat arms only. A nearby court across a gap is not a valid approach.
function walkingDistances(b: Builder, start: CellNode) {
  const q = [start], hops = new Map<CellNode, number>([[start, 0]])
  for (let i = 0; i < q.length; i++) {
    const n = q[i]
    for (const d of n.open) {
      const o = b.get(n.lat, n.gx + DX[d], n.gz + DZ[d])
      if (!o || o.tag !== start.tag || o.kind !== 'flat' || o.level !== start.level ||
          !o.open.has(OPP[d]) || hops.has(o)) continue
      hops.set(o, hops.get(n)! + 1)
      q.push(o)
    }
  }
  return hops
}

/** Join unoccupied, fully framed bays on the Green deck. Each removed
 * divider has an alternate path along the outer rim. Preserve a separate
 * arrival ring for the empty chest, plus the original orb route length. */
function carveCistern(b: Builder, entry: CellNode, pickup: CellNode, preferred: CisternShape,
  rand: () => number, landmarks: { x: number; z: number }[]): Cistern | undefined {
  const {lat, level, tag} = entry
  const key = (x: number, z: number) => x + ',' + z
  const bays = new Map<string, {vx:number; vz:number}>()
  const dist = walkingDistances(b, entry)
  for (const c of b.framedCorners(lat, level, tag)) {
    const {vx,vz} = c
    const center = cornerWorld(lat,vx,vz)
    if (landmarks.some(p => Math.abs(p.x-center.x)<44 && Math.abs(p.z-center.z)<44)) continue
    const rim = [[-1,-1],[0,-1],[0,0],[-1,0]].map(([x,z]) => b.get(lat,vx+x,vz+z)!)
    if (rim.every((n,i) => n.open.has([E,N,W,S][i] as Dir) && dist.has(n))) bays.set(key(vx,vz),c)
  }
  const starts = shuffled([...bays.values()],rand)
  const shapes: CisternShape[] = [preferred, preferred === 'gallery' ? 'elbow' : 'gallery', 'oblong','square']
  for (const shape of new Set(shapes)) for (const origin of starts) for (const d of ALL_DIRS) {
    const side = rotDir(d,1)
    const path = cisternTemplates[shape].map(([a,c]) => ({
      vx: origin.vx + DX[d]*a + DX[side]*c, vz: origin.vz + DZ[d]*a + DZ[side]*c
    }))
    if (path.length > CONFIG.cisterns.maxHoles) continue
    if (!path.every(p => bays.has(key(p.vx,p.vz)))) continue
    const cells = path.map(p => cornerWorld(lat,p.vx,p.vz))
    const openings = cells.slice(0,1).map(p => ({x0:p.x-22,z0:p.z-22,x1:p.x+22,z1:p.z+22}))
    const cuts: {a:CellNode; b:CellNode; dir:Dir}[] = []
    for (let i=1; i<path.length; i++) {
      const prev = path[i-1], cur = path[i]
      const x = Math.min(cur.vx,prev.vx), z = Math.min(cur.vz,prev.vz)
      const dir = cur.vx === prev.vx ? E : N
      cuts.push({a:b.get(lat,x-DX[dir],z-DZ[dir])!, b:b.get(lat,x,z)!,dir})
      const p = cells[i-1], q = cells[i]
      openings.push({x0:p.x===q.x?p.x-22:Math.min(p.x,q.x)+22,z0:p.z===q.z?p.z-22:Math.min(p.z,q.z)+22,
        x1:p.x===q.x?p.x+22:Math.max(p.x,q.x)-22,z1:p.z===q.z?p.z+22:Math.max(p.z,q.z)-22})
      openings.push({x0:q.x-22,z0:q.z-22,x1:q.x+22,z1:q.z+22})
    }
    for (const c of cuts) { c.a.open.delete(c.dir); c.b.open.delete(OPP[c.dir]) }
    const after = walkingDistances(b,entry)
    const hasCourt = starts.some(({vx,vz}) =>
      !path.some(p => p.vx === vx && p.vz === vz) &&
      [[-1,-1],[0,-1],[0,0],[-1,0]].some(([x,z]) => (after.get(b.get(lat,vx+x,vz+z)!) ?? Infinity) <= 2))
    if (hasCourt && after.size === dist.size && after.get(pickup) === dist.get(pickup) &&
        cuts.every(c => tileFor(c.a.open) && tileFor(c.b.open))) {
      return { shape, layer:3, cells, openings }
    }
    for (const c of cuts) { c.a.open.add(c.dir); c.b.open.add(OPP[c.dir]) }
  }
  return undefined
}

/** Join separate ground approaches with a raised path. Ramps need both
 * floors clear, while the span can pass beneath a higher, offset street.
 * Search before mutating the graph so failed paths leave no open arms. */
function highWalk(b: Builder, bases: CellNode[], rand: () => number): { top: CellNode; base: CellNode } | undefined {
  if (!bases.length) return undefined
  const {lat,level,tier,tag} = bases[0]
  type Point = { x: number; z: number }
  type Approach = { base: CellNode; dir: Dir; foot: Point; crest: Point }
  const step = (p: Point, d: Dir) => ({ x:p.x+DX[d], z:p.z+DZ[d] })
  const same = (a: Point, c: Point) => a.x === c.x && a.z === c.z
  // All candidates see the same graph until the winning span is installed.
  const clearance = new Map<string,boolean>()
  const clear = (p: Point) => {
    const key = b.k(lat,p.x,p.z)
    const cached = clearance.get(key)
    if (cached !== undefined) return cached
    const ok = b.isFree(lat,p.x,p.z) && b.cellCrossOk(lat,p.x,p.z,level+1)
    clearance.set(key,ok)
    return ok
  }
  const starts: Approach[] = []
  for (const base of bases) for (const dir of shuffled(ALL_DIRS,rand)) {
    if (base.open.has(dir)) continue
    const foot = step({x:base.gx,z:base.gz},dir), crest = step(foot,dir)
    if (clear(foot) && b.cellCrossOk(lat,foot.x,foot.z,level) && clear(crest))
      starts.push({base,dir,foot,crest})
  }
  const target = 3 + Math.floor(rand()*3)
  const limit = tier === 2 ? 6 : 5
  const dirs = shuffled(ALL_DIRS,rand)
  let best: { path: Point[]; ends: Approach[]; score: number } | undefined
  for (let i=0; i<starts.length; i++) {
    const start = starts[i]
    const ends = starts.filter(e => e.base !== start.base && !same(e.foot,start.foot) &&
      !same(e.crest,start.foot) && !same(e.foot,start.crest))
    const path = [start.crest]
    function extend(p: Point) {
      const reachable = ends.filter(e => Math.abs(e.crest.x-p.x)+Math.abs(e.crest.z-p.z) <= limit-path.length &&
        !path.some(q => same(q,e.foot)))
      for (const end of reachable) {
        if (!same(p,end.crest)) continue
        const extra = ends.find(e => e.base !== end.base && !same(e.foot,end.foot) &&
          path.some(q => same(q,e.crest)) && !path.some(q => same(q,e.foot)))
        const separation = Math.abs(start.base.gx-end.base.gx)+Math.abs(start.base.gz-end.base.gz)
        const overlap = path.reduce((s,q) => s+b.overlayScore(lat,q.x,q.z,level+1),0)/path.length
        const score = Math.min(4,separation)*1.4 + (extra ? 3 : 0) + overlap*.8
          - Math.abs(path.length-target)*1.6 + rand()*3
        if (!best || score > best.score)
          best = { path:path.slice(), ends:extra ? [start,end,extra] : [start,end], score }
      }
      if (path.length === limit || !reachable.length) return
      for (const d of dirs) {
        const q = step(p,d)
        if (!reachable.some(e => Math.abs(e.crest.x-q.x)+Math.abs(e.crest.z-q.z) < limit-path.length)) continue
        if (same(q,start.foot) || path.some(v => same(q,v)) || !clear(q)) continue
        path.push(q)
        extend(q)
        path.pop()
      }
    }
    extend(start.crest)
    // Keep Green's first ramp near the requested walking distance.
    if (best && tag === 'layer3' && i >= 5) break
  }
  if (!best) return undefined
  const {path,ends} = best
  const tops = path.map(p => b.addFlat(lat,p.x,p.z,level+1,tier,tag))
  for (let i=1;i<path.length;i++) {
    const d = ALL_DIRS.find(d => same(step(path[i-1],d),path[i]))!
    b.linkFlat(tops[i-1],tops[i],d)
  }
  for (const {base,foot,crest,dir} of ends) {
    base.open.add(dir)
    b.addRamp(lat,foot.x,foot.z,level,dir,tier,tag)
    tops[path.findIndex(p => same(p,crest))].open.add(OPP[dir])
  }
  // Place Green just beyond the first crest when there is a choice.
  // The return can then use a different ramp without retracing the approach.
  const pickup = tag === 'layer3' && tops.length >= 3 ? 1 : 0
  return { top:tops[pickup], base:ends[0].base }
}

/** Short alternate descents. Work from the main grid outward in either
 * direction, ending on a real shifted link or the existing finish ring.
 * A ramp must continue straight into a landing before another turn. */
function alternateDescent(b: Builder, tag: 'desc12' | 'desc23' | 'desc30',
  rand: () => number, pickup: CellNode, mainFloor: number): boolean {
  const tier = tag === 'desc12' ? 2 : tag === 'desc23' ? 1 : 0
  const source = tag === 'desc12' ? 'layer1' : 'layer3'
  const rise = tag === 'desc23' ? 1 : -1
  const nodes = [...b.nodes.values()]
  const targets = new Map<string, number>()
  const destinations: Array<{x:number; z:number; level:number}> = []
  function target(x:number,z:number,d:Dir,level:number) {
    targets.set(b.k(0,x,z)+','+d,level)
    destinations.push({x,z,level})
  }
  for (const n of nodes) {
    if (n.kind !== 'flat') continue
    if (tag === 'desc30') {
      if (n.tag === 'finish') {
        if (n.lat === 0) {
          for (const d of ALL_DIRS) if (!n.open.has(OPP[d])) target(n.gx, n.gz, d, n.level)
        } else {
          for (const d of [N, E] as const) {
            const other = b.get(1, n.gx + DX[d], n.gz + DZ[d])
            if (!n.open.has(d) || !other?.open.has(OPP[d]) || other.kind !== 'flat' || other.level !== n.level || other.tag !== 'finish') continue
            for (const t of mainTransBCandidatesForShiftedEdge(n.gx, n.gz, d)) {
              if (b.isFree(0, t.mx, t.mz)) target(t.mx, t.mz, t.r, n.level)
            }
          }
        }
      }
      continue
    }
    if (n.tag !== 'layer2Blue' || n.lat !== 1) continue
    for (const d of [N,E] as const) {
      const other = b.get(1,n.gx+DX[d],n.gz+DZ[d])
      if (!n.open.has(d) || !other?.open.has(OPP[d]) || other.kind !== 'flat' ||
          other.level !== n.level || other.tag !== n.tag) continue
      for (const t of mainTransBCandidatesForShiftedEdge(n.gx,n.gz,d)) {
        if (b.isFree(0,t.mx,t.mz)) target(t.mx,t.mz,t.r,n.level)
      }
    }
  }
  if (!targets.size) return false
  type Segment = {x:number; z:number; level:number; dir:Dir; ramp:boolean}
  type Route = {start:CellNode; path:Segment[]; end:Segment; score:number}
  const routes: Route[] = []
  for (const start of nodes) {
    if (start.tag !== source || start.kind !== 'flat' || start.lat ||
        (tag !== 'desc23' && start.level !== mainFloor)) continue
    const limit = tag === 'desc30' ? 4 : 5
    const nearby = destinations.filter(t => {
      const steps = (t.level-start.level)*rise
      return steps >= 1 && steps <= 2 && Math.abs(t.x-start.gx)+Math.abs(t.z-start.gz) <= limit+1
    })
    if (!nearby.length) continue
    const path: Segment[] = []
    function search(x:number,z:number,level:number,dir:Dir,ramps:number) {
      if (!nearby.some(t => (t.level-level)*rise >= 0 &&
        Math.abs(t.x-x)+Math.abs(t.z-z) <= limit-path.length)) return
      if (path.some(p => p.x === x && p.z === z)) return
      if (ramps && targets.get(b.k(0,x,z)+','+dir) === level) {
        const nearOrb = tag === 'desc23' ? Math.abs(start.gx-pickup.gx)+Math.abs(start.gz-pickup.gz) : 0
        const raised = tag === 'desc12' ? level === mainFloor-1 : start.level === mainFloor+1
        routes.push({start,path:path.slice(),end:{x,z,level,dir,ramp:false},
          score:(raised ? 4 : 0) - path.length - nearOrb*.55 + rand()*1.5})
      }
      if (path.length >= limit || !b.isFree(0,x,z)) return

      if (ramps < 2 && !path[path.length-1]?.ramp) {
        path.push({x,z,level:Math.min(level,level+rise),dir,ramp:true})
        search(x+DX[dir],z+DZ[dir],level+rise,dir,ramps+1)
        path.pop()
      }
      if (path.length-ramps >= limit-2) return
      path.push({x,z,level,dir,ramp:false})
      for (const d of ALL_DIRS) if (d !== OPP[dir]) search(x+DX[d],z+DZ[d],level,d,ramps)
      path.pop()
    }
    for (const d of ALL_DIRS) if (!start.open.has(d))
      search(start.gx+DX[d],start.gz+DZ[d],start.level,d,0)
  }
  routes.sort((a,c) => c.score-a.score)
  for (const {start,path,end} of routes.slice(0,12)) {
    const first = path[0].dir
    start.open.add(first)
    const added = path.map((p,i) => {
      if (p.ramp) return b.addRamp(0,p.x,p.z,p.level,rise > 0 ? p.dir : OPP[p.dir],tier,tag)
      const n = b.addFlat(0,p.x,p.z,p.level,tier,tag)
      n.open.add(OPP[p.dir]); n.open.add((path[i+1] ?? end).dir)
      return n
    })
    const finish = tag === 'desc30' ? b.get(0,end.x,end.z) : undefined
    if (finish) finish.open.add(OPP[end.dir])
    else added.push(b.addTransB(end.x,end.z,end.level,end.dir,tier,tag))
    if (b.layoutCrossOk()) return true
    start.open.delete(first)
    finish?.open.delete(OPP[end.dir])
    for (const n of added) b.nodes.delete(b.k(0,n.gx,n.gz))
  }
  return false
}

function tryBuild(seed: number, attempt: number, recipe?: ReturnType<typeof expedition>): VerticalPrototypePlan | null {
  const rand = makeRng(seed * 1009 + attempt * 7919 + 31)
  // LAB-83: per-seed layout style (depends on the seed only, not the attempt) for shuffled, compact, underlapping variety.
  const style = makeRng(seed * 7919 + 104729 + (recipe ? Math.floor(attempt / 5) * 97 : 0))
  const vistaCount = recipe ? recipe.style.vistas : style() < 0.4 ? 1 : 2
  const vistaOnL2 = style() < 0.5
  const vistaRings = recipe ? recipe.style.rings : 2 + Math.floor(style() * 2) // 2..3 rings per vista extension
  const l2CoreTarget = recipe ? recipe.yellow.cells : 10 + Math.floor(style() * 3) // 10..12
  const l3CoreTarget = recipe ? recipe.green.cells : 21 + Math.floor(style() * 4) // 21..24
  const b = new Builder()
  b.weave = !!recipe

  // CellNode.level is the floor index. A floor is one ramp rise. Each drain reveals the next two-floor level.
  const finishFloor = 0
  const L3 = finishFloor + 2
  const L2 = L3 + 2
  const L1 = L2 + 2
  const L_TOP_ORB = L1 + 1
  const waterFor = (floor: number) => r3(CONFIG.water.y + floor * STEP)
  const sw0 = waterFor(L1)
  const sw1 = waterFor(L2)
  const sw2 = waterFor(L3)
  const sw3 = waterFor(finishFloor)
  const stageWaters: [number, number, number, number] = [sw0, sw1, sw2, sw3]


  // ── 1. LEVEL 1 (Magenta — Main lat=0, F6 ring + F7 elevated orb loop) ──
  const c1x = 2 + (rand() < 0.5 ? 0 : (rand() < 0.5 ? -1 : 1))
  const c1z = 2 + (rand() < 0.5 ? 0 : (rand() < 0.5 ? -1 : 1))
  const l1sw = b.addFlat(0, c1x - 1, c1z - 1, L1, 3, 'layer1')
  const l1se = b.addFlat(0, c1x, c1z - 1, L1, 3, 'layer1')
  const l1nw = b.addFlat(0, c1x - 1, c1z, L1, 3, 'layer1')
  const l1ne = b.addFlat(0, c1x, c1z, L1, 3, 'layer1')
  b.linkFlat(l1sw, l1se, E); b.linkFlat(l1nw, l1ne, E)
  b.linkFlat(l1sw, l1nw, N); b.linkFlat(l1se, l1ne, N)
  b.reserveBowlCorner(0, c1x, c1z)
  const magCorner = cornerWorld(0, c1x, c1z)
  const magentaBowl: BowlSpot = { x: magCorner.x, z: magCorner.z, top: protoDeckTopY(L1), deckLevel: L1 }

  const sideOptions: Array<{ a: CellNode; b2: CellNode; d: Dir }> = [
    { a: l1nw, b2: l1ne, d: N },
    { a: l1se, b2: l1ne, d: E },
    { a: l1sw, b2: l1se, d: S },
    { a: l1sw, b2: l1nw, d: W },
  ]
  // Every introduction uses one unobstructed straight approach. The path
  // AFTER the pickup varies. No crossing or equipment is required here.
  const side = shuffled(sideOptions, rand)[0]
  const a = rand() < .5 ? side.a : side.b2
  const other = a === side.a ? side.b2 : side.a
  const along: Dir = other.gx > a.gx ? E : other.gx < a.gx ? W : other.gz > a.gz ? N : S
  const d = side.d
  const add = (from: CellNode, dir: Dir, level = L1) =>
    b.addFlat(0, from.gx+DX[dir], from.gz+DZ[dir], level, 3, 'layer1')
  let pickup = a
  let approach = along
  const tutorial = recipe?.tutorial ?? 'arch'
  if (tutorial === 'arch') {
    const crest = (from: CellNode) => {
      from.open.add(d)
      const ramp = b.addRamp(0,from.gx+DX[d],from.gz+DZ[d],L1,d,3,'layer1')
      const top = add(ramp,d,L_TOP_ORB)
      top.open.add(OPP[d])
      return top
    }
    pickup = crest(a)
    b.linkFlat(pickup,crest(other),along)
  } else if (tutorial === 'terrace') {
    pickup = add(a,d)
    const end = add(other,d)
    b.linkFlat(a,pickup,d)
    b.linkFlat(other,end,d)
    b.linkFlat(pickup,end,along)
  } else if (tutorial === 'court') {
    const t1 = add(a, d)
    const t2 = add(other, d)
    b.linkFlat(a, t1, d)
    b.linkFlat(other, t2, d)
    b.linkFlat(t1, t2, along)
  } else if (tutorial === 'elbow') {
    pickup = add(a,d)
    const bend = add(pickup,OPP[along])
    const back = add(a,OPP[along])
    b.linkFlat(a,pickup,d)
    b.linkFlat(pickup,bend,OPP[along])
    b.linkFlat(back,bend,d)
    b.linkFlat(a,back,OPP[along])
    approach = OPP[along]
  }
  const magOrbC = cellCenter(0,pickup.gx,pickup.gz)
  const magentaOrb: OrbSpot = { ...magOrbC, deck: protoDeckTopY(pickup.level), deckLevel: pickup.level }
  const setback = 12
  const spawnC = { x: magOrbC.x + DX[approach]*setback, z: magOrbC.z + DZ[approach]*setback }

  // ── 2. DESCENT L1 (F6, lat=0) → L2 (F4, lat=1) via folded U-turn or L-turn 2 ramps + transition-b ──
  // Fold back inward so Level 2's landing pair sits directly underneath Layer 1's footprint.
  let l2SeedA: CellNode | null = null
  let l2SeedB: CellNode | null = null
  const l1Nodes = [...b.nodes.values()].filter(n => n.tag === 'layer1')
  const l1Centre = {
    x: l1Nodes.reduce((s, n) => s + cellCenter(0, n.gx, n.gz).x, 0) / l1Nodes.length,
    z: l1Nodes.reduce((s, n) => s + cellCenter(0, n.gx, n.gz).z, 0) / l1Nodes.length,
  }
  {
    type D12 = {
      start: CellNode; d1: Dir; dSide?: Dir; d2: Dir
      r1: [number, number]; m1: [number, number]; m2?: [number, number]
      r2: [number, number]; t: [number, number]
      pair: ReturnType<typeof transBShiftedPair>; score: number
    }
    const cands: D12[] = []
    const l1OverlapOf = (sx: number, sz: number) => {
      let hit = 0
      for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as Array<[number, number]>) {
        if (b.get(0, sx + ox, sz + oz)?.tag === 'layer1') hit++
      }
      return hit
    }
    for (const start of [l1sw, l1se, l1nw, l1ne]) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const m1x = r1x + DX[d1], m1z = r1z + DZ[d1]
        if (!b.isFree(0, r1x, r1z) || !b.isFree(0, m1x, m1z)) continue
        // Option A: standard L-turn / straight descent
        for (const d2 of ALL_DIRS) {
          if (d2 === OPP[d1]) continue
          const r2x = m1x + DX[d2], r2z = m1z + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          const pair = transBShiftedPair(tx, tz, d2)
          if (!b.isFree(1, pair.s1[0], pair.s1[1]) || !b.isFree(1, pair.s2[0], pair.s2[1])) continue
          const ca = cellCenter(1, pair.s1[0], pair.s1[1]), cb = cellCenter(1, pair.s2[0], pair.s2[1])
          const dist = Math.hypot((ca.x + cb.x) / 2 - l1Centre.x, (ca.z + cb.z) / 2 - l1Centre.z)
          const ov = l1OverlapOf(pair.s1[0], pair.s1[1]) + l1OverlapOf(pair.s2[0], pair.s2[1])
          cands.push({ start, d1, d2, r1: [r1x, r1z], m1: [m1x, m1z], r2: [r2x, r2z], t: [tx, tz], pair, score: dist / CELL - ov * 2.5 + rand() * 0.5 })
        }
        // Option B: folded U-turn descent (steps 1 cell sideways at F5 then ramps straight back under Layer 1!)
        for (const dSide of [rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const m2x = m1x + DX[dSide], m2z = m1z + DZ[dSide]
          const d2 = OPP[d1]
          const r2x = m2x + DX[d2], r2z = m2z + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, m2x, m2z) || !b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          const pair = transBShiftedPair(tx, tz, d2)
          if (!b.isFree(1, pair.s1[0], pair.s1[1]) || !b.isFree(1, pair.s2[0], pair.s2[1])) continue
          const ca = cellCenter(1, pair.s1[0], pair.s1[1]), cb = cellCenter(1, pair.s2[0], pair.s2[1])
          const dist = Math.hypot((ca.x + cb.x) / 2 - l1Centre.x, (ca.z + cb.z) / 2 - l1Centre.z)
          const ov = l1OverlapOf(pair.s1[0], pair.s1[1]) + l1OverlapOf(pair.s2[0], pair.s2[1])
          cands.push({ start, d1, dSide, d2, r1: [r1x, r1z], m1: [m1x, m1z], m2: [m2x, m2z], r2: [r2x, r2z], t: [tx, tz], pair, score: dist / CELL - ov * 3.0 + rand() * 0.5 })
        }
      }
    }
    cands.sort((a, c) => a.score - c.score)
    for (const c of cands.slice(0, 12)) {
      const before = new Map(b.nodes)
      const { start, d1, dSide, d2, pair } = c
      start.open.add(d1)
      b.addRamp(0, c.r1[0], c.r1[1], L1 - 1, OPP[d1], 2, 'desc12')
      const m1 = b.addFlat(0, c.m1[0], c.m1[1], L1 - 1, 2, 'desc12')
      if (dSide !== undefined && c.m2) {
        m1.open.add(OPP[d1]); m1.open.add(dSide)
        const m2 = b.addFlat(0, c.m2[0], c.m2[1], L1 - 1, 2, 'desc12')
        m2.open.add(OPP[dSide]); m2.open.add(d2)
      } else {
        m1.open.add(OPP[d1]); m1.open.add(d2)
      }
      b.addRamp(0, c.r2[0], c.r2[1], L2, OPP[d2], 2, 'desc12')
      b.addTransB(c.t[0], c.t[1], L2, d2, 2, 'desc12')
      l2SeedA = b.addFlat(1, pair.s1[0], pair.s1[1], L2, 2, 'layer2Blue')
      l2SeedB = b.addFlat(1, pair.s2[0], pair.s2[1], L2, 2, 'layer2Blue')
      b.linkFlat(l2SeedA, l2SeedB, pair.d1)
      if (b.layoutCrossOk()) break
      start.open.delete(d1)
      b.nodes = before
      l2SeedA = null; l2SeedB = null
    }
  }
  if (!l2SeedA || !l2SeedB) return null

  // ── 3. LEVEL 2 BLUE SIDE (lat=1, F4 — densely stacked directly under Layer 1 + one compact Green-shore spur) ──
  const l2BlueTarget = Math.max(l2CoreTarget + 2, 14)
  b.growRings(1, L2, 2, 'layer2Blue', Math.ceil(l2BlueTarget * 0.55), rand, true, undefined, undefined, { attract: l1Centre, attractW: 11.0, overlayW: 10.0, jitter: 0.9 })
  const l2BlueNodes = b.growRings(1, L2, 2, 'layer2Blue', l2BlueTarget, rand, true, undefined, undefined, { attract: l1Centre, attractW: 9.5, overlayW: 9.0, jitter: 1.1 })
  // Keep pulling Level 2 directly underneath Layer 1 until it wraps thoroughly under the tower.
  {
    const underL1 = () => [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat')
      .filter(n => b.overlayScore(1, n.gx, n.gz, L2) >= 2).length
    let cnt = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat').length
    for (let k = 0; k < 6 && underL1() < 6; k++) {
      const before = cnt
      b.growRings(1, L2, 2, 'layer2Blue', cnt + 2, rand, true, undefined, undefined, { attract: l1Centre, attractW: 14.0, overlayW: 12.0, jitter: 0.5 })
      cnt = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat').length
      if (cnt === before) break
    }
  }
  // One compact peninsula spur off ONE edge of the dense core so Green Island sits ~450-530 m out
  // without dragging Layer 2's main body away from under Layer 1.
  const vistaDirs: Dir[] = []
  {
    const curLen = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat').length
    for (const spurDir of shuffled(ALL_DIRS, rand)) {
      b.growRings(1, L2, 2, 'layer2Blue', curLen + 4, rand, false, spurDir, undefined, { jitter: 1.0 })
      const nextLen = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat').length
      if (nextLen >= curLen + 4) { vistaDirs.push(spurDir); break }
    }
  }
  l2BlueNodes.length = 0
  l2BlueNodes.push(...[...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue' && n.kind === 'flat'))
  if (recipe && !highWalk(b,shuffled(l2BlueNodes,rand),rand)) return null
  const l2Corners = shuffled(b.framedCorners(1, L2, 'layer2Blue'), rand)
  if (!l2Corners.length) return null
  // Protect an arrival court from lower piers before placing the bowl and island.
  const arrival = walkingDistances(b, l2SeedA)
  const cost = (v: {vx:number; vz:number}) => Math.min(...[[-1,-1],[0,-1],[0,0],[-1,0]].map(
    ([x,z]) => arrival.get(b.get(1,v.vx+x,v.vz+z)!) ?? Infinity))
  if (recipe) {
    if (l2Corners.length < 2) return null
    const first = [...l2Corners].sort((a,c) => cost(a)-cost(c))[0]
    if (cost(first) > 2) return null
    b.reserveBowlCorner(1, first.vx, first.vz)
    l2Corners.splice(l2Corners.indexOf(first), 1)
  }
  const c2 = l2Corners[0]
  b.reserveBowlCorner(1, c2.vx, c2.vz)
  const blueC = cornerWorld(1, c2.vx, c2.vz)
  const blueBowl: BowlSpot = { x: blueC.x, z: blueC.z, top: protoDeckTopY(L2), deckLevel: L2 }

  // ── 5. LEVEL 2 BLUE ORB DASH CHECK (LAB-82: closed 2x2 ring on the MAIN lat=0 lattice, grid-snapped) ──
  // Level 2 Blue mainland is lat=1. A lat=0 cell diagonally adjacent to a lat=1 launch tile has its centre 32 m away in
  // both X and Z. Both tiles are closed toward that corner, so the closest points are the two pier corners
  // (10 m from each centre along each axis): gap = sqrt(12^2 + 12^2) = 16.97 m. Dash check, throwable (8-38 m),
  // not reachable by a plain jump (~9.8 m). The island shares the mainland floor.
  const throwY = protoTileY(L2)
  const throwDeckTop = protoDeckTopY(L2)
  let blueOrb: OrbSpot | null = null
  let blueThrowGapM = 0
  const blueThrowNodes: CellNode[] = []

  const curBeforeThrow = b.toPlaced().filter(p => p.y >= protoTileY(L2) - 1.5)
  outerThrow:
  for (const launch of shuffled(l2BlueNodes, rand)) {
    for (const sx of shuffled([-1, 1], rand)) {
      for (const sz of shuffled([-1, 1], rand)) {
        // lat=0 near cell diagonally at (sx, sz) from the launch tile: centre offset (sx*32, sz*32).
        const nx = sx > 0 ? launch.gx + 1 : launch.gx
        const nz = sz > 0 ? launch.gz + 1 : launch.gz
        const dx: Dir = sx > 0 ? E : W
        const dz: Dir = sz > 0 ? N : S
        // launch must be closed on both sides facing that diagonal corner
        if (launch.open.has(dx) || launch.open.has(dz)) continue
        const cells: Array<[number, number]> = [
          [nx, nz],
          [nx + sx, nz],
          [nx, nz + sz],
          [nx + sx, nz + sz],
        ]
        if (!cells.every(([cx, cz]) => b.isFree(0, cx, cz))) continue
        const mk = (opens: Dir[], [cx, cz]: [number, number]): Placed => {
          const tf = tileFor(new Set<Dir>(opens))!
          return { type: tf.t, r: tf.r, x: cx, z: cz, y: throwY, order: 0 }
        }
        const candTiles: Placed[] = [
          mk([dx, dz], cells[0]),
          mk([OPP[dx], dz], cells[1]),
          mk([dx, OPP[dz]], cells[2]),
          mk([OPP[dx], OPP[dz]], cells[3]),
        ]
        const launchPlaced: Placed = { ...b.placedOf(launch) }
        let minD = Infinity
        let launchD = Infinity
        for (const ct of candTiles) {
          const dl = minTileDistXZ(ct, launchPlaced)
          if (dl < launchD) launchD = dl
          if (dl < minD) minD = dl
          for (const other of curBeforeThrow) {
            if (other.lat === 1 && other.x === launch.gx && other.z === launch.gz) continue
            const d = minTileDistXZ(ct, other)
            if (d < minD) minD = d
          }
        }
        // No overlap with any tile on either lattice at overlapping elevations.
        if (crossLatticeConflicts([...b.toPlaced(), ...candTiles]).length) continue
        let hitsOther = false
        for (const ct of candTiles) for (const other of b.toPlaced()) {
          if ((other.lat ? 1 : 0) !== 0) continue
          if (Math.abs(other.y - throwY) > STEP + 0.05 && !(other.type === 'ramp' && other.y <= throwY + 0.05 && other.y + STEP >= throwY - 0.05)) continue
          if (minTileDistXZ(ct, other) < 0.01 && !(other.x === ct.x && other.z === ct.z)) { hitsOther = true }
          if (other.x === ct.x && other.z === ct.z) hitsOther = true
        }
        if (hitsOther) continue
        if (minD >= 16.8 && minD <= 17.1 && launchD >= 16.8 && launchD <= 17.1) {
          const nodes = cells.map(([cx, cz]) => b.addFlat(0, cx, cz, L2, 2, 'blueThrow'))
          const [nNear, nA, nC, nFar] = nodes
          b.linkFlat(nNear, nA, dx)
          b.linkFlat(nNear, nC, dz)
          b.linkFlat(nA, nFar, dz)
          b.linkFlat(nC, nFar, dx)
          blueThrowNodes.push(...nodes)
          const pickup = nodes[recipe?.yellow.card.islandIndex ?? 0]
          const bc = cellCenter(0, pickup.gx, pickup.gz)
          blueOrb = { x: bc.x, z: bc.z, deck: throwDeckTop, deckLevel: L2 }
          blueThrowGapM = r3(minD)
          break outerThrow
        }
      }
    }
  }
  if (!blueOrb) return null

  let greenBowl: BowlSpot | null = null
  let lilypads: BridgeLilyPad[] | null = null
  let lilyShore: { x: number; z: number; ux: number; uz: number; ax: number; az: number } | null = null
  let lilypadChannelM = 0
  const greenIslandNodes: CellNode[] = []
  const shores = shuffled(l2BlueNodes, rand).sort((a, b) => {
    const distance = (n: CellNode) => {
      const c = cellCenter(1, n.gx, n.gz)
      return Math.hypot(c.x - l1Centre.x, c.z - l1Centre.z)
    }
    return distance(b) - distance(a)
  })
  const sources = b.toPlaced()
  outerGreen:
  for (const shore of shores) for (const awayDir of shuffled(ALL_DIRS, rand)) {
    if (shore.open.has(awayDir)) continue
    const chx = shore.gx + DX[awayDir], chz = shore.gz + DZ[awayDir]
    if (!b.isFree(1, chx, chz)) continue
    const g0x = shore.gx + 2 * DX[awayDir], g0z = shore.gz + 2 * DZ[awayDir]
    for (const dp of shuffled([rotDir(awayDir, 1), rotDir(awayDir, 3)] as Dir[], rand)) {
      const ringCoords: Array<[number, number]> = [
        [g0x, g0z],
        [g0x + DX[dp], g0z + DZ[dp]],
        [g0x + DX[awayDir], g0z + DZ[awayDir]],
        [g0x + DX[awayDir] + DX[dp], g0z + DZ[awayDir] + DZ[dp]],
      ]
      if (!ringCoords.every(([rx, rz]) => b.isFree(1, rx, rz))) continue
      const ch2x = chx + DX[dp], ch2z = chz + DZ[dp]
      if (!b.isFree(1, ch2x, ch2z)) continue
      const vx = Math.max(...ringCoords.map(c => c[0]))
      const vz = Math.max(...ringCoords.map(c => c[1]))
      if (!b.isBowlCornerClear(1, vx, vz)) continue

      // Test the actual island perimeter before reserving this shore.
      const outline = ringCoords.map(([x,z],i) => {
        const model = tileFor(new Set<Dir>([i<2 ? awayDir : OPP[awayDir], i%2 ? OPP[dp] : dp]))!
        return { x,z,lat:1 as const,y:protoTileY(L2),order:0,type:model.t,r:model.r }
      })
      if (outline.some(t => sources.some(u => {
        const drop = u.y + DECK_TOP + (u.type === 'ramp' ? STEP : 0) - protoDeckTopY(L2)
        return minTileDistXZ(t,u) < maxDropDashGlideReachM(Math.max(0,drop)) + 10
      }))) continue
      b.forbid.add(b.k(1, chx, chz))
      b.forbid.add(b.k(1, ch2x, ch2z))
      const gNodes = ringCoords.map(([rx, rz]) => b.addFlat(1, rx, rz, L2, 2, 'layer2Green'))
      b.linkFlat(gNodes[0], gNodes[1], dp)
      b.linkFlat(gNodes[0], gNodes[2], awayDir)
      b.linkFlat(gNodes[1], gNodes[3], awayDir)
      b.linkFlat(gNodes[2], gNodes[3], dp)
      b.reserveBowlCorner(1, vx, vz)
      greenIslandNodes.push(...gNodes)
      const gc = cornerWorld(1, vx, vz)
      greenBowl = { x: gc.x, z: gc.z, top: protoDeckTopY(L2), deckLevel: L2 }

      // Closed pier edges: shore edge at +10 m, island near edge at 118 m -> 108 m channel.
      // LAB-82c: the guaranteed crossing is a sparse organic meandering scatter of SMALL pads, indistinguishable from the
      // ambient field: diameters 3-7 m (occasional 8-9 m), sparse 8-14 m edge-to-edge hops (players can double jump + dash
      // while carrying, ~18-20 m), lateral wander, plus small flanking pads (2-6 m). Walkability (BFS hop <= 15 m) is
      // enforced by construction and re-checked by BFS in verify-vertical-proto.ts.
      lilypadChannelM = 2 * CELL - 2 * PIER_HALF
      const sc = cellCenter(1, shore.gx, shore.gz)
      const perp: Dir = dp // lateral direction toward the second channel cell / second near island tile
      type Pad = { a: number; u: number; d: number }
      const padsL: Pad[] = []
      // keep every pad clear of all tile footprints in plan (piers of lower tiles rise through the water too)
      const tileBoxesAll = b.toPlaced().flatMap(t => tileWalkBoxes(t))
      const clearOfTiles = (a: number, u: number, d: number) => {
        const px = sc.x + DX[awayDir] * (PIER_HALF + a) + DX[dp] * u
        const pz = sc.z + DZ[awayDir] * (PIER_HALF + a) + DZ[dp] * u
        const rr = d / 2 + 1.0
        for (const bx of tileBoxesAll) {
          const cx = Math.max(bx.x0, Math.min(px, bx.x1)), cz = Math.max(bx.z0, Math.min(pz, bx.z1))
          if ((px - cx) ** 2 + (pz - cz) ** 2 < rr * rr) return false
        }
        return true
      }
      const sepOk = (a: number, u: number, d: number) => padsL.every(p => Math.hypot(p.a - a, p.u - u) >= (p.d + d) / 2 + 3.0)
      // reachable lateral band at channel coordinate a (0 = shore edge, 108 = island edge): shore face is 20 m wide
      // (u in [-10, 10] from the shore centre); island near face spans the two near island tiles.
      const uLo = -10, uHi = 74
      const margin = 1.5
      // walk from the shore: candidate pads chosen randomly ahead, within hop reach of the reachable set
      type Node = { a: number; u: number; r: number; src: number }
      const reach: Node[] = [{ a: 0, u: 0, r: 0, src: -1 }]
      const pathIdx: number[] = []
      let guard = 0
      const snakePhase = rand() * Math.PI * 2
      const snakeAmp = 16 + rand() * 8
      const snakeFreq = 1.0 + rand() * 0.8
      while (guard++ < 60) {
        // reached island?
        if (reach.some(n => 108 - n.a - n.r <= 14.0 && n.a + n.r < 108 + 0.01)) break
        let placed = false
        for (let tries = 0; tries < 80 && !placed; tries++) {
          const d = rand() < 0.12 ? 8 + rand() * 1 : 3 + rand() * 4
          const r = d / 2
          const from = reach[Math.floor(rand() * reach.length)]
          const hop = 8.0 + rand() * 6.0
          const stepA = from.r + hop + r
          const a = from.a + stepA * (0.75 + rand() * 0.35)
          if (a - r < 1.0) continue
          const t = Math.min(1, Math.max(0, a / 108))
          const target = 32 + snakeAmp * Math.sin(snakePhase + t * Math.PI * snakeFreq) * Math.sin(Math.PI * t) + (rand() - 0.5) * 10
          let u = from.u + (target - from.u) * (0.35 + rand() * 0.5) + (rand() - 0.5) * 8
          const lo = (a < 22 ? uLo : uLo - 22) + r + margin
          const hi = (a > 86 ? uHi : uHi + 22) - r - margin
          if (lo > hi) continue
          u = Math.min(hi, Math.max(lo, u))
          // connectivity: edge gap from 'from' must be <= 7.0 (margin under 7.5)
          const gap = Math.hypot(a - from.a, u - from.u) - r - from.r
          if (gap > 14.0 || gap < 7.0) continue
          if (108 - a - r < -0.01) continue
          if (!sepOk(a, u, d) || !clearOfTiles(a, u, d)) continue
          padsL.push({ a, u, d })
          reach.push({ a, u, r, src: padsL.length - 1 })
          pathIdx.push(padsL.length - 1)
          placed = true
        }
        if (!placed) break
      }
      const pathOk = reach.some(n => 108 - n.a - n.r <= 14.0 && n.a + n.r < 108 + 0.01)
      if (!pathOk) return null
      // flanking / branching scatter around the channel
      const flankTarget = 10 + Math.floor(rand() * 6)
      let flank = 0
      for (let tries = 0; tries < 400 && flank < flankTarget; tries++) {
        const d = rand() < 0.6 ? 2 + rand() * 3 : 5 + rand() * 2.5
        const r = d / 2
        const a = -6 + rand() * 120
        const u = -44 + rand() * 150
        if (a - r < -14 || a + r > 122) continue
        if (!sepOk(a, u, d) || !clearOfTiles(a, u, d)) continue
        padsL.push({ a, u, d })
        flank++
      }
      lilypads = padsL.map(p => ({
        x: r3(sc.x + DX[awayDir] * (PIER_HALF + p.a) + DX[perp] * p.u),
        z: r3(sc.z + DZ[awayDir] * (PIER_HALF + p.a) + DZ[perp] * p.u),
        diameter: r3(p.d),
        yaw: Math.floor(rand() * 360),
        yOffset: 0.0,
      }))
      lilyShore = { x: sc.x + DX[awayDir] * PIER_HALF, z: sc.z + DZ[awayDir] * PIER_HALF, ux: DX[perp], uz: DZ[perp], ax: DX[awayDir], az: DZ[awayDir] }
      break outerGreen
    }
  }
  if (!greenBowl || !lilypads) return null
  // Keep later piers and arms clear of the guaranteed water crossing.
  {
    for (const pad of lilypads!) for (const lat of [0, 1] as const) {
      const x = Math.floor((pad.x - MAZE_ORIGIN) / CELL - lat / 2)
      const z = Math.floor((pad.z - MAZE_ORIGIN) / CELL - lat / 2)
      for (let i = x-1; i <= x+1; i++) for (let j = z-1; j <= z+1; j++) {
        const c = cellCenter(lat,i,j)
        const dx = Math.abs(c.x-pad.x), dz = Math.abs(c.z-pad.z)
        const margin = pad.diameter/2 + 1
        if (Math.max(dx,dz) < HALF_CELL+margin && Math.min(dx,dz) < PIER_HALF+margin)
          b.forbid.add(b.k(lat,i,j))
      }
    }
  }
  // ── 6. DESCENT L2 (F4, lat=1) → L3 (F2, lat=0) via 2 ramps + CLOSED 2x2 landing ring + transition-b ──
  // LAB-87: enumerate and pick the descent whose Level 3 seed lands closest to the Level 1 tower centre (turn back inward).
  let l3Seed: CellNode | null = null
  const nearGreenOrThrow = (gx: number, gz: number) => {
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as Array<[number, number]>) {
      if (b.get(0, gx + ox, gz + oz)?.tag === "blueThrow") return true
    }
    return false
  }
  {
    type D23 = { start: CellNode; d1: Dir; d2: Dir; dp: Dir; r1: [number, number]; m: [number, number]; r2: [number, number]; ring: Array<[number, number]>; tb: { mx: number; mz: number; r: Dir }; next: [number, number]; score: number }
    const cands: D23[] = []
    for (const start of l2BlueNodes) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const mx = r1x + DX[d1], mz = r1z + DZ[d1]
        if (!b.isFree(1, r1x, r1z) || !b.isFree(1, mx, mz)) continue
        if (nearGreenOrThrow(r1x, r1z) || nearGreenOrThrow(mx, mz)) continue
        for (const d2 of [d1, rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const r2x = mx + DX[d2], r2z = mz + DZ[d2]
          const s0x = r2x + DX[d2], s0z = r2z + DZ[d2]
          if (!b.isFree(1, r2x, r2z) || !b.isFree(1, s0x, s0z)) continue
          if (nearGreenOrThrow(r2x, r2z) || nearGreenOrThrow(s0x, s0z)) continue
          for (const dp of [rotDir(d2, 1), rotDir(d2, 3)] as Dir[]) {
            const ring: Array<[number, number]> = [
              [s0x, s0z],
              [s0x + DX[d2], s0z + DZ[d2]],
              [s0x + DX[dp], s0z + DZ[dp]],
              [s0x + DX[d2] + DX[dp], s0z + DZ[d2] + DZ[dp]],
            ]
            if (!ring.every(([rx, rz]) => b.isFree(1, rx, rz) && !nearGreenOrThrow(rx, rz))) continue
            const tbCands = [
              ...mainTransBCandidatesForShiftedEdge(s0x, s0z, dp),
              ...mainTransBCandidatesForShiftedEdge(ring[1][0], ring[1][1], dp),
            ]
            for (const tb of tbCands) {
              if (!b.isFree(0, tb.mx, tb.mz)) continue
              const mNextX = tb.mx + DX[OPP[tb.r]], mNextZ = tb.mz + DZ[OPP[tb.r]]
              if (!b.isFree(0, mNextX, mNextZ)) continue
              const cn = cellCenter(0, mNextX, mNextZ)
              const l2ns = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue")
              const l2cs = l2ns.map(n => cellCenter(1, n.gx, n.gz))
              const l2cx = l2cs.reduce((a, c) => a + c.x, 0) / l2cs.length, l2cz = l2cs.reduce((a, c) => a + c.z, 0) / l2cs.length
              const dist = Math.hypot(cn.x - l2cx, cn.z - l2cz) + 0.5 * Math.hypot(cn.x - l1Centre.x, cn.z - l1Centre.z)
              // prefer Level 3 seeds that sit in plan next to (under) Level 2 tiles
              let under2 = 0
              for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as Array<[number, number]>) { const o = b.get(1, mNextX + ox, mNextZ + oz); if (o && o.level >= L2) under2++ }
              void under2
              // room for Level 3 to grow out of its seed: orthogonal neighbours free on lat=0 and not occupied by this descent
              const planned = new Set<string>([r1x + "," + r1z, mx + "," + mz, r2x + "," + r2z, tb.mx + "," + tb.mz])
              const plannedS = new Set<string>([r1x + "," + r1z, mx + "," + mz, r2x + "," + r2z, ...ring.map(([x, z]) => x + "," + z)])
              const plannedCross = (x: number, z: number) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([ox, oz]) => plannedS.has((x + ox) + "," + (z + oz)))
              let room = 0
              for (const d of ALL_DIRS) {
                const x = mNextX + DX[d], z = mNextZ + DZ[d]
                if (planned.has(x + "," + z)) continue
                if (plannedCross(x, z)) continue
                if (b.isFree(0, x, z) && b.cellCrossOk(0, x, z, L3)) room++
              }
              const returnPenalty = Math.max(0, Math.hypot(cn.x - greenBowl.x, cn.z - greenBowl.z) - 280) / 40
              const distL1 = Math.hypot(cn.x - l1Centre.x, cn.z - l1Centre.z) / CELL
              cands.push({ start, d1, d2, dp, r1: [r1x, r1z], m: [mx, mz], r2: [r2x, r2z], ring, tb, next: [mNextX, mNextZ], score: distL1 * 1.3 + (dist / CELL) * 0.6 + returnPenalty + rand() * 0.6 + (room === 0 ? 50 : 0) - Math.min(room, 2) * 0.3 - under2 * 3.0 })
            }
          }
        }
      }
    }
    if (cands.length) {
      cands.sort((a, c) => a.score - c.score)
      // Roll back a failed descent locally instead of regenerating the entire city.
      for (const c of cands.slice(0, 16)) {
        const before = new Map(b.nodes)
        const { start, d1, d2, dp, ring, tb } = c
        start.open.add(d1)
        b.addRamp(1, c.r1[0], c.r1[1], L2 - 1, OPP[d1], 1, "desc23")
        const mid = b.addFlat(1, c.m[0], c.m[1], L2 - 1, 1, "desc23")
        mid.open.add(OPP[d1]); mid.open.add(d2)
        b.addRamp(1, c.r2[0], c.r2[1], L3, OPP[d2], 1, "desc23")
        const rn = ring.map(([rx, rz]) => b.addFlat(1, rx, rz, L3, 1, "desc23"))
        rn[0].open.add(OPP[d2])
        b.linkFlat(rn[0], rn[1], d2)
        b.linkFlat(rn[2], rn[3], d2)
        b.linkFlat(rn[0], rn[2], dp)
        b.linkFlat(rn[1], rn[3], dp)
        b.addTransB(tb.mx, tb.mz, L3, tb.r, 1, "desc23")
        l3Seed = b.addFlat(0, c.next[0], c.next[1], L3, 1, "layer3")
        l3Seed.open.add(tb.r)
        if (!recipe && b.layoutCrossOk()) break
        if (b.layoutCrossOk()) {
          b.growRings(0, L3, 1, "layer3", 4, rand, false)
          if (b.framedCorners(0, L3, 'layer3').length) break
        }
        start.open.delete(d1)
        b.nodes = before
        l3Seed = null
      }
    }
  }
  if (!l3Seed) return null
  // ── 7. LEVEL 3 (GREEN ORB LAYER — Main lat=0, F2, densely intertwined under Level 2 & Level 1) ──
  const l3Target = Math.max(l3CoreTarget + 6, 28)
  const l2CentreAll = (() => {
    const ns = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === 'layer2Blue')
    const cs = ns.map(n => cellCenter(1, n.gx, n.gz))
    return { x: cs.reduce((a, c) => a + c.x, 0) / cs.length, z: cs.reduce((a, c) => a + c.z, 0) / cs.length }
  })()
  const coreCentre = { x: l1Centre.x * 0.55 + l2CentreAll.x * 0.45, z: l1Centre.z * 0.55 + l2CentreAll.z * 0.45 }
  let l3Nodes = b.growRings(0, L3, 1, 'layer3', Math.ceil(l3Target * 0.6), rand, true, undefined, undefined, { attract: coreCentre, attractW: 10.0, overlayW: 10.0, jitter: 0.9 })
  l3Nodes = b.growRings(0, L3, 1, 'layer3', l3Target, rand, true, undefined, undefined, { attract: l2CentreAll, attractW: 8.5, overlayW: 9.0, jitter: 1.1 })
  // Keep pulling Level 3 densely under Level 2 and around Layer 1 (no outward vista sprawl).
  {
    const nearCore = () => [...b.nodes.values()].filter(n => n.lat === 0 && n.tag === 'layer3' && n.kind === 'flat')
      .filter(n => b.overlayScore(0, n.gx, n.gz, L3) >= 4).length
    let cnt = l3Nodes.length
    for (let k = 0; k < 6 && nearCore() < 12; k++) {
      const before = cnt
      l3Nodes = b.growRings(0, L3, 1, 'layer3', cnt + 2, rand, true, undefined, undefined, { attract: coreCentre, attractW: 12.0, overlayW: 11.0, jitter: 0.6 })
      cnt = l3Nodes.length
      if (cnt === before) break
    }
  }
  l3Nodes = [...b.nodes.values()].filter(n => n.lat === 0 && n.tag === 'layer3' && n.kind === 'flat')
  if (l3Nodes.length < 20) return null
  // Place Green orb on a Level 3 high walk, one floor below the crossing
  const l3EntryC = cellCenter(0, l3Seed.gx, l3Seed.gz)
  const l3ByDist = [...l3Nodes].sort((a, c) => {
    const ca = cellCenter(0, a.gx, a.gz), cc = cellCenter(0, c.gx, c.gz)
    return Math.hypot(cc.x - l3EntryC.x, cc.z - l3EntryC.z) - Math.hypot(ca.x - l3EntryC.x, ca.z - l3EntryC.z)
  })
  const hops = walkingDistances(b, l3Seed)
  if (recipe) {
    const cost = (n: CellNode) => Math.abs((hops.get(n) ?? 999) - recipe.green.card.greenHops)
    l3ByDist.sort((a, c) => cost(a) - cost(c))
  }
  const walk = recipe ? highWalk(b, l3ByDist.filter(n => hops.has(n)), rand) : undefined
  if (recipe && !walk) return null
  // Preserve the route to the actual foot of the pickup ramp when carving.
  const greenOrbTile = walk?.base ?? l3ByDist[Math.floor(rand() * Math.min(4, l3ByDist.length))]
  const greenPickup = walk?.top ?? greenOrbTile
  const greenOrbC = cellCenter(0, greenPickup.gx, greenPickup.gz)
  const greenOrb: OrbSpot = { x: greenOrbC.x, z: greenOrbC.z, deck: protoDeckTopY(greenPickup.level), deckLevel: greenPickup.level }

  // Two ramps and a landing lead to the finish, preferring a lat=1 undercroft directly beneath L3 (or scored lat=0 under L2).
  let whiteBowl: BowlSpot | null = null
  {
    type D30Lat1 = {
      start: CellNode; d1: Dir; dSide?: Dir; d2: Dir; side: Dir
      r1: [number, number]; m: [number, number]; m2?: [number, number]; r2: [number, number]; t: [number, number]
      ring: Array<[number, number]>; vx: number; vz: number; pair: ReturnType<typeof transBShiftedPair>; score: number
    }
    const cands1: D30Lat1[] = []
    const pushLat1 = (start: CellNode, d1: Dir, dSide: Dir | undefined, d2: Dir, r1: [number, number], m: [number, number], m2: [number, number] | undefined, r2: [number, number], t: [number, number]) => {
      const pair = transBShiftedPair(t[0], t[1], d2)
      if (!b.isFree(1, pair.s1[0], pair.s1[1]) || !b.isFree(1, pair.s2[0], pair.s2[1])) return
      for (const side of [d2, OPP[d2]] as Dir[]) {
        const s3: [number, number] = [pair.s1[0] + DX[side], pair.s1[1] + DZ[side]]
        const s4: [number, number] = [pair.s2[0] + DX[side], pair.s2[1] + DZ[side]]
        const ring: Array<[number, number]> = [pair.s1, pair.s2, s3, s4]
        if (!b.isFree(1, s3[0], s3[1]) || !b.isFree(1, s4[0], s4[1])) continue
        const vx = Math.max(...ring.map(p => p[0])), vz = Math.max(...ring.map(p => p[1]))
        if (!b.isBowlCornerClear(1, vx, vz)) continue
        const ov = ring.reduce((acc, [rx, rz]) => acc + b.overlayScore(1, rx, rz, finishFloor), 0)
        const wc = cornerWorld(1, vx, vz)
        const dist = Math.hypot(wc.x - coreCentre.x, wc.z - coreCentre.z) / CELL
        cands1.push({ start, d1, dSide, d2, side, r1, m, m2, r2, t, ring, vx, vz, pair, score: ov * 4.0 - dist * 0.8 + rand() * 0.5 })
      }
    }
    for (const start of l3Nodes) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const mx = r1x + DX[d1], mz = r1z + DZ[d1]
        if (!b.isFree(0, r1x, r1z) || !b.isFree(0, mx, mz)) continue
        for (const d2 of [d1, rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const r2x = mx + DX[d2], r2z = mz + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          pushLat1(start, d1, undefined, d2, [r1x, r1z], [mx, mz], undefined, [r2x, r2z], [tx, tz])
        }
        // Folded U-turn back underneath L3!
        for (const dSide of [rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const m2x = mx + DX[dSide], m2z = mz + DZ[dSide]
          const d2 = OPP[d1]
          const r2x = m2x + DX[d2], r2z = m2z + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, m2x, m2z) || !b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          pushLat1(start, d1, dSide, d2, [r1x, r1z], [mx, mz], [m2x, m2z], [r2x, r2z], [tx, tz])
        }
      }
    }
    cands1.sort((a, c) => c.score - a.score)
    for (const c of cands1.filter(x => x.ring.some(([rx, rz]) => b.overlayScore(1, rx, rz, finishFloor) >= 2)).slice(0, 20)) {
      const before = new Map(b.nodes)
      c.start.open.add(c.d1)
      b.addRamp(0, c.r1[0], c.r1[1], L3 - 1, OPP[c.d1], 0, 'desc30')
      const mid = b.addFlat(0, c.m[0], c.m[1], L3 - 1, 0, 'desc30')
      if (c.dSide !== undefined && c.m2) {
        mid.open.add(OPP[c.d1]); mid.open.add(c.dSide)
        const mid2 = b.addFlat(0, c.m2[0], c.m2[1], L3 - 1, 0, 'desc30')
        mid2.open.add(OPP[c.dSide]); mid2.open.add(c.d2)
      } else {
        mid.open.add(OPP[c.d1]); mid.open.add(c.d2)
      }
      b.addRamp(0, c.r2[0], c.r2[1], finishFloor, OPP[c.d2], 0, 'desc30')
      b.addTransB(c.t[0], c.t[1], finishFloor, c.d2, 0, 'desc30')
      const f = c.ring.map(([a, g]) => b.addFlat(1, a, g, finishFloor, 0, 'finish'))
      b.linkFlat(f[0], f[1], c.pair.d1)
      b.linkFlat(f[2], f[3], c.pair.d1)
      b.linkFlat(f[0], f[2], c.side)
      b.linkFlat(f[1], f[3], c.side)
      if (b.layoutCrossOk()) {
        b.reserveBowlCorner(1, c.vx, c.vz)
        whiteBowl = { ...cornerWorld(1, c.vx, c.vz), top: protoDeckTopY(finishFloor), deckLevel: finishFloor }
        break
      }
      c.start.open.delete(c.d1)
      b.nodes = before
    }
  }
  // Fallback: lat=0 finish ring scored by overlay under L2 and proximity to the stacked core
  if (!whiteBowl) {
    type D30Lat0 = {
      start: CellNode; d1: Dir; d: Dir; side: Dir
      r1: [number, number]; m: [number, number]; r2: [number, number]
      ring: Array<[number, number]>; vx: number; vz: number; score: number
    }
    const cands0: D30Lat0[] = []
    for (const start of l3Nodes) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const mx = r1x + DX[d1], mz = r1z + DZ[d1]
        if (!b.isFree(0, r1x, r1z) || !b.isFree(0, mx, mz)) continue
        for (const d of [d1, rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const rx = mx + DX[d], rz = mz + DZ[d]
          if (!b.isFree(0, rx, rz)) continue
          const x = rx + DX[d], z = rz + DZ[d]
          for (const side of [rotDir(d, 1), rotDir(d, 3)] as Dir[]) {
            const ring: Array<[number, number]> = [[x, z], [x + DX[d], z + DZ[d]], [x + DX[side], z + DZ[side]], [x + DX[d] + DX[side], z + DZ[d] + DZ[side]]]
            if (!ring.every(([a, g]) => b.isFree(0, a, g))) continue
            const vx = Math.max(...ring.map(p => p[0])), vz = Math.max(...ring.map(p => p[1]))
            if (!b.isBowlCornerClear(0, vx, vz)) continue
            const ov = ring.reduce((acc, [a, g]) => acc + b.overlayScore(0, a, g, finishFloor), 0)
            const wc = cornerWorld(0, vx, vz)
            const dist = Math.hypot(wc.x - coreCentre.x, wc.z - coreCentre.z) / CELL
            cands0.push({ start, d1, d, side, r1: [r1x, r1z], m: [mx, mz], r2: [rx, rz], ring, vx, vz, score: ov * 2.5 - dist * 0.8 + rand() * 0.6 })
          }
        }
      }
    }
    cands0.sort((a, c) => c.score - a.score)
    for (const c of cands0.slice(0, 12)) {
      const before = new Map(b.nodes)
      c.start.open.add(c.d1)
      b.addRamp(0, c.r1[0], c.r1[1], L3 - 1, OPP[c.d1], 0, 'desc30')
      const mid = b.addFlat(0, c.m[0], c.m[1], L3 - 1, 0, 'desc30')
      mid.open.add(OPP[c.d1]); mid.open.add(c.d)
      b.addRamp(0, c.r2[0], c.r2[1], finishFloor, OPP[c.d], 0, 'desc30')
      const f = c.ring.map(([a, g]) => b.addFlat(0, a, g, finishFloor, 0, 'finish'))
      f[0].open.add(OPP[c.d])
      b.linkFlat(f[0], f[1], c.d); b.linkFlat(f[2], f[3], c.d)
      b.linkFlat(f[0], f[2], c.side); b.linkFlat(f[1], f[3], c.side)
      if (b.layoutCrossOk()) {
        b.reserveBowlCorner(0, c.vx, c.vz)
        whiteBowl = { ...cornerWorld(0, c.vx, c.vz), top: protoDeckTopY(finishFloor), deckLevel: finishFloor }
        break
      }
      c.start.open.delete(c.d1)
      b.nodes = before
    }
  }
  if (!whiteBowl) {
    // Final fallback: accept any valid lat=0 or lat=1 finish ring
    for (const start of shuffled(l3Nodes, rand)) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const mx = r1x + DX[d1], mz = r1z + DZ[d1]
        if (!b.isFree(0, r1x, r1z) || !b.isFree(0, mx, mz)) continue
        for (const d2 of [d1, rotDir(d1, 1), rotDir(d1, 3)] as Dir[]) {
          const r2x = mx + DX[d2], r2z = mz + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          const pair = transBShiftedPair(tx, tz, d2)
          if (!b.isFree(1, pair.s1[0], pair.s1[1]) || !b.isFree(1, pair.s2[0], pair.s2[1])) continue
          for (const side of [d2, OPP[d2]] as Dir[]) {
            const s3: [number, number] = [pair.s1[0] + DX[side], pair.s1[1] + DZ[side]]
            const s4: [number, number] = [pair.s2[0] + DX[side], pair.s2[1] + DZ[side]]
            const ring: Array<[number, number]> = [pair.s1, pair.s2, s3, s4]
            if (!b.isFree(1, s3[0], s3[1]) || !b.isFree(1, s4[0], s4[1])) continue
            const vx = Math.max(...ring.map(p => p[0])), vz = Math.max(...ring.map(p => p[1]))
            if (!b.isBowlCornerClear(1, vx, vz)) continue
            const before = new Map(b.nodes)
            start.open.add(d1)
            b.addRamp(0, r1x, r1z, L3 - 1, OPP[d1], 0, 'desc30')
            const mid = b.addFlat(0, mx, mz, L3 - 1, 0, 'desc30')
            mid.open.add(OPP[d1]); mid.open.add(d2)
            b.addRamp(0, r2x, r2z, finishFloor, OPP[d2], 0, 'desc30')
            b.addTransB(tx, tz, finishFloor, d2, 0, 'desc30')
            const f = ring.map(([a, g]) => b.addFlat(1, a, g, finishFloor, 0, 'finish'))
            b.linkFlat(f[0], f[1], pair.d1); b.linkFlat(f[2], f[3], pair.d1)
            b.linkFlat(f[0], f[2], side); b.linkFlat(f[1], f[3], side)
            if (b.layoutCrossOk()) {
              b.reserveBowlCorner(1, vx, vz)
              whiteBowl = { ...cornerWorld(1, vx, vz), top: protoDeckTopY(finishFloor), deckLevel: finishFloor }
              break
            }
            start.open.delete(d1); b.nodes = before
          }
          if (whiteBowl) break
        }
        if (whiteBowl) break
      }
      if (whiteBowl) break
    }
  }
  if (!whiteBowl) return null
  // Join the pickup route first. All additions must pass the same island,
  // pool, pad and clearance checks as the original descents below.
  const alternateDescents: number[] = []
  if (recipe) {
    const branchRng = makeRng(seed ^ (attempt*8191) ^ 0x5187)
    if (alternateDescent(b,'desc23',branchRng,greenPickup,L3)) alternateDescents.push(2)
    if (alternateDescent(b,'desc12',branchRng,greenPickup,L1)) alternateDescents.unshift(1)
    if (alternateDescent(b,'desc30',branchRng,greenPickup,L3)) alternateDescents.push(3)
  }
  const cistern = recipe && CONFIG.cisterns.enabled && CONFIG.cisterns.count > 0 ? carveCistern(b, l3Seed, greenOrbTile, recipe.cistern,
    makeRng(seed ^ 0x713b), [magentaBowl, blueBowl, greenBowl, whiteBowl, ...lilypads!]) : undefined

  // ── 9. FINAL INVARIANT & METRIC VERIFICATION ──
  if (!b.layoutCrossOk()) return null
  const tiles = b.toPlaced()
  if (crossLatticeConflicts(tiles).length) return null
  const layerCounts = {
    layer1: [...b.nodes.values()].filter(n => n.tag === 'layer1').length,
    layer2Blue: [...b.nodes.values()].filter(n => n.tag === 'layer2Blue').length,
    layer2Throw: [...b.nodes.values()].filter(n => n.tag === 'blueThrow').length,
    layer2Green: [...b.nodes.values()].filter(n => n.tag === 'layer2Green').length,
    layer3: [...b.nodes.values()].filter(n => n.tag === 'layer3').length,
    finish: [...b.nodes.values()].filter(n => n.tag === 'finish').length,
  }
  const l2Total = layerCounts.layer2Blue + layerCounts.layer2Throw
  const l1Total = layerCounts.layer1
  if (!(l1Total >= 4 && l2Total >= 14 && layerCounts.layer3 >= 20)) return null

  // Verify the crossing again after adding the lower routes.
  const greenDeck = protoDeckTopY(L2)
  const isGreen = (p: Placed) => p.lat === 1 && greenIslandNodes.some(g => g.gx === p.x && g.gz === p.z)
  const greenPlaced = tiles.filter(p => isGreen(p) && Math.abs(p.y - protoTileY(L2)) < 0.1)
  if (greenPlaced.length !== 4) return null
  const greenSources = tiles.filter(p => {
    if (isGreen(p)) return false
    const topY = p.y + DECK_TOP + (p.type === 'ramp' && !p.kind ? STEP : 0)
    return topY >= greenDeck - 0.05
  })
  let greenMinClearanceFromUpperM = Infinity
  let greenMinGlideMarginM = Infinity
  let greenMinClearanceFromL8M = Infinity
  let greenMinClearanceFromL9M = Infinity
  for (const gp of greenPlaced) {
    for (const up of greenSources) {
      const d = minTileDistXZ(gp, up)
      const topY = up.y + DECK_TOP + (up.type === 'ramp' && !up.kind ? STEP : 0)
      const drop = Math.max(0, topY - greenDeck)
      const margin = d - maxDropDashGlideReachM(drop)
      if (d < greenMinClearanceFromUpperM) greenMinClearanceFromUpperM = d
      if (margin < greenMinGlideMarginM) greenMinGlideMarginM = margin
      if (Math.abs(topY - protoDeckTopY(L1)) < 0.05) { if (d < greenMinClearanceFromL8M) greenMinClearanceFromL8M = d }
      else if (topY > protoDeckTopY(L1) + 0.05 && d < greenMinClearanceFromL9M) greenMinClearanceFromL9M = d
    }
  }
  if (greenMinGlideMarginM < 10.0) return null
  // After seating Green, the pads descend. Leave a glide back to a dry
  // mainland landing, with a conservative allowance for aiming and takeoff.
  const returnDecks = tiles.filter(t => t.tier === 1 && !t.kind && t.type !== 'ramp' && t.y === protoTileY(L3))
  if (!greenPlaced.some(g => returnDecks.some(t =>
    minTileDistXZ(g,t) + 32 < maxDropDashGlideReachM(g.y-t.y)))) return null

  // Re-verify Blue throw L-cluster gap against ALL tiles at or above F4
  const throwPlaced = tiles.filter(p => !p.lat && blueThrowNodes.some(n => n.gx === p.x && n.gz === p.z))
  if (throwPlaced.length !== 4) return null
  let finalThrowGap = Infinity
  for (const tp of throwPlaced) {
    for (const other of tiles) {
      if (throwPlaced.includes(other) || other.y < protoTileY(L2) - 1.5) continue
      const d = minTileDistXZ(tp, other)
      if (d < finalThrowGap) finalThrowGap = d
    }
  }
  if (finalThrowGap < 16.8 || finalThrowGap > 17.1) return null

  // Verify ZERO unmatched open arms except the intentional open ends (no ledges / caps anywhere).
  let unmatchedOpenArms = 0
  for (const n of b.nodes.values()) {
    if (n.kind !== 'flat') continue
    for (const d of n.open) {
      const nb = b.get(n.lat, n.gx + DX[d], n.gz + DZ[d])
      if (!nb || !nb.open.has(OPP[d])) unmatchedOpenArms++
    }
  }
  // ZERO open ends anywhere: closed Blue throw ring, closed F4 shore edge and closed Green ring.
  if (unmatchedOpenArms !== 0) return null

  // Count opposite-lattice vertical overlay pairs
  let verticalOverlayPairs = 0
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const a = tiles[i], c = tiles[j]
      if ((a.lat ? 1 : 0) === (c.lat ? 1 : 0)) continue
      if (Math.abs(a.y - c.y) < STEP * 1.5) continue
      const ca = cellCenter(a.lat ? 1 : 0, a.x, a.z)
      const cc = cellCenter(c.lat ? 1 : 0, c.x, c.z)
      if (Math.hypot(ca.x - cc.x, ca.z - cc.z) <= CELL * 0.85) verticalOverlayPairs++
    }
  }
  if (verticalOverlayPairs < 14) return null
  // Require real Layer 2 deck overlap directly beneath Layer 1 (no more adjacent-only 0% underlap).
  {
    const l1Boxes = tiles.filter(t => Math.round((t.y - MIN_Y) / STEP) >= L1).flatMap(tileWalkBoxes)
    const l2Tiles = tiles.filter(t => Math.round((t.y - MIN_Y) / STEP) === L2)
    let l2UnderL1 = 0
    for (const t of l2Tiles) {
      if (tileWalkBoxes(t).some(a => l1Boxes.some(c => a.x0 < c.x1 - 0.01 && c.x0 < a.x1 - 0.01 && a.z0 < c.z1 - 0.01 && c.z0 < a.z1 - 0.01))) l2UnderL1++
    }
    if (l2UnderL1 < 3) return null
  }

  // Lily pads are planned before the lower layers exist, so re-check them against every final tile footprint;
  // reject the attempt if any guaranteed/flanking pad sits on a pier (including lower-layer piers rising through the water).
  {
    const finalBoxes = tiles.flatMap(t => tileWalkBoxes(t))
    for (const q of lilypads) {
      const rr = q.diameter / 2 + 1.0
      for (const bx of finalBoxes) {
        const cx = Math.max(bx.x0, Math.min(q.x, bx.x1)), cz = Math.max(bx.z0, Math.min(q.z, bx.z1))
        if ((q.x - cx) ** 2 + (q.z - cz) ** 2 < rr * rr) return null
      }
    }
  }

  // Water-stage bounds verification (0..3)
  if (!(magentaBowl.top > sw0 + BOWL_DRY_CLEARANCE && magentaOrb.deck > sw0 + WAVE_CREST)) return null
  if (!(blueBowl.top < sw0 && blueBowl.top > sw1 + BOWL_DRY_CLEARANCE)) return null
  if (!(greenBowl.deckLevel === L2 && greenBowl.top < sw0 && greenBowl.top > sw1 + BOWL_DRY_CLEARANCE)) return null
  if (!(blueOrb.deck < sw0 && blueOrb.deck > sw1 + WAVE_CREST)) return null
  if (!(greenOrb.deck < sw1 && greenOrb.deck > sw2 + WAVE_CREST)) return null
  if (!(whiteBowl.top < sw2 && whiteBowl.top > sw3 + BOWL_DRY_CLEARANCE)) return null

  // Max lilypad hop: true BFS (minimax) worst edge-to-edge hop on the best route from the Level 2 shore edge
  // segment to the Green island near edge segment, in the lilyShore local frame (same check as verify-vertical-proto.ts).
  let lilypadMaxHopM = 0
  let lilypadMinDiaM = Infinity
  let lilypadMaxDiaM = 0
  {
    const sh = lilyShore!
    const pads = lilypads.map(q => ({ a: (q.x - sh.x) * sh.ax + (q.z - sh.z) * sh.az, u: (q.x - sh.x) * sh.ux + (q.z - sh.z) * sh.uz, r: q.diameter / 2 }))
    const segDist = (q: { a: number; u: number }, a0: number, u0: number, u1: number) => Math.hypot(q.a - a0, q.u - Math.min(u1, Math.max(u0, q.u)))
    const n = pads.length
    const best = pads.map(q => Math.max(0, segDist(q, 0, -10, 10) - q.r))
    let changed = true
    while (changed) {
      changed = false
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i === j) continue
        const gap = Math.max(0, Math.hypot(pads[i].a - pads[j].a, pads[i].u - pads[j].u) - pads[i].r - pads[j].r)
        const cand = Math.max(best[i], gap)
        if (cand < best[j] - 1e-9) { best[j] = cand; changed = true }
      }
    }
    let res = Infinity
    for (let j = 0; j < n; j++) res = Math.min(res, Math.max(best[j], Math.max(0, segDist(pads[j], 108, -10, 74) - pads[j].r)))
    lilypadMaxHopM = Number.isFinite(res) ? res : 0
    for (const p of lilypads) { lilypadMinDiaM = Math.min(lilypadMinDiaM, p.diameter); lilypadMaxDiaM = Math.max(lilypadMaxDiaM, p.diameter) }
  }
  const courts: Court[] = []
  if (recipe) {
    for (const [entry, stage] of [[l2SeedA, recipe.yellow], [l3Seed, recipe.green]] as const) {
      const dist = walkingDistances(b, entry)
      const candidates: Court[] = []
      for (const {vx, vz} of b.framedCorners(entry.lat, entry.level, entry.tag)) {
        const c = cornerWorld(entry.lat, vx, vz)
        if (cistern?.cells.some(p => Math.abs(p.x-c.x)<44 && Math.abs(p.z-c.z)<44)) continue
        if ([magentaBowl, blueBowl, greenBowl, whiteBowl, ...courts].some(p =>
          Math.abs(p.x - c.x) < 44 && Math.abs(p.z - c.z) < 44)) continue
        if (lilypads.some(p => Math.max(Math.abs(p.x-c.x), Math.abs(p.z-c.z)) < 23+p.diameter/2)) continue
        const ring = [[-1,-1],[0,-1],[0,0],[-1,0]].map(([dx,dz]) => b.get(entry.lat, vx+dx, vz+dz)!)
        if (!ring.every((n,i) => dist.has(n) && n.open.has([E,N,W,S][i] as Dir))) continue
        const approachM = Math.min(...ring.map(n => dist.get(n)!)) * CELL + Math.hypot(HALF_CELL, HALF_CELL)
        if (approachM > 180) continue
        candidates.push({ ...c, layer: stage.layer, top: protoDeckTopY(entry.level), reward: stage.reward, approachM })
      }
      if (!candidates.length) return null
      const choices = shuffled(candidates, makeRng(seed * 131 + stage.layer))
      choices.sort((a,c) => a.approachM - c.approachM)
      courts.push(choices[0])
    }
  }
  if (cistern && !cisternIsClear(cistern.openings, protoDeckTopY(L3), tiles,
    [magentaBowl, blueBowl, greenBowl, whiteBowl, ...courts])) return null
  const primary = cistern && carvedPool(cistern.cells, l3Seed.lat, L3, protoDeckTopY(L3), tiles)
  if (cistern && !primary) return null
  const ramps = tiles.filter(t => t.type === 'ramp').length

  return {
    seed,
    ...(recipe ? { recipe, courts, cistern, pools: primary ? [primary] : [] } : {}),
    attempt,
    tiles,
    ramps,
    spawn: { x: spawnC.x, y: magentaOrb.deck + 1.5, z: spawnC.z },
    bowls: { magenta: magentaBowl, blue: blueBowl, green: greenBowl, white: whiteBowl },
    orbs: { magenta: magentaOrb, blue: blueOrb, green: greenOrb },
    lilypads,
    lilyShore: lilyShore!,
    stageWaters,
    metrics: {
      layerCounts,
      ...(recipe ? {alternateDescents} : {}),
      greenMinClearanceFromUpperM: r3(greenMinClearanceFromUpperM),
      greenMinGlideMarginM: r3(greenMinGlideMarginM),
      greenMinClearanceFromL8M: r3(greenMinClearanceFromL8M),
      greenMinClearanceFromL9M: r3(greenMinClearanceFromL9M),
      blueThrowGapM: r3(finalThrowGap),
      blueThrowStepUpM: 0,
      verticalOverlayPairs,
      lilypadChannelM,
      lilypadMaxHopM: r3(lilypadMaxHopM),
      lilypadMinDiaM: r3(lilypadMinDiaM),
      lilypadMaxDiaM: r3(lilypadMaxDiaM),
      ambientLilypadField: true,
      unmatchedOpenArms,
    },
  }
}

export function generateVerticalPrototype(seed: number): VerticalPrototypePlan {
  for (let attempt = 0; attempt < 120; attempt++) {
    const plan = tryBuild(seed, attempt)
    if (plan) return plan
  }
  throw new Error(`[PrototypeGen] failed to generate valid vertical 3-orb layout for seed ${seed}`)
}

/** Fraction of the Level 3 walking surface covered by upper walkways.
 * Rectangles inside a tile have disjoint interiors. The same lattice
 * never reuses cells, so only the opposite grid contributes coverage.
 * Excludes standalone landmarks, lily pads and arch ornament. */
export function layerThreeCover(tiles: Placed[]): number {
  const upper = tiles.filter(t => (t.tier ?? 0) > 1).flatMap(tileWalkBoxes)
  let area = 0, covered = 0
  for (const t of tiles) {
    if (t.tier !== 1) continue
    for (const b of tileWalkBoxes(t)) {
      area += (b.x1 - b.x0) * (b.z1 - b.z0)
      for (const u of upper) {
        const w = Math.min(b.x1,u.x1) - Math.max(b.x0,u.x0)
        const h = Math.min(b.z1,u.z1) - Math.max(b.z0,u.z0)
        if (w > 0 && h > 0) covered += w*h
      }
    }
  }
  return area ? covered / area : 0
}

/** Both modes enforce the same tutorial and destination rules. */
export function generateExpedition(seed: number): VerticalPrototypePlan {
  const recipe = expedition(seed)
  // Rank only complete, validated plans. Keep retries deterministic and bounded.
  let best: VerticalPrototypePlan | undefined
  let bestScore = -Infinity
  let valid = 0
  for (let attempt = 0; attempt < 120; attempt++) {
    const plan = tryBuild(seed, attempt, recipe)
    if (!plan) continue
    const links = plan.metrics.alternateDescents ?? []
    // Reward optional routes without trading away the stacked core.
    const ov = (a: WalkBox, c: WalkBox) => a.x0 < c.x1 - 0.01 && c.x0 < a.x1 - 0.01 && a.z0 < c.z1 - 0.01 && c.z0 < a.z1 - 0.01
    const fl = (t: Placed) => Math.round((t.y - MIN_Y) / STEP)
    const l1T = plan.tiles.filter(t => fl(t) >= 6), l2T = plan.tiles.filter(t => fl(t) === 4)
    const l3T = plan.tiles.filter(t => fl(t) === 2), l4T = plan.tiles.filter(t => fl(t) === 0)
    const l1B = l1T.flatMap(tileWalkBoxes), l2B = l2T.flatMap(tileWalkBoxes), l3B = l3T.flatMap(tileWalkBoxes)
    const l2OnL1 = l2T.filter(t => tileWalkBoxes(t).some(a => l1B.some(c => ov(a, c)))).length / Math.max(1, l2T.length)
    const l3OnUp = l3T.filter(t => tileWalkBoxes(t).some(a => l1B.some(c => ov(a, c)) || l2B.some(c => ov(a, c)))).length / Math.max(1, l3T.length)
    const l4OnUp = l4T.filter(t => tileWalkBoxes(t).some(a => l1B.some(c => ov(a, c)) || l2B.some(c => ov(a, c)) || l3B.some(c => ov(a, c)))).length / Math.max(1, l4T.length)
    const score = l2OnL1 * 2.2 + l3OnUp * 1.8 + l4OnUp * 0.9 + layerThreeCover(plan.tiles) * 1.5
      + (links.includes(2) ? .042 : 0) + (links.includes(1) ? .018 : 0) + (links.includes(3) ? .009 : 0)
      + 0.002 * plan.metrics.verticalOverlayPairs + (plan.cistern?.cells.length ?? 0) * 0.012
    if (score > bestScore) { best = plan; bestScore = score }
    if (++valid >= 8 || attempt >= 24) break
  }
  if (best) return completePools(best)
  // Use a validated reference layout if the search budget is exhausted.
  const fallbackSeed = 890246
  const backup = expedition(fallbackSeed)
  for (let attempt = 0; attempt < 120; attempt++) {
    const plan = tryBuild(fallbackSeed, attempt, backup)
    if (plan) return completePools({ ...plan, seed, fallbackSeed })
  }
  throw new Error('Expedition reference layout failed validation')
}

// Only search for extra framed pools on the winning layout. The carved
// opening already has priority, even when it has no internal walkways.
function completePools(plan: VerticalPrototypePlan): VerticalPrototypePlan {
  plan.pools = pickCisterns(plan.tiles, plan.seed,
    [...Object.values(plan.bowls), ...(plan.courts ?? []), ...plan.lilypads],
    plan.stageWaters, (plan.pools ?? []).filter(p => p.holes.length >= 2))
  // Open multi-hole cisterns into one continuous pool by carving their interior divider walkways.
  carveContinuousCisterns(plan.tiles, plan.pools ?? [], [
    plan.spawn, ...Object.values(plan.bowls), ...Object.values(plan.orbs), ...(plan.courts ?? []),
  ])
  return plan
}
