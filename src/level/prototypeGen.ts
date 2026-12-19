/**
 * prototypeGen.ts — seed-driven vertical 3-orb + White Finish procedural maze generator (real tiles32 GLBs).
 *
 * Pure TypeScript (no @dcl/sdk/ecs imports) so both the scene (prototypeLayout.ts) and headless
 * verification scripts can import and validate it deterministically across seeds.
 *
 * Playtest-refined vertical alternating-lattice stack (CELL = 64 m, STEP = 21.534 m):
 *   Stage 0 (173.85 m) — Layer 1 (Magenta, main lat=0, L8 + L9 elevated orb loop) — smallest (8 tiles)
 *   Stage 1 (130.58 m) — Layer 2 (Blue + Blue Throw L-Cluster + Isolated Green Island, shifted lat=1, L6)
 *     • Blue bowl (#6A99FC) on the Blue main side (passes under Layer 1)
 *     • Blue orb (#6A99FC) on a separated 3-tile L-cluster (131.58 m = L6 - 1.0 m) across an exact 22.0 m
 *       jump/throw gap (beyond carried-orb dash+jump ~18-20 m; reachable empty-handed ~25-40 m; throw 8-38 m)
 *     • Isolated Green bowl island (4-tile ring at L6) across a 108.0 m open water channel bridged ONLY by
 *       7 walkable LilyPad_01.glb pads (12.0 m dia, 3.0 m edge-to-edge hops).
 *     • Strict drop+dash+glide clearance from EVERY upper tile u above L6:
 *         minDistXZ(green, u) > (drop(u) + 3.5) * 5.5 + 25  (>400 m from L9, >282 m from L8, >163 m from L7)
 *   Stage 2 (87.52 m)  — Layer 3 (Green Orb, main lat=0, L4) — largest layer (22-28 tiles, passes under L2)
 *   Stage 3 (1.58 m)   — White Finish Deck (main lat=0, L0, 3.38 m) — connected via L4→L0 ramps, unlocked at 3/3
 *
 * Zero dangling dead-end straight arms: all main maze tiles have 100% connected arms; intentional terminal
 * no end-cap ledges anywhere.
 */
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, MIN_Y, Placed, STEP, TILE_SCALE } from './generator'
import { ALL_DIRS, DX, DZ, Dir, E, N, OPP, S, W, openingsAt, rotDir } from './tiles'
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
export interface WalkBox { x0: number; x1: number; z0: number; z1: number }

export interface VerticalPrototypePlan {
  seed: number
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
  /** Layer 1 shore edge centre facing the Green channel, with channel axis (a) and lateral axis (u). */
  lilyShore: { x: number; z: number; ux: number; uz: number; ax: number; az: number }
  /** Water heights for 0, 1, 2, 3 occupied bowls. */
  stageWaters: [number, number, number, number]
  metrics: {
    layerCounts: {
      layer1: number
      layer2Blue: number
      layer2Throw: number
      layer1Green: number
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
  yOverride?: number
  kind: 'flat' | 'ramp' | 'transition-b'
  open: Set<Dir>
  highDir?: Dir
  transR?: Dir
  tier: number
  tag: 'layer1' | 'desc12' | 'layer2Blue' | 'blueThrow' | 'layer1Green' | 'desc23' | 'layer3' | 'desc30' | 'finish'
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

function cellCenter(lat: Lat, gx: number, gz: number): { x: number; z: number } {
  const off = lat === 1 ? CELL : HALF_CELL
  return { x: MAZE_ORIGIN + gx * CELL + off, z: MAZE_ORIGIN + gz * CELL + off }
}

function cornerWorld(lat: Lat, vx: number, vz: number): { x: number; z: number } {
  const off = lat === 1 ? HALF_CELL : 0
  return { x: MAZE_ORIGIN + vx * CELL + off, z: MAZE_ORIGIN + vz * CELL + off }
}

export function tileWalkBoxes(p: Placed): WalkBox[] {
  const lat: Lat = p.lat ? 1 : 0
  const { x: cx, z: cz } = cellCenter(lat, p.x, p.z)
  const boxes: WalkBox[] = [{ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz - PIER_HALF, z1: cz + PIER_HALF }]
  const dirs: Dir[] = p.kind === 'transition-b'
    ? [OPP[p.r as Dir], p.r as Dir]
    : [...openingsAt(p.type, p.r)]
  for (const d of dirs) {
    if (d === N) boxes.push({ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz + PIER_HALF, z1: cz + HALF_CELL })
    else if (d === S) boxes.push({ x0: cx - PIER_HALF, x1: cx + PIER_HALF, z0: cz - HALF_CELL, z1: cz - PIER_HALF })
    else if (d === E) boxes.push({ x0: cx + PIER_HALF, x1: cx + HALF_CELL, z0: cz - PIER_HALF, z1: cz + PIER_HALF })
    else if (d === W) boxes.push({ x0: cx - HALF_CELL, x1: cx - PIER_HALF, z0: cz - PIER_HALF, z1: cz + PIER_HALF })
  }
  return boxes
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

  addFlat(lat: Lat, gx: number, gz: number, level: number, tier: number, tag: CellNode['tag'], yOverride?: number): CellNode {
    const n: CellNode = { lat, gx, gz, level, yOverride, kind: 'flat', open: new Set<Dir>(), tier, tag }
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
            + pull * (opts?.attractW ?? 0) + rand() * (opts?.jitter ?? 3.0) - Math.abs(add.length - 2) * 0.4
          cands.push({ vx, vz, add, score })
        }
      }
      if (!cands.length) break
      cands.sort((a, b) => b.score - a.score)
      const pick = cands[Math.floor(rand() * Math.min(3, cands.length))]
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
    const y = n.yOverride !== undefined ? r3(n.yOverride) : protoTileY(n.level)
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
    return !crossLatticeConflicts([...this.allPlaced(), cand]).some(c => c.a === cand || c.b === cand)
  }
  layoutCrossOk(): boolean { return crossLatticeConflicts(this.allPlaced()).length === 0 }

  toPlaced(): Placed[] {
    const out: Placed[] = []
    let order = 0
    for (const n of this.nodes.values()) {
      const y = n.yOverride !== undefined ? r3(n.yOverride) : protoTileY(n.level)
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

function tryBuild(seed: number, attempt: number): VerticalPrototypePlan | null {
  const rand = makeRng(seed * 1009 + attempt * 7919 + 31)
  // LAB-83: per-seed layout style (depends on the seed only, not the attempt) for shuffled, compact, underlapping variety.
  const style = makeRng(seed * 7919 + 104729)
  const l1ShapeRoll = style()
  const l1Shape: '2x2' | '2x3' | '2x4' | 'L7' = l1ShapeRoll < 0.3 ? '2x2' : l1ShapeRoll < 0.55 ? '2x3' : l1ShapeRoll < 0.75 ? '2x4' : 'L7'
  const vistaCount = style() < 0.4 ? 1 : 2
  const vistaOnL2 = style() < 0.5
  const vistaRings = 2 + Math.floor(style() * 2) // 2..3 rings per vista extension
  const l2CoreTarget = 10 + Math.floor(style() * 3) // 10..12
  const l3CoreTarget = 21 + Math.floor(style() * 4) // 21..24
  const b = new Builder()

  const L_TOP_ORB = 9
  const L1 = 8
  const L2 = 6
  const L3 = 4
  const L0 = 0

  // Four water stages (0, 1, 2, 3 bowls occupied)
  const sw0 = r3(protoDeckTopY(L1) - 1.80) // 173.852 (L8/L9 dry, L7/L6 submerged)
  const sw1 = r3(protoDeckTopY(L2) - 2.00) // 130.584 (L6 bowls 132.58 dry & Blue throw 131.58 dry; L5/L4 submerged)
  const sw2 = r3(protoDeckTopY(L3) - 2.00) //  87.516 (L4 Green orb dry, L3..L0 submerged)
  const sw3 = r3(CONFIG.water.y)           //   1.580 (L0 White finish bowl dry)
  const stageWaters: [number, number, number, number] = [sw0, sw1, sw2, sw3]


  // ── 1. LAYER 1 (Magenta — Main lat=0, L8 ring + L9 elevated orb loop) ──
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
  const l9Pick = shuffled(sideOptions, rand)[0]
  const rA = b.addRamp(0, l9Pick.a.gx + DX[l9Pick.d], l9Pick.a.gz + DZ[l9Pick.d], L1, l9Pick.d, 3, 'layer1')
  const rB = b.addRamp(0, l9Pick.b2.gx + DX[l9Pick.d], l9Pick.b2.gz + DZ[l9Pick.d], L1, l9Pick.d, 3, 'layer1')
  l9Pick.a.open.add(l9Pick.d); l9Pick.b2.open.add(l9Pick.d)
  const topA = b.addFlat(0, rA.gx + DX[l9Pick.d], rA.gz + DZ[l9Pick.d], L_TOP_ORB, 3, 'layer1')
  const topB = b.addFlat(0, rB.gx + DX[l9Pick.d], rB.gz + DZ[l9Pick.d], L_TOP_ORB, 3, 'layer1')
  topA.open.add(OPP[l9Pick.d]); topB.open.add(OPP[l9Pick.d])
  const dirAB: Dir = topB.gx > topA.gx ? E : topB.gx < topA.gx ? W : topB.gz > topA.gz ? N : S
  b.linkFlat(topA, topB, dirAB)

  const magOrbTile = rand() < 0.5 ? topA : topB
  const magOrbC = cellCenter(0, magOrbTile.gx, magOrbTile.gz)
  const magentaOrb: OrbSpot = { x: magOrbC.x, z: magOrbC.z, deck: protoDeckTopY(L_TOP_ORB), deckLevel: L_TOP_ORB }
  const oppL1Tiles = [l1sw, l1se, l1nw, l1ne].filter(t => t !== l9Pick.a && t !== l9Pick.b2)
  const spawnTile = oppL1Tiles[Math.floor(rand() * oppL1Tiles.length)]

  // LAB-83: vary the Layer 1 ring shape per seed on a side perpendicular to the L9 arch (never the Green side):
  // 2x3 = attach one closed 2x2 ring (+2 tiles, 3x2 block); 2x4 = attach two rings in a line (+4, 4x2 block);
  // L7 = attach one 2x2 ring diagonally off a corner (+3 tiles, L-shaped).
  const l1All: CellNode[] = [l1sw, l1se, l1nw, l1ne]
  let l1ShapeBuilt: string = "2x2"
  const linkWithin = (pool: CellNode[]) => {
    for (const n of pool) for (const d of ALL_DIRS) {
      const o = b.get(0, n.gx + DX[d], n.gz + DZ[d])
      if (o && pool.includes(o) && o !== n && o.kind === "flat" && o.level === L1 && !n.open.has(d)) b.linkFlat(n, o, d)
    }
  }
  if (l1Shape !== "2x2") {
    const perpSides = shuffled([rotDir(l9Pick.d, 1), rotDir(l9Pick.d, 3)] as Dir[], rand)
    outerL1Shape:
    for (const sd of perpSides) {
      if (l1Shape === "L7") {
        // corner tile of the 2x2 that is extreme in sd and in one of the two along-axis directions
        for (const al of shuffled([l9Pick.d, OPP[l9Pick.d]] as Dir[], rand)) {
          const corner = l1All.find(t => !l1All.some(o => o !== t && o.gx === t.gx + DX[sd] && o.gz === t.gz + DZ[sd])
            && !l1All.some(o => o !== t && o.gx === t.gx + DX[al] && o.gz === t.gz + DZ[al]))
          if (!corner) continue
          const cells: Array<[number, number]> = [
            [corner.gx + DX[sd], corner.gz + DZ[sd]],
            [corner.gx + DX[al], corner.gz + DZ[al]],
            [corner.gx + DX[sd] + DX[al], corner.gz + DZ[sd] + DZ[al]],
          ]
          if (!cells.every(([x, z]) => b.isFree(0, x, z) && b.cellCrossOk(0, x, z, L1))) continue
          for (const [x, z] of cells) l1All.push(b.addFlat(0, x, z, L1, 3, "layer1"))
          linkWithin(l1All)
          l1ShapeBuilt = "L7"
          break outerL1Shape
        }
        continue
      }
      const steps = l1Shape === "2x4" ? 2 : 1
      const edge = l1All.filter(t => !l1All.some(o => o !== t && o.gx === t.gx + DX[sd] && o.gz === t.gz + DZ[sd]))
      const cells: Array<[number, number]> = []
      for (const t of edge) for (let k = 1; k <= steps; k++) cells.push([t.gx + k * DX[sd], t.gz + k * DZ[sd]])
      if (!cells.every(([x, z]) => b.isFree(0, x, z) && b.cellCrossOk(0, x, z, L1))) continue
      for (const [x, z] of cells) l1All.push(b.addFlat(0, x, z, L1, 3, "layer1"))
      linkWithin(l1All)
      l1ShapeBuilt = l1Shape
      break
    }
  }
  const spawnC = cellCenter(0, spawnTile.gx, spawnTile.gz)

  // ── 1b. ISOLATED GREEN BOWL ISLAND (LAB-80: main lat=0, L8 = same deck height as the Magenta bowl) + lily pads ──
  // On the side of the L8 ring OPPOSITE the L9 magenta-orb arch. One empty main cell between the L8 shore tile and the
  // island; both facing arms open, so the channel between the arm ends (cell edges) is 64.0 m. 3 lily pads bridge it
  // only while the water is at Stage 0.
  const awayDir: Dir = OPP[l9Pick.d]
  const l1RingAll = [l1sw, l1se, l1nw, l1ne]
  let greenBowl: BowlSpot | null = null
  let lilypads: BridgeLilyPad[] | null = null
  let lilyShore: { x: number; z: number; ux: number; uz: number; ax: number; az: number } | null = null
  let lilypadChannelM = 0
  const greenIslandNodes: CellNode[] = []
  const greenShoreCands = shuffled(l1RingAll.filter(t => !l1RingAll.some(o => o !== t && o.gx === t.gx + DX[awayDir] && o.gz === t.gz + DZ[awayDir])), rand)
  outerGreenL8:
  for (const shore of greenShoreCands) {
    if (shore.open.has(awayDir)) continue
    const chx = shore.gx + DX[awayDir], chz = shore.gz + DZ[awayDir]
    if (!b.isFree(0, chx, chz)) continue
    const g0x = shore.gx + 2 * DX[awayDir], g0z = shore.gz + 2 * DZ[awayDir]
    for (const dp of shuffled([rotDir(awayDir, 1), rotDir(awayDir, 3)] as Dir[], rand)) {
      const ringCoords: Array<[number, number]> = [
        [g0x, g0z],
        [g0x + DX[dp], g0z + DZ[dp]],
        [g0x + DX[awayDir], g0z + DZ[awayDir]],
        [g0x + DX[awayDir] + DX[dp], g0z + DZ[awayDir] + DZ[dp]],
      ]
      if (!ringCoords.every(([rx, rz]) => b.isFree(0, rx, rz))) continue
      const ch2x = chx + DX[dp], ch2z = chz + DZ[dp]
      if (!b.isFree(0, ch2x, ch2z)) continue
      const vx = Math.max(...ringCoords.map(c => c[0]))
      const vz = Math.max(...ringCoords.map(c => c[1]))
      if (!b.isBowlCornerClear(0, vx, vz)) continue

      b.forbid.add(b.k(0, chx, chz))
      b.forbid.add(b.k(0, ch2x, ch2z))
      const gNodes = ringCoords.map(([rx, rz]) => b.addFlat(0, rx, rz, L1, 3, 'layer1Green'))
      b.linkFlat(gNodes[0], gNodes[1], dp)
      b.linkFlat(gNodes[0], gNodes[2], awayDir)
      b.linkFlat(gNodes[1], gNodes[3], awayDir)
      b.linkFlat(gNodes[2], gNodes[3], dp)
      b.reserveBowlCorner(0, vx, vz)
      greenIslandNodes.push(...gNodes)
      const gc = cornerWorld(0, vx, vz)
      greenBowl = { x: gc.x, z: gc.z, top: protoDeckTopY(L1), deckLevel: L1 }

      // Closed pier edges: shore edge at +10 m, island near edge at 118 m -> 108 m channel.
      // LAB-82c: the guaranteed crossing is a sparse organic meandering scatter of SMALL pads, indistinguishable from the
      // ambient field: diameters 3-7 m (occasional 8-9 m), sparse 8-14 m edge-to-edge hops (players can double jump + dash
      // while carrying, ~18-20 m), lateral wander, plus small flanking pads (2-6 m). Walkability (BFS hop <= 15 m) is
      // enforced by construction and re-checked by BFS in verify-vertical-proto.ts.
      lilypadChannelM = 2 * CELL - 2 * PIER_HALF
      const sc = cellCenter(0, shore.gx, shore.gz)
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
      if (!pathOk) continue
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
      break outerGreenL8
    }
  }
  if (!greenBowl || !lilypads) return null

  // ── 2. DESCENT L1 (L8, lat=0) → L2 (L6, lat=1) via 2 ramps + transition-b ──
  // LAB-87: enumerate every valid descent and pick one whose Layer 2 landing pair is closest to the Layer 1 tower centre
  // (L-turn / U-turn back inward), with a little random slack so seeds still vary.
  let l2SeedA: CellNode | null = null
  let l2SeedB: CellNode | null = null
  const l1Centre = { x: (cellCenter(0, c1x - 1, c1z - 1).x + cellCenter(0, c1x, c1z).x) / 2, z: (cellCenter(0, c1x - 1, c1z - 1).z + cellCenter(0, c1x, c1z).z) / 2 }
  {
    type D12 = { start: CellNode; d1: Dir; d2: Dir; r1: [number, number]; m: [number, number]; r2: [number, number]; t: [number, number]; pair: ReturnType<typeof transBShiftedPair>; score: number }
    const cands: D12[] = []
    for (const start of [l1sw, l1se, l1nw, l1ne]) {
      for (const d1 of ALL_DIRS) {
        if (start.open.has(d1)) continue
        const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
        const mx = r1x + DX[d1], mz = r1z + DZ[d1]
        if (!b.isFree(0, r1x, r1z) || !b.isFree(0, mx, mz)) continue
        for (const d2 of ALL_DIRS) {
          if (d2 === OPP[d1]) continue
          const r2x = mx + DX[d2], r2z = mz + DZ[d2]
          const tx = r2x + DX[d2], tz = r2z + DZ[d2]
          if (!b.isFree(0, r2x, r2z) || !b.isFree(0, tx, tz)) continue
          const pair = transBShiftedPair(tx, tz, d2)
          if (!b.isFree(1, pair.s1[0], pair.s1[1]) || !b.isFree(1, pair.s2[0], pair.s2[1])) continue
          const ca = cellCenter(1, pair.s1[0], pair.s1[1]), cb = cellCenter(1, pair.s2[0], pair.s2[1])
          const dist = Math.hypot((ca.x + cb.x) / 2 - l1Centre.x, (ca.z + cb.z) / 2 - l1Centre.z)
          cands.push({ start, d1, d2, r1: [r1x, r1z], m: [mx, mz], r2: [r2x, r2z], t: [tx, tz], pair, score: dist / CELL + rand() * 0.8 })
        }
      }
    }
    if (cands.length) {
      cands.sort((a, c) => a.score - c.score)
      const c = cands[0]
      const { start, d1, d2, pair } = c
      start.open.add(d1)
      b.addRamp(0, c.r1[0], c.r1[1], L1 - 1, OPP[d1], 2, "desc12")
      const mid = b.addFlat(0, c.m[0], c.m[1], L1 - 1, 2, "desc12")
      mid.open.add(OPP[d1]); mid.open.add(d2)
      b.addRamp(0, c.r2[0], c.r2[1], L2, OPP[d2], 2, "desc12")
      b.addTransB(c.t[0], c.t[1], L2, d2, 2, "desc12")
      l2SeedA = b.addFlat(1, pair.s1[0], pair.s1[1], L2, 2, "layer2Blue")
      l2SeedB = b.addFlat(1, pair.s2[0], pair.s2[1], L2, 2, "layer2Blue")
      b.linkFlat(l2SeedA, l2SeedB, pair.d1)
    }
  }
  if (!l2SeedA || !l2SeedB) return null
  // ── 3. LAYER 2 BLUE SIDE (lat=1, L6 — grows both under L1 and outward in awayDir for Green reach) ──
  const l2BlueTarget = l2CoreTarget
  // LAB-83: grow Layer 2 as a compact core pulled underneath the Layer 1 tower (overlay + attraction to the L1 centre).
  b.growRings(1, L2, 2, "layer2Blue", Math.ceil(l2BlueTarget * 0.6), rand, true, undefined, undefined, { attract: l1Centre, attractW: 7.0, overlayW: 6.0, jitter: 1.0 })
  const l2BlueNodes = b.growRings(1, L2, 2, "layer2Blue", l2BlueTarget, rand, true, undefined, undefined, { attract: l1Centre, attractW: 7.0, overlayW: 6.0, jitter: 1.0 })
  // LAB-83: keep pulling Layer 2 in until a real share of it sits close under the Layer 1 tower.
  {
    const nearTower = () => [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue" && n.kind === "flat")
      .filter(n => { const c = cellCenter(1, n.gx, n.gz); return Math.hypot(c.x - l1Centre.x, c.z - l1Centre.z) <= CELL * 2.2 }).length
    let cnt = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue" && n.kind === "flat").length
    for (let k = 0; k < 6 && nearTower() < 4; k++) {
      const before = cnt
      b.growRings(1, L2, 2, "layer2Blue", cnt + 2, rand, true, undefined, undefined, { attract: l1Centre, attractW: 12.0, overlayW: 4.0, jitter: 0.6 })
      cnt = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue" && n.kind === "flat").length
      if (cnt === before) break
    }
  }
  // deliberate vista stretch: extend a closed loop arm outward from Layer 2 in a seed-chosen direction
  const vistaDirs: Dir[] = []
  if (vistaOnL2 || vistaCount === 2) {
    const vd = shuffled(ALL_DIRS, rand)[0]
    vistaDirs.push(vd)
    b.growRings(1, L2, 2, "layer2Blue", l2BlueNodes.length + vistaRings * 2, rand, false, vd, undefined, { jitter: 1.5 })
  }
  l2BlueNodes.length = 0
  l2BlueNodes.push(...[...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue" && n.kind === "flat"))
  const l2Corners = shuffled(b.framedCorners(1, L2, 'layer2Blue'), rand)
  if (!l2Corners.length) return null
  const c2 = l2Corners[0]
  b.reserveBowlCorner(1, c2.vx, c2.vz)
  const blueC = cornerWorld(1, c2.vx, c2.vz)
  const blueBowl: BowlSpot = { x: blueC.x, z: blueC.z, top: protoDeckTopY(L2), deckLevel: L2 }

  // ── 5. LAYER 2 BLUE ORB DASH CHECK (LAB-82: closed 2x2 ring on the MAIN lat=0 lattice, grid-snapped) ──
  // Layer 2 Blue mainland is lat=1. A lat=0 cell diagonally adjacent to a lat=1 launch tile has its centre 32 m away in
  // both X and Z. Both tiles are closed toward that corner, so the closest points are the two pier corners
  // (10 m from each centre along each axis): gap = sqrt(12^2 + 12^2) = 16.97 m. Dash check, throwable (8-38 m),
  // not reachable by a plain jump (~9.8 m). Island deck is 1.0 m below the Layer 2 deck.
  const THROW_STEP_DOWN = 1.0
  const throwY = r3(protoTileY(L2) - THROW_STEP_DOWN)
  const throwDeckTop = r3(protoDeckTopY(L2) - THROW_STEP_DOWN)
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
        // No overlap with any tile on either lattice at overlapping elevations (island is 1 m below L6).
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
          const nodes = cells.map(([cx, cz]) => b.addFlat(0, cx, cz, L2, 2, 'blueThrow', throwY))
          const [nNear, nA, nC, nFar] = nodes
          b.linkFlat(nNear, nA, dx)
          b.linkFlat(nNear, nC, dz)
          b.linkFlat(nA, nFar, dz)
          b.linkFlat(nC, nFar, dx)
          blueThrowNodes.push(...nodes)
          const bc = cellCenter(0, nx, nz)
          blueOrb = { x: bc.x, z: bc.z, deck: throwDeckTop, deckLevel: L2 }
          blueThrowGapM = r3(minD)
          break outerThrow
        }
      }
    }
  }
  if (!blueOrb) return null

  // ── 6. DESCENT L2 (L6, lat=1) → L3 (L4, lat=0) via 2 ramps + CLOSED 2x2 landing ring + transition-b ──
  // LAB-87: enumerate and pick the descent whose Layer 3 seed lands closest to the Layer 1 tower centre (turn back inward).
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
              // prefer Layer 3 seeds that sit in plan next to (under) Layer 2 tiles
              let under2 = 0
              for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as Array<[number, number]>) { const o = b.get(1, mNextX + ox, mNextZ + oz); if (o && o.level >= L2) under2++ }
              void under2
              // room for Layer 3 to grow out of its seed: orthogonal neighbours free on lat=0 and not occupied by this descent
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
              cands.push({ start, d1, d2, dp, r1: [r1x, r1z], m: [mx, mz], r2: [r2x, r2z], ring, tb, next: [mNextX, mNextZ], score: dist / CELL + rand() * 0.8 + (room === 0 ? 50 : 0) - Math.min(room, 2) * 0.3 - under2 * 0.6 })
            }
          }
        }
      }
    }
    if (cands.length) {
      cands.sort((a, c) => a.score - c.score)
      const c = cands[0]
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
    }
  }
  if (!l3Seed) return null
  // ── 7. LAYER 3 (GREEN ORB LAYER — Main lat=0, L4, LARGEST layer passing under Layer 2!) ──
  const l3Target = l3CoreTarget
  const l2CentreAll = (() => { const ns = [...b.nodes.values()].filter(n => n.lat === 1 && n.tag === "layer2Blue"); const cs = ns.map(n => cellCenter(1, n.gx, n.gz)); return { x: cs.reduce((a, c) => a + c.x, 0) / cs.length, z: cs.reduce((a, c) => a + c.z, 0) / cs.length } })()
  // LAB-83: Layer 3 compact core pulled underneath Layer 2 / the tower.
  let l3Nodes = b.growRings(0, L3, 1, "layer3", l3Target, rand, true, undefined, undefined, { attract: l2CentreAll, attractW: 6.0, overlayW: 6.0, jitter: 1.0 })
  if (!vistaOnL2 || vistaCount === 2) {
    const vd = shuffled(ALL_DIRS.filter(d => !vistaDirs.includes(OPP[d])), rand)[0]
    vistaDirs.push(vd)
    l3Nodes = b.growRings(0, L3, 1, "layer3", l3Nodes.length + vistaRings * 2, rand, false, vd, undefined, { jitter: 1.5 })
  }
  // keep Layer 3 strictly larger than Layer 2 (layer sizes expand downward)
  {
    const l2Tot = [...b.nodes.values()].filter(n => n.tag === "layer2Blue" || n.tag === "blueThrow").length
    if (l3Nodes.length <= l2Tot + 3) l3Nodes = b.growRings(0, L3, 1, "layer3", l2Tot + 5, rand, true, undefined, undefined, { attract: l1Centre, attractW: 6.0, overlayW: 4.0, jitter: 1.2 })
  }

  // LAB-83: keep pulling Layer 3 in until a real share of it sits close beneath the Layer 1 tower / Layer 2 core.
  {
    const nearTower = () => [...b.nodes.values()].filter(n => n.lat === 0 && n.tag === "layer3" && n.kind === "flat")
      .filter(n => { const c = cellCenter(0, n.gx, n.gz); return Math.hypot(c.x - l1Centre.x, c.z - l1Centre.z) <= CELL * 3.0 }).length
    let cnt = l3Nodes.length
    for (let k = 0; k < 6 && nearTower() < 5; k++) {
      const before = cnt
      l3Nodes = b.growRings(0, L3, 1, "layer3", cnt + 2, rand, true, undefined, undefined, { attract: l2CentreAll, attractW: 10.0, overlayW: 6.0, jitter: 0.6 })
      cnt = l3Nodes.length
      if (cnt === before) break
    }
  }
  // keep Layer 3 strictly larger than Layer 2 (checked after all Layer 3 growth)
  l3Nodes = [...b.nodes.values()].filter(n => n.lat === 0 && n.tag === "layer3" && n.kind === "flat")
  {
    const l2TotalCheck = l2BlueNodes.length + blueThrowNodes.length
    if (l3Nodes.length <= l2TotalCheck) l3Nodes = b.growRings(0, L3, 1, "layer3", l2TotalCheck + 3, rand, true, undefined, undefined, { attract: l1Centre, attractW: 3.0, overlayW: 3.0, jitter: 1.5 })
    if (l3Nodes.length <= l2TotalCheck) return null
  }
  // Place Green orb on a Layer 3 tile far from the ramp arrival (only 1 layer below the Stage 1 lily pads!)
  const l3EntryC = cellCenter(0, l3Seed.gx, l3Seed.gz)
  const l3ByDist = [...l3Nodes].sort((a, c) => {
    const ca = cellCenter(0, a.gx, a.gz), cc = cellCenter(0, c.gx, c.gz)
    return Math.hypot(cc.x - l3EntryC.x, cc.z - l3EntryC.z) - Math.hypot(ca.x - l3EntryC.x, ca.z - l3EntryC.z)
  })
  const greenOrbTile = l3ByDist[Math.floor(rand() * Math.min(4, l3ByDist.length))]
  const greenOrbC = cellCenter(0, greenOrbTile.gx, greenOrbTile.gz)
  const greenOrb: OrbSpot = { x: greenOrbC.x, z: greenOrbC.z, deck: protoDeckTopY(L3), deckLevel: L3 }

  // ── 8. DESCENT L3 (L4, lat=0) → WHITE FINISH BOWL (L0, lat=0) via 4 connected ramps + L0 finish ring ──
  let whiteBowl: BowlSpot | null = null
  outerD30:
  for (const start of shuffled(l3Nodes, rand)) {
    for (const d1 of shuffled(ALL_DIRS, rand)) {
      if (start.open.has(d1)) continue
      const r1x = start.gx + DX[d1], r1z = start.gz + DZ[d1]
      const m1x = r1x + DX[d1], m1z = r1z + DZ[d1]
      if (!b.isFree(0, r1x, r1z) || !b.isFree(0, m1x, m1z)) continue
      for (const d2 of shuffled([d1, rotDir(d1, 1), rotDir(d1, 3)] as Dir[], rand)) {
        const r2x = m1x + DX[d2], r2z = m1z + DZ[d2]
        const m2x = r2x + DX[d2], m2z = r2z + DZ[d2]
        if (!b.isFree(0, r2x, r2z) || !b.isFree(0, m2x, m2z)) continue
        for (const d3 of shuffled([d2, rotDir(d2, 1), rotDir(d2, 3)] as Dir[], rand)) {
          const r3x = m2x + DX[d3], r3z = m2z + DZ[d3]
          const m3x = r3x + DX[d3], m3z = r3z + DZ[d3]
          if (!b.isFree(0, r3x, r3z) || !b.isFree(0, m3x, m3z)) continue
          const d4 = d3
          const r4x = m3x + DX[d4], r4z = m3z + DZ[d4]
          const f0x = r4x + DX[d4], f0z = r4z + DZ[d4]
          if (!b.isFree(0, r4x, r4z) || !b.isFree(0, f0x, f0z)) continue
          // Make sure all intermediate cells are distinct!
          const chainKeys = new Set([
            `${r1x},${r1z}`, `${m1x},${m1z}`, `${r2x},${r2z}`, `${m2x},${m2z}`,
            `${r3x},${r3z}`, `${m3x},${m3z}`, `${r4x},${r4z}`, `${f0x},${f0z}`,
          ])
          if (chainKeys.size !== 8) continue
          for (const dp of shuffled([rotDir(d4, 1), rotDir(d4, 3)] as Dir[], rand)) {
            const ringCoords: Array<[number, number]> = [
              [f0x, f0z],
              [f0x + DX[d4], f0z + DZ[d4]],
              [f0x + DX[dp], f0z + DZ[dp]],
              [f0x + DX[d4] + DX[dp], f0z + DZ[d4] + DZ[dp]],
            ]
            if (!ringCoords.every(([rx, rz], idx) => (idx === 0 || !chainKeys.has(`${rx},${rz}`)) && b.isFree(0, rx, rz))) continue
            const vx = Math.max(...ringCoords.map(c => c[0]))
            const vz = Math.max(...ringCoords.map(c => c[1]))
            if (!b.isBowlCornerClear(0, vx, vz)) continue

            start.open.add(d1)
            b.addRamp(0, r1x, r1z, L3 - 1, OPP[d1], 0, 'desc30')
            const m1 = b.addFlat(0, m1x, m1z, L3 - 1, 0, 'desc30'); m1.open.add(OPP[d1]); m1.open.add(d2)
            b.addRamp(0, r2x, r2z, L3 - 2, OPP[d2], 0, 'desc30')
            const m2 = b.addFlat(0, m2x, m2z, L3 - 2, 0, 'desc30'); m2.open.add(OPP[d2]); m2.open.add(d3)
            b.addRamp(0, r3x, r3z, L3 - 3, OPP[d3], 0, 'desc30')
            const m3 = b.addFlat(0, m3x, m3z, L3 - 3, 0, 'desc30'); m3.open.add(OPP[d3]); m3.open.add(d4)
            b.addRamp(0, r4x, r4z, L0, OPP[d4], 0, 'desc30')
            const fNodes = ringCoords.map(([rx, rz]) => b.addFlat(0, rx, rz, L0, 0, 'finish'))
            fNodes[0].open.add(OPP[d4])
            b.linkFlat(fNodes[0], fNodes[1], d4)
            b.linkFlat(fNodes[2], fNodes[3], d4)
            b.linkFlat(fNodes[0], fNodes[2], dp)
            b.linkFlat(fNodes[1], fNodes[3], dp)
            b.reserveBowlCorner(0, vx, vz)
            const wc = cornerWorld(0, vx, vz)
            whiteBowl = { x: wc.x, z: wc.z, top: protoDeckTopY(L0), deckLevel: L0 }
            break outerD30
          }
        }
      }
    }
  }
  if (!whiteBowl) return null

  // ── 9. FINAL INVARIANT & METRIC VERIFICATION ──
  if (!b.layoutCrossOk()) return null
  const tiles = b.toPlaced()
  if (crossLatticeConflicts(tiles).length) return null
  const layerCounts = {
    layer1: [...b.nodes.values()].filter(n => n.tag === 'layer1').length,
    layer2Blue: [...b.nodes.values()].filter(n => n.tag === 'layer2Blue').length,
    layer2Throw: [...b.nodes.values()].filter(n => n.tag === 'blueThrow').length,
    layer1Green: [...b.nodes.values()].filter(n => n.tag === 'layer1Green').length,
    layer3: [...b.nodes.values()].filter(n => n.tag === 'layer3').length,
    finish: [...b.nodes.values()].filter(n => n.tag === 'finish').length,
  }
  const l2Total = layerCounts.layer2Blue + layerCounts.layer2Throw
  const l1Total = layerCounts.layer1 + layerCounts.layer1Green
  if (!(l1Total < l2Total && l2Total < layerCounts.layer3)) return null

  // Green island (L8) clearance: every other tile whose deck is at L8 (same height: horizontal dash + glide) or above
  // (L9 crest / ramp tops: drop + dash + glide). Required reach = (drop + 3.5) * 5.5 + 25.
  const greenDeck = protoDeckTopY(L1)
  const isGreen = (p: Placed) => !p.lat && greenIslandNodes.some(g => g.gx === p.x && g.gz === p.z)
  const greenPlaced = tiles.filter(p => isGreen(p) && Math.abs(p.y - protoTileY(L1)) < 0.1)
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
      if (drop < 0.05) { if (d < greenMinClearanceFromL8M) greenMinClearanceFromL8M = d }
      else if (d < greenMinClearanceFromL9M) greenMinClearanceFromL9M = d
    }
  }
  if (greenMinGlideMarginM < 10.0) return null

  // Re-verify Blue throw L-cluster gap against ALL tiles at or above L6
  const throwPlaced = tiles.filter(p => !p.lat && Math.abs(p.y - throwY) < 0.05)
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
  // ZERO open ends anywhere: closed Blue throw ring, closed L8 shore edge and closed Green ring.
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
  if (!(greenBowl.top > sw0 + BOWL_DRY_CLEARANCE)) return null
  if (!(blueOrb.deck < sw0 && blueOrb.deck > sw1 + WAVE_CREST)) return null
  if (!(greenOrb.deck < sw1 && greenOrb.deck > sw2 + WAVE_CREST)) return null
  if (!(whiteBowl.top < sw2 && whiteBowl.top > sw3 + BOWL_DRY_CLEARANCE)) return null

  // Max lilypad hop: true BFS (minimax) worst edge-to-edge hop on the best route from the Layer 1 shore edge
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
  const ramps = tiles.filter(t => t.type === 'ramp').length

  return {
    seed,
    attempt,
    tiles,
    ramps,
    spawn: { x: spawnC.x, y: protoDeckTopY(L1) + 1.5, z: spawnC.z },
    bowls: { magenta: magentaBowl, blue: blueBowl, green: greenBowl, white: whiteBowl },
    orbs: { magenta: magentaOrb, blue: blueOrb, green: greenOrb },
    lilypads,
    lilyShore: lilyShore!,
    stageWaters,
    metrics: {
      layerCounts,
      greenMinClearanceFromUpperM: r3(greenMinClearanceFromUpperM),
      greenMinGlideMarginM: r3(greenMinGlideMarginM),
      greenMinClearanceFromL8M: r3(greenMinClearanceFromL8M),
      greenMinClearanceFromL9M: r3(greenMinClearanceFromL9M),
      blueThrowGapM: r3(finalThrowGap),
      blueThrowStepUpM: THROW_STEP_DOWN,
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
