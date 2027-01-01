/**
 * cityPlan.ts — experimental city-infill buildings (branch exp/city-infill). Pure: no engine imports.
 *
 * Assembled buildings: every building is made of regular tiles32 tiles, flush pinkzone-tile-flat.glb caps and
 * arch-infill.glb walls. No standalone monolith blocks are spawned (city-block-plain.glb stays on disk, unused).
 *  - Existing courtyards: a 44 x 44 m lattice hole whose rim is framed on 3 or 4 sides by regular tiles at one level
 *    gets a flush cap at that rim level and arch-infill walls under every framed side.
 *  - New assembled buildings grow organically off the playable maze and off already-connected buildings:
 *      2x2 ring: 4 turn tiles around one hole (SW r0, SE r3, NW r1, NE r2), one cap.
 *      2x3 / 3x2: 4 corner turns + 2 forks that close the outer sides and divide the two holes, two caps.
 *    Each building connects into the walkable network via same-level skybridges (direct, straight, or L-shaped)
 *    or +/-1 STEP ramps (and occasional 2-step staircases), upgrading the touched anchor and rim tiles cleanly
 *    (turn/straight -> fork, fork -> cross) with zero open stubs. Some buildings add a second loop link so
 *    rooftops become walkable promenades instead of dead ends.
 *  - Heights snap to the level system: rim levels for courtyards; new buildings use Layer 3 (2), Layer 2 (4),
 *    Layer 1 (6), Layer 1 + 1 STEP (7) and Layer 1 + 2 STEP (8).
 *  - Bowls and court pedestals keep their own tops but get arch-infill walls underneath.
 *  - Undercrossings: walls are fitted in a final pass against the complete tile set (maze + buildings + bridges +
 *    ramps). A wall that would hit a lower walkway is swapped for a shortened copy (arch-infill-bNN.glb), or a
 *    full-height arched doorway when the lower walkway crosses perpendicularly through the wall centre (50/50
 *    deterministic mix of concentric arch-infill-door.glb and constant-26 m arch-infill-door-sK.glb).
 */
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { TOWER_HEIGHT_VARIANTS } from './towerHeights'
import { CELL, MAZE_ORIGIN, MIN_Y, STACK_DROP, STEP, TILE_SCALE, Placed } from './generator'
import { tileWalkBoxes, cellCenter, WalkBox } from './walkBoxes'
import { CisternPick, carveContinuousCisterns, countCisternPillars, holeXZ } from './cisternPick'
import { VerticalPrototypePlan, protoDeckTopY, protoTileY, crossLatticeConflicts, transitionPartner } from './prototypeGen'
import { Dir, DX, DZ, E, N, OPP, S, W, highDirAt, openingsAt, TileType } from './tiles'

const HALF = CELL / 2
/** Wall back face sits this far outside the hole centre (inner face on the pier face, 22 m out). */
const WALL_BACK = 22 + 10 * TILE_SCALE
const WALL_INSET = 1.5
/** Native depths below the wall entity origin: top of the mesh, bottom of the full mesh. */
const TOP_NATIVE = 4.25
const FULL_NATIVE = 160.25
/** Shortest shortened copy keeps the whole arch (arch ends ~15.5 native down). */
const MIN_NATIVE = 20
const SHORT_STEP = 4
const DECK_TOP = 0.25 * TILE_SCALE
/** Lowest solid part of a tile deck / arch band (native -15.3) below the tile origin. */
const ARCH_BAND = 15.5 * TILE_SCALE
/** Bottom of the pinkzone-tile-flat cap below its deck top (native 15.25 below the origin). */
const CAP_DEPTH = 15.5 * TILE_SCALE
const FLAT_SRC = CONFIG.pinkzone.flatTileSrc
/** Tile pier reaches this far below the tile origin (native 159.75). */
const PIER_DEPTH = 159.75 * TILE_SCALE

export interface CityWall {
  x: number; y: number; z: number; r: number
  src: string
  /** World Y of the bottom of this wall piece. */
  bottomY: number
  shortened: boolean
  owner: 'building' | 'bowl' | 'pedestal'
}

export type InfillTypology = 'flat' | 'sunkenCourt' | 'raisedPavilion'

export interface CityRoof { x: number; z: number; top: number; raise: number; lat: 0 | 1; a: number; b: number; src: string; bottomY: number; kind: 'courtyard' | 'assembled'
  /** Walkable infill typology swapped in for the flat cap (see assignInfillTypologies). */
  typology: InfillTypology
  /** Sides of the hole closed below the cap by a building wall, or shared with the neighbouring hole of the same building. */
  enclosedSides: number
  /** This cap belongs to an assembled building with more than one hole. */
  multiHole?: boolean
  /** Tower alt-tile set id chosen for raisedPavilion (from raisedPavilionTileSets). */
  towerSet?: string
}

/** Regular tile that belongs to a newly assembled building or its connecting bridge/ramp. Same placement rule as render.ts. */
export interface CityTile {
  type: TileType; r: number; x: number; z: number; y: number; lat?: 1; level: number
  role?: 'building' | 'bridge' | 'ramp'
  /** Optional custom GLB override (e.g. tower_05 alt tiles under raised pavilions). */
  model?: string
}

/** Existing maze tile in plan.tiles whose openings were expanded to connect a skybridge or ramp. */
export interface CityTileUpgrade {
  index: number
  from: TileType
  to: TileType
  r: number
}

export interface CityStats {
  candidates: number
  buildings: number
  courtyardBuildings: number
  assembledBuildings: number
  connectedBuildings: number
  assembled2x2: number
  assembled2x3: number
  assembledTiles: number
  bridgeTiles: number
  rampTiles: number
  junctionsUpgraded: number
  buildingLinks: number
  caps: number
  buildingsSkippedUndercrossing: number
  buildingsSkippedReserved: number
  bowlsWalled: number
  pedestalsWalled: number
  landmarkWalls: number
  buildingWalls: number
  wallsShortened: number
  wallsSkippedUndercrossing: number
  roofRaises: Record<number, number>
  /** Roof deck tops (world Y, 2 decimals) -> building count. */
  roofTops: Record<string, number>
  roofsLoweredByUpperPath: number
  cisternsReplaced: number
  ruins: number
  ruinSwaps: number
  ruinSpurs: number
  ruinSwapMaze: number
  ruinSwapBridge: number
  ruinA: number
  ruinB: number
  sunkenCourts: number
  raisedPavilions: number
  /** Roofs whose hole is closed on all 4 sides below the cap (eligible for the raised pavilion). */
  enclosedRoofs: number
  pavilionsSkippedClearance: number
}

export interface CityPlan {
  walls: CityWall[]
  roofs: CityRoof[]
  tiles: CityTile[]
  upgrades: CityTileUpgrade[]
  pools: CisternPick[]
  ruins: CityRuin[]
  stats: CityStats
}

type SideName = 'W' | 'E' | 'S' | 'N'
const SIDES: SideName[] = ['W', 'E', 'S', 'N']

function hash01(seed: number, a: number, b: number, c: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a + 101, 0xc2b2ae35) ^ Math.imul(b + 211, 0x27d4eb2f) ^ Math.imul(c + 17, 0x165667b1)
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d)
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39)
  x ^= x >>> 15
  return (x >>> 0) / 4294967296
}

function rotateLocal(x: number, z: number, r: number): [number, number] {
  switch (((r % 4) + 4) % 4) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

export function cityWallBox(w: { x: number; z: number; r: number }, inset = 0): WalkBox {
  const corners: Array<[number, number]> = [[0, -11], [0, 11], [-10, -11], [-10, 11]]
  const xs: number[] = [], zs: number[] = []
  for (const [lx, lz] of corners) {
    const [rx, rz] = rotateLocal(lx, lz, w.r)
    xs.push(w.x + rx * TILE_SCALE)
    zs.push(w.z + rz * TILE_SCALE)
  }
  return { x0: Math.min(...xs) + inset, x1: Math.max(...xs) - inset, z0: Math.min(...zs) + inset, z1: Math.max(...zs) - inset }
}

const overlaps = (a: WalkBox, b: WalkBox, m = 0) => a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.z0 < b.z1 - m && b.z0 < a.z1 - m

/** Same placement as cisternPick.wallOn, derived from the hole centre so unframed sides work too. */
export function sideWall(cx: number, cz: number, side: SideName): { x: number; z: number; r: number } {
  if (side === 'W') return { x: cx - WALL_BACK, z: cz, r: 2 }
  if (side === 'E') return { x: cx + WALL_BACK, z: cz, r: 0 }
  if (side === 'S') return { x: cx, z: cz - WALL_BACK, r: 1 }
  return { x: cx, z: cz + WALL_BACK, r: 3 }
}

/** Lattice whose corner (hole) is at this world point: shifted-lattice corners sit on half cells. */
function latticeOf(x: number, z: number): 0 | 1 {
  const fx = Math.abs(((x - MAZE_ORIGIN) / CELL) % 1)
  return Math.abs(fx - 0.5) < 0.1 ? 1 : 0
}

const levelOf = (t: Placed) => Math.round((t.y + STACK_DROP - MIN_Y) / STEP)
const deckTopOf = (t: Placed) => t.y + DECK_TOP + (t.type === 'ramp' ? STEP : 0)
const holeX = (lat: number, a: number) => a * CELL + MAZE_ORIGIN + (lat ? HALF : 0)

/** Innermost recessed panel half-width and crown of arch-infill.glb (native). */
const INNER_ARCH_HALF = 8.058
const INNER_ARCH_CROWN = -7.194
/** Door half-width = pathway half-width, 5 native = 10 m. Side offset = top offset. */
const DOOR_HALF_W = 5
const DOOR_SIDE_OFFSET = INNER_ARCH_HALF - DOOR_HALF_W
/** Concentric doorway crown: innermost crown lowered by the side offset. */
const DOOR_CROWN_NATIVE = INNER_ARCH_CROWN - DOOR_SIDE_OFFSET

/** Deterministic 0..1 hash of a wall placement (x, z, r) — picks the doorway style, identical on every reload. */
function doorStyle01(x: number, z: number, r: number): number {
  const a = Math.round(x * 10), b = Math.round(z * 10)
  let h = Math.imul(a + 101, 0xc2b2ae35) ^ Math.imul(b + 211, 0x27d4eb2f) ^ Math.imul(((r % 4) + 4) % 4 + 17, 0x165667b1) ^ 0x5d00d
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

function shortSrc(native: number): string {
  if (native >= FULL_NATIVE - 0.01) return CONFIG.cisterns.src
  return 'assets/models/archinfill/arch-infill-b' + native + '.glb'
}

/** Map a 2..4 direction set to its exact flat tile type and rotation. */
function tileForOpenings(dirs: Set<Dir>): { type: TileType; r: number } | null {
  if (dirs.size === 2) {
    if (dirs.has(N) && dirs.has(S)) return { type: 'straight', r: 0 }
    if (dirs.has(E) && dirs.has(W)) return { type: 'straight', r: 1 }
    if (dirs.has(N) && dirs.has(E)) return { type: 'turn', r: 0 }
    if (dirs.has(E) && dirs.has(S)) return { type: 'turn', r: 1 }
    if (dirs.has(S) && dirs.has(W)) return { type: 'turn', r: 2 }
    if (dirs.has(W) && dirs.has(N)) return { type: 'turn', r: 3 }
    return null
  }
  if (dirs.size === 3) {
    if (!dirs.has(E)) return { type: 'fork', r: 0 }
    if (!dirs.has(S)) return { type: 'fork', r: 1 }
    if (!dirs.has(W)) return { type: 'fork', r: 2 }
    if (!dirs.has(N)) return { type: 'fork', r: 3 }
    return null
  }
  if (dirs.size === 4) return { type: 'cross', r: 0 }
  return null
}

function canUpgradeTile(t: Placed, addDir: Dir): { type: TileType; r: number } | null {
  if (t.type === 'ramp' || t.type === 'end' || t.kind === 'transition-b') return null
  const ops = openingsAt(t.type, t.r)
  if (ops.has(addDir)) return null
  ops.add(addDir)
  return tileForOpenings(ops)
}

function dirBetween(x0: number, z0: number, x1: number, z1: number): Dir {
  const dx = x1 - x0, dz = z1 - z0
  if (dz > 0) return N
  if (dx > 0) return E
  if (dz < 0) return S
  return W
}

function toPlaced(t: CityTile): Placed {
  return { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) }
}

/** True only when a same-lattice non-ramp tile sits directly above this arch-infill collar at rimTop (prevents naked curved tops poking out into open air). */
function hasFramingTile(base: { x: number; z: number; r: number }, rimTop: number, lat: 0 | 1, tiles: Placed[]): boolean {
  const foot = cityWallBox(base, WALL_INSET)
  for (const t of tiles) {
    if ((t.lat ? 1 : 0) !== lat || t.type === 'ramp') continue
    if (Math.abs(deckTopOf(t) - rimTop) > 1.0) continue
    if (tileWalkBoxes(t).some(bx => overlaps(bx, foot))) return true
  }
  return false
}

export function fitWall(base: { x: number; z: number; r: number }, roofTop: number, rimTop: number, lat: 0 | 1, tiles: Placed[], headroom: number,
  stats: CityStats): CityWall | null {
  // Never place an arch-infill wall without a real framing walkway tile directly on top of it.
  if (Math.abs(roofTop - rimTop) > 1.0 || !hasFramingTile(base, rimTop, lat, tiles)) return null
  const entityY = roofTop - DECK_TOP
  const foot = cityWallBox(base, WALL_INSET)
  const pierFoot = cityWallBox(base, 0.2)
  let requiredBottom = -Infinity
  let highestLowerTop = -Infinity
  let lowerAlong0 = Infinity, lowerAlong1 = -Infinity
  let lowerCrossings = 0
  const alongX = (base.r % 2) === 1
  const wallCentre = alongX ? base.x : base.z
  for (const t of tiles) {
    const boxes = tileWalkBoxes(t)
    const top = deckTopOf(t)
    // A pier standing in the wall (other than the end piers, excluded by the inset) blocks the whole side.
    if (overlaps(boxes[0], pierFoot) && top > entityY - FULL_NATIVE * TILE_SCALE && t.y < roofTop + STEP * 0.5) {
      if (overlaps(boxes[0], foot)) return null
    }
    if (!boxes.some(bx => overlaps(bx, foot))) continue
    // The two same-lattice tiles whose arms frame this arch overlap the wall slab by design; they are not crossings.
    if ((t.lat ? 1 : 0) === lat && Math.abs(deckTopOf(t) - rimTop) <= 1.0 && t.type !== 'ramp') continue
    if (top >= roofTop - 1.0) {
      if (top <= roofTop + 1.0) return null
      continue
    }
    requiredBottom = Math.max(requiredBottom, top + headroom)
    highestLowerTop = Math.max(highestLowerTop, top)
    lowerCrossings++
    for (const bx of boxes) {
      if (!overlaps(bx, foot)) continue
      const lo = alongX ? bx.x0 : bx.z0
      const hi = alongX ? bx.x1 : bx.z1
      lowerAlong0 = Math.min(lowerAlong0, lo)
      lowerAlong1 = Math.max(lowerAlong1, hi)
    }
  }
  const wallTop = entityY - TOP_NATIVE * TILE_SCALE
  if (requiredBottom >= wallTop - 1) return null
  const allowedNative = requiredBottom === -Infinity ? FULL_NATIVE : (entityY - requiredBottom) / TILE_SCALE
  // Perpendicular, centred undercrossing: check doorway BEFORE shortened-wall rejection so k = 2 (1 layer down,
  // where allowedNative ~ 19.5 < MIN_NATIVE) still gets a full-height arched doorway instead of being skipped.
  if (allowedNative < FULL_NATIVE && lowerCrossings > 0) {
    const halfPath = 5 * TILE_SCALE
    const centred = lowerAlong0 >= wallCentre - halfPath - 0.6 && lowerAlong1 <= wallCentre + halfPath + 0.6
      && lowerAlong1 - lowerAlong0 >= halfPath * 2 - 0.6
    // One concentric doorway for every depth: crown is DOOR_CROWN_NATIVE below the entity origin.
    // Use it only when the highest lower deck still has cfg.headroom under that crown.
    const doorCrownY = entityY + DOOR_CROWN_NATIVE * TILE_SCALE
    if (centred && highestLowerTop + headroom <= doorCrownY) {
      // Mix both doorway styles deterministically from the wall placement (x, z, r):
      //  ~50% concentric tall portal (arch-infill-door.glb), ~50% lower punched door whose crown sits a constant
      //  26 m (13 native) above the lower walkway (arch-infill-door-sK.glb, K = STEP depth 3..14).
      const steps = (roofTop - highestLowerTop) / STEP
      const k = Math.round(steps)
      const lowerOk = Math.abs(steps - k) < 0.05 && k >= 3 && k <= 14
      const useLower = lowerOk && doorStyle01(base.x, base.z, base.r) < 0.5
      return {
        ...base, y: entityY,
        src: useLower ? 'assets/models/archinfill/arch-infill-door-s' + k + '.glb' : 'assets/models/archinfill/arch-infill-door.glb',
        bottomY: entityY - FULL_NATIVE * TILE_SCALE, shortened: false, owner: 'building',
      }
    }
  }
  let native = FULL_NATIVE
  if (allowedNative < FULL_NATIVE) {
    native = Math.floor(allowedNative / SHORT_STEP) * SHORT_STEP
    if (native < MIN_NATIVE) return null
    native = Math.min(native, 156)
  }
  const shortened = native < FULL_NATIVE
  if (shortened) stats.wallsShortened++
  return {
    ...base, y: entityY, src: shortSrc(native),
    bottomY: entityY - native * TILE_SCALE, shortened, owner: 'building',
  }
}

/** Ring tiles around hole (a, b): SW, SE, NW, NE cell coordinates. */
const ringCells = (a: number, b: number): Array<[number, number]> => [[a - 1, b - 1], [a, b - 1], [a - 1, b], [a, b]]

type Shape = { holes: Array<[number, number]>; tiles: Array<{ dx: number; dz: number; type: TileType; r: number }>; kind: '2x2' | '2x3' }

/** Shapes anchored at hole (a, b). Offsets are in cells relative to (a, b). */
const SHAPES: Shape[] = [
  {
    kind: '2x2', holes: [[0, 0]],
    tiles: [
      { dx: -1, dz: -1, type: 'turn', r: 0 }, { dx: 0, dz: -1, type: 'turn', r: 3 },
      { dx: -1, dz: 0, type: 'turn', r: 1 }, { dx: 0, dz: 0, type: 'turn', r: 2 },
    ],
  },
  {
    // Two holes side by side along X. Middle tiles are forks open N/E/W (south) and S/E/W (north).
    kind: '2x3', holes: [[0, 0], [1, 0]],
    tiles: [
      { dx: -1, dz: -1, type: 'turn', r: 0 }, { dx: 0, dz: -1, type: 'fork', r: 1 }, { dx: 1, dz: -1, type: 'turn', r: 3 },
      { dx: -1, dz: 0, type: 'turn', r: 1 }, { dx: 0, dz: 0, type: 'fork', r: 3 }, { dx: 1, dz: 0, type: 'turn', r: 2 },
    ],
  },
  {
    // Two holes stacked along Z. Middle tiles are forks open N/S/E (west) and N/S/W (east).
    kind: '2x3', holes: [[0, 0], [0, 1]],
    tiles: [
      { dx: -1, dz: -1, type: 'turn', r: 0 }, { dx: 0, dz: -1, type: 'turn', r: 3 },
      { dx: -1, dz: 0, type: 'fork', r: 2 }, { dx: 0, dz: 0, type: 'fork', r: 0 },
      { dx: -1, dz: 1, type: 'turn', r: 1 }, { dx: 0, dz: 1, type: 'turn', r: 2 },
    ],
  },
]

/**
 * Fog ring (src/client/water.ts buildPixelwarsSea): two haze cylinders under a root at the scene centre (S/2, S/2),
 * S = parcels x 16. The inner ring's local radius is max(16, 640 - 8) = 632, scaled by S / 1280.
 */
export function fogRing(): { cx: number; cz: number; innerR: number; sceneM: number } {
  const sceneM = CONFIG.parcels * 16
  const innerR = Math.max(16, 1280 / 2 - 8) * (sceneM / 1280)
  return { cx: sceneM / 2, cz: sceneM / 2, innerR, sceneM }
}

/** Full outer box of an assembled building: outer deck faces of its rim tiles, 42 m from each hole centre. */
function footprintOf(lat: number, shape: Shape, a: number, b: number): WalkBox {
  const xs = shape.holes.map(([dx]) => holeX(lat, a + dx))
  const zs = shape.holes.map(([, dz]) => holeX(lat, b + dz))
  return { x0: Math.min(...xs) - 42, x1: Math.max(...xs) + 42, z0: Math.min(...zs) - 42, z1: Math.max(...zs) + 42 }
}

/** All 4 outer corners inside the fog ring's inner edge minus the safety inset, and inside the scene parcels. */
export function insideFogRing(b: WalkBox): boolean {
  const ring = fogRing()
  const limit = ring.innerR - CONFIG.cityBuildings.fogInset
  for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) {
    if (x < 0 || z < 0 || x > ring.sceneM || z > ring.sceneM) return false
    if (Math.hypot(x - ring.cx, z - ring.cz) > limit) return false
  }
  return true
}

type PathStep = { x: number; z: number }

/** Build a polyline of cell coordinates (excluding endpoints A and B) for a straight or L-shaped path. */
function buildLegCells(ax: number, az: number, bx: number, bz: number, xFirst: boolean): PathStep[] {
  const out: PathStep[] = []
  let cx = ax, cz = az
  const stepX = () => {
    const sx = Math.sign(bx - cx)
    while (cx !== bx) { cx += sx; if (cx !== bx || cz !== bz) out.push({ x: cx, z: cz }) }
  }
  const stepZ = () => {
    const sz = Math.sign(bz - cz)
    while (cz !== bz) { cz += sz; if (cx !== bx || cz !== bz) out.push({ x: cx, z: cz }) }
  }
  if (xFirst) { stepX(); stepZ() } else { stepZ(); stepX() }
  return out
}

interface CandidatePath {
  tiles: CityTile[]
  firstDir: Dir
  lastDir: Dir
}

/**
 * Enumerate clean, valid tile sequences connecting cell (ax, az, lvA) to (bx, bz, lvB) on the same lattice.
 * Ramps always enter and exit straight into flat tiles; never turn on a ramp.
 */
function buildConnectorPaths(lat: 0 | 1, ax: number, az: number, lvA: number, bx: number, bz: number, lvB: number): CandidatePath[] {
  const out: CandidatePath[] = []
  const dlv = lvB - lvA
  const absDlv = Math.abs(dlv)
  const dist = Math.abs(bx - ax) + Math.abs(bz - az)
  if (dist === 0 || absDlv > 2) return out

  // Direct adjacency (same level, 0 connector tiles)
  if (dist === 1) {
    if (absDlv !== 0) return out
    const d = dirBetween(ax, az, bx, bz)
    return [{ tiles: [], firstDir: d, lastDir: d }]
  }

  const straight = ax === bx || az === bz
  const legsList: PathStep[][] = straight
    ? [buildLegCells(ax, az, bx, bz, true)]
    : [buildLegCells(ax, az, bx, bz, true), buildLegCells(ax, az, bx, bz, false)]

  const makeFromRamps = (cells: PathStep[], rampIndices: number[]): CandidatePath | null => {
    const n = cells.length
    const full: PathStep[] = [{ x: ax, z: az }, ...cells, { x: bx, z: bz }]
    const firstDir = dirBetween(full[0].x, full[0].z, full[1].x, full[1].z)
    const lastDir = dirBetween(full[n].x, full[n].z, full[n + 1].x, full[n + 1].z)
    const rampSet = new Set(rampIndices)
    const step = dlv > 0 ? 1 : -1
    const tiles: CityTile[] = []
    let curLv = lvA
    for (let i = 0; i < n; i++) {
      const prev = full[i], cur = full[i + 1], next = full[i + 2]
      const dIn = dirBetween(prev.x, prev.z, cur.x, cur.z)
      const dOut = dirBetween(cur.x, cur.z, next.x, next.z)
      if (rampSet.has(i)) {
        // Ramp must be straight!
        if (dIn !== dOut) return null
        const lowLv = step > 0 ? curLv : curLv - 1
        const highDir = step > 0 ? dOut : OPP[dOut]
        tiles.push({
          type: 'ramp', r: highDir, x: cur.x, z: cur.z, y: protoTileY(lowLv), level: lowLv,
          ...(lat ? { lat: 1 as const } : {}), role: 'ramp',
        })
        curLv += step
      } else {
        const tf = tileForOpenings(new Set<Dir>([OPP[dIn], dOut]))
        if (!tf) return null
        tiles.push({
          type: tf.type, r: tf.r, x: cur.x, z: cur.z, y: protoTileY(curLv), level: curLv,
          ...(lat ? { lat: 1 as const } : {}), role: 'bridge',
        })
      }
    }
    if (curLv !== lvB) return null
    return { tiles, firstDir, lastDir }
  }

  for (const cells of legsList) {
    const n = cells.length
    if (absDlv === 0) {
      const p = makeFromRamps(cells, [])
      if (p) out.push(p)
    } else if (absDlv === 1) {
      // Try placing the single ramp at each straight cell along the path (prefer middle / near ends).
      const order: number[] = []
      const mid = Math.floor(n / 2)
      order.push(mid)
      for (let off = 1; off < n; off++) {
        if (mid - off >= 0) order.push(mid - off)
        if (mid + off < n) order.push(mid + off)
      }
      for (const ri of order) {
        const p = makeFromRamps(cells, [ri])
        if (p) out.push(p)
      }
    } else if (absDlv === 2 && n >= 3) {
      // Two ramps separated by at least 1 flat landing tile!
      for (let r1 = 0; r1 <= n - 3; r1++) {
        for (let r2 = r1 + 2; r2 < n; r2++) {
          const p = makeFromRamps(cells, [r1, r2])
          if (p) out.push(p)
        }
      }
    }
  }
  return out
}

export function planCityBuildings(plan: VerticalPrototypePlan): CityPlan {
  // Idempotent: open multi-hole cisterns into continuous pools before any city tile, cap or wall is planned.
  if (plan.pools?.length) carveContinuousCisterns(plan.tiles, plan.pools, [
    plan.spawn, ...Object.values(plan.bowls), ...(plan.extraLayers?.map(e => e.bowl) ?? []), ...Object.values(plan.orbs), ...(plan.extraLayers?.map(e => e.orb) ?? []), ...(plan.courts ?? []),
  ])
  const cfg = CONFIG.cityBuildings
  const stats: CityStats = {
    candidates: 0, buildings: 0, courtyardBuildings: 0, assembledBuildings: 0, connectedBuildings: 0,
    assembled2x2: 0, assembled2x3: 0, assembledTiles: 0, bridgeTiles: 0, rampTiles: 0,
    junctionsUpgraded: 0, buildingLinks: 0, caps: 0,
    buildingsSkippedUndercrossing: 0, buildingsSkippedReserved: 0,
    bowlsWalled: 0, pedestalsWalled: 0, landmarkWalls: 0, buildingWalls: 0, wallsShortened: 0,
    wallsSkippedUndercrossing: 0, roofRaises: {}, roofTops: {}, roofsLoweredByUpperPath: 0, cisternsReplaced: 0,
    ruins: 0, ruinSwaps: 0, ruinSpurs: 0, ruinSwapMaze: 0, ruinSwapBridge: 0, ruinA: 0, ruinB: 0,
    sunkenCourts: 0, raisedPavilions: 0, enclosedRoofs: 0, pavilionsSkippedClearance: 0,
  }
  const pools = plan.pools ?? []
  if (!cfg.enabled) return { walls: [], roofs: [], tiles: [], upgrades: [], pools, stats, ruins: [] }
  const cisternHoleKeys = new Set<string>(
    pools.flatMap(p => p.holes.map(h => h.corner.lat + ':' + h.corner.a + ':' + h.corner.b))
  )
  const cisternPoolBoxes: WalkBox[] = pools.flatMap(p =>
    p.pools.map(q => ({ x0: q.x - q.sx / 2, x1: q.x + q.sx / 2, z0: q.z - q.sz / 2, z1: q.z + q.sz / 2 }))
  )

  const tiles = plan.tiles
  const walls: CityWall[] = []
  const roofs: CityRoof[] = []
  const built: CityTile[] = []
  const upgrades: CityTileUpgrade[] = []
  const wallKeys = new Set<string>()
  const addWall = (w: CityWall) => {
    const key = [w.x.toFixed(1), w.y.toFixed(1), w.z.toFixed(1), w.r].join(':')
    if (wallKeys.has(key)) return false
    wallKeys.add(key)
    walls.push(w)
    return true
  }
  const noteTop = (top: number) => { const k = top.toFixed(2); stats.roofTops[k] = (stats.roofTops[k] ?? 0) + 1 }

  const bowls = [...Object.values(plan.bowls), ...(plan.extraLayers?.map(e => e.bowl) ?? [])]
  const courts = plan.courts ?? []
  const reserved = [
    ...bowls, ...courts,
    ...Object.values(plan.orbs).map(o => ({ x: o.x, z: o.z })),
    ...(plan.extraLayers?.map(e => e.orb) ?? []).map(o => ({ x: o.x, z: o.z })),
    ...(plan.extraLayers?.map(e => e.orb) ?? []).map(o => ({ x: o.x, z: o.z })),
    { x: plan.spawn.x, z: plan.spawn.z },
  ]
  const landmarks: Array<{ x: number; z: number; top: number; kind: 'bowl' | 'pedestal' }> = [
    ...(cfg.wallUnderBowls ? bowls.map(b => ({ x: b.x, z: b.z, top: b.top, kind: 'bowl' as const })) : []),
    ...(cfg.wallUnderPedestals ? courts.map(c => ({ x: c.x, z: c.z, top: c.top, kind: 'pedestal' as const })) : []),
  ]
  const landmarkPts = landmarks.map(l => ({ x: l.x, z: l.z }))

  // Playable landmark interiors that tileWalkBoxes does not cover: the 44 x 44 m bowl and pedestal holes, plus the
  // spawn area. A building tile pier is a solid column down to the ground, so any XZ overlap is rejected at any height.
  const LM_MARGIN = 6
  const SPAWN_HALF = 16
  const exclusionBoxes: Array<{ name: string; box: WalkBox }> = [
    ...bowls.map((b, i) => ({ name: 'bowl' + i, box: { x0: b.x - 22 - LM_MARGIN, x1: b.x + 22 + LM_MARGIN, z0: b.z - 22 - LM_MARGIN, z1: b.z + 22 + LM_MARGIN } })),
    ...courts.map((c, i) => ({ name: 'pedestal' + i, box: { x0: c.x - 22 - LM_MARGIN, x1: c.x + 22 + LM_MARGIN, z0: c.z - 22 - LM_MARGIN, z1: c.z + 22 + LM_MARGIN } })),
    { name: 'spawn', box: { x0: plan.spawn.x - SPAWN_HALF, x1: plan.spawn.x + SPAWN_HALF, z0: plan.spawn.z - SPAWN_HALF, z1: plan.spawn.z + SPAWN_HALF } },
  ]
  const hitsExclusion = (b: WalkBox) => exclusionBoxes.some(e => overlaps(b, e.box, 0))

  const centers = tiles.map(t => ({ t, ...cellCenter(t.lat ? 1 : 0, t.x, t.z) }))
  const at = (lat: number, x: number, z: number) => tiles.find(t => (t.lat ? 1 : 0) === lat && t.x === x && t.z === z)
  /** Side of a hole framed by two rim tiles at the same level, joined by arms along that side. */
  const sideFramed = (lat: number, p: Placed | undefined, q: Placed | undefined, dp: number, dq: number, lv: number) =>
    !!p && !!q && p.type !== 'ramp' && q.type !== 'ramp' && levelOf(p) === lv && levelOf(q) === lv
    && openingsAt(p.type, p.r).has(dp as 0) && openingsAt(q.type, q.r).has(dq as 0)

  // ── 1. Existing courtyards: framed holes capped flush at their rim level (walls fitted in final pass) ──
  type Cand = { lat: 0 | 1; a: number; b: number; x: number; z: number; rimTop: number; framed: number; sides: SideName[]; order: number }
  const cands: Cand[] = []
  const minX = Math.min(...centers.map(c => c.x)) - CELL
  const maxX = Math.max(...centers.map(c => c.x)) + CELL
  const minZ = Math.min(...centers.map(c => c.z)) - CELL
  const maxZ = Math.max(...centers.map(c => c.z)) + CELL
  for (const lat of [0, 1] as const) {
    for (let a = -20; a <= 24; a++) for (let b = -20; b <= 24; b++) {
      const cx = holeX(lat, a), cz = holeX(lat, b)
      if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) continue
      if (cisternHoleKeys.has(lat + ':' + a + ':' + b)) continue
      const [sw, se, nw, ne] = ringCells(a, b).map(([x, z]) => at(lat, x, z))
      const around = [sw, se, nw, ne].filter((t): t is Placed => !!t)
      if (around.length < 3) continue
      const freq = new Map<number, number>()
      for (const t of around) if (t.type !== 'ramp') freq.set(levelOf(t), (freq.get(levelOf(t)) ?? 0) + 1)
      let rimLevel = -99, best = 0
      for (const [lv, n] of freq) if (n > best || (n === best && lv > rimLevel)) { rimLevel = lv; best = n }
      if (best < 3) continue
      const sides: SideName[] = []
      if (sideFramed(lat, sw, nw, 0, 2, rimLevel)) sides.push('W')
      if (sideFramed(lat, se, ne, 0, 2, rimLevel)) sides.push('E')
      if (sideFramed(lat, sw, se, 1, 3, rimLevel)) sides.push('S')
      if (sideFramed(lat, nw, ne, 1, 3, rimLevel)) sides.push('N')
      if (sides.length < 3) continue
      const rimTop = protoDeckTopY(rimLevel)
      const interior: WalkBox = { x0: cx - 21.5, x1: cx + 21.5, z0: cz - 21.5, z1: cz + 21.5 }
      let blocked = false
      for (const { t } of centers) {
        if (!tileWalkBoxes(t).some(bx => overlaps(bx, interior))) continue
        if (deckTopOf(t) > rimTop - CAP_DEPTH - 0.5) { blocked = true; break }
      }
      if (blocked) continue
      if (reserved.some(p => Math.hypot(p.x - cx, p.z - cz) < cfg.landmarkClear)) { stats.buildingsSkippedReserved++; continue }
      if (plan.lilypads.some(p => Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz)) < 22 + p.diameter / 2)) { stats.buildingsSkippedReserved++; continue }
      cands.push({ lat, a, b, x: cx, z: cz, rimTop, framed: sides.length, sides, order: hash01(plan.seed ^ 0x51f1, lat, a, b) })
    }
  }
  stats.candidates = cands.length
  cands.sort((p, q) => q.framed - p.framed || p.order - q.order)

  const courtyardSpecs: Array<{ x: number; z: number; rimTop: number; lat: 0 | 1; sides: SideName[] }> = []
  for (const c of cands) {
    if (stats.courtyardBuildings >= cfg.maxCourtyards) break
    if (landmarkPts.some(l => Math.hypot(l.x - c.x, l.z - c.z) < 4)) continue
    if (hitsExclusion({ x0: c.x - 22, x1: c.x + 22, z0: c.z - 22, z1: c.z + 22 })) continue
    // Never cap an opposite-lattice hole that sits over an open cistern basin (e.g. an inner-corner column square).
    if (cisternPoolBoxes.some(cb => overlaps({ x0: c.x - 22, x1: c.x + 22, z0: c.z - 22, z1: c.z + 22 }, cb, 0))) continue
    if (!insideFogRing({ x0: c.x - 42, x1: c.x + 42, z0: c.z - 42, z1: c.z + 42 })) continue
    courtyardSpecs.push({ x: c.x, z: c.z, rimTop: c.rimTop, lat: c.lat, sides: c.sides })
    roofs.push({ x: c.x, z: c.z, top: c.rimTop, raise: 0, lat: c.lat, a: c.a, b: c.b, src: FLAT_SRC, bottomY: c.rimTop - DECK_TOP - CAP_DEPTH, kind: 'courtyard', typology: 'flat', enclosedSides: 0 })
    stats.roofRaises[0] = (stats.roofRaises[0] ?? 0) + 1
    noteTop(c.rimTop)
    stats.courtyardBuildings++
    stats.buildings++
  }

  // ── 2. Live collision & anchor state for organic connected building growth ──
  const allTiles: Placed[] = [...tiles]
  const occupiedCells = new Set<string>(allTiles.map(t => (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z))
  const allCaps: Array<{ x: number; z: number; top: number }> = roofs.map(r => ({ x: r.x, z: r.z, top: r.top }))
  const used: WalkBox[] = roofs.map(r => ({ x0: r.x - 22, x1: r.x + 22, z0: r.z - 22, z1: r.z + 22 }))
  const placedFootprints: WalkBox[] = []

  interface Anchor {
    source: 'maze' | 'city'
    /** Index into plan.tiles (if maze) or built (if city). */
    srcIdx: number
    /** Index into allTiles. */
    allIdx: number
    lat: 0 | 1
    x: number
    z: number
    level: number
    /** -1 for maze tiles, >= 0 for assembled building index. */
    groupId: number
  }
  const anchors: Anchor[] = []
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]
    if (t.type === 'ramp' || t.type === 'end' || t.kind === 'transition-b') continue
    anchors.push({ source: 'maze', srcIdx: i, allIdx: i, lat: t.lat ? 1 : 0, x: t.x, z: t.z, level: levelOf(t), groupId: -1 })
  }

  /** Validate a single placed tile against all existing tiles, caps, exclusions, lilypads and fog ring. */
  const tileClear = (
    cand: Placed,
    extraTiles: Placed[],
    extraCaps: Array<{ x: number; z: number; top: number }>,
    ignoreAllIdx = -1,
    ignoreExtraIdx = -1,
  ): boolean => {
    const lat: 0 | 1 = cand.lat ? 1 : 0
    const c = cellCenter(lat, cand.x, cand.z)
    if (!insideFogRing({ x0: c.x - 32, x1: c.x + 32, z0: c.z - 32, z1: c.z + 32 })) return false
    const boxes = tileWalkBoxes(cand)
    const pier = boxes[0]
    if (boxes.some(bx => hitsExclusion(bx))) return false
    if (plan.lilypads.some(p => Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) < 32 + p.diameter / 2)) return false

    const candTop = deckTopOf(cand)
    const candLow = cand.y
    for (const pool of pools) {
      for (const q of pool.pools) {
        const cb: WalkBox = { x0: q.x - q.sx / 2, x1: q.x + q.sx / 2, z0: q.z - q.sz / 2, z1: q.z + q.sz / 2 }
        if (!boxes.some(bx => overlaps(bx, cb, 0.2))) continue
        if (candTop <= pool.walkTopY + 0.5 || candLow - ARCH_BAND < pool.walkTopY + cfg.headroom) return false
      }
    }

    const checkCaps = (caps: Array<{ x: number; z: number; top: number }>) => {
      for (const cap of caps) {
        const cf: WalkBox = { x0: cap.x - 21.8, x1: cap.x + 21.8, z0: cap.z - 21.8, z1: cap.z + 21.8 }
        if (overlaps(pier, cf, 0.2)) return false
        if (boxes.some(bx => overlaps(bx, cf, 0.2))) {
          if (candTop > cap.top - CAP_DEPTH - 0.5 && candLow - ARCH_BAND < cap.top + cfg.headroom) return false
        }
      }
      return true
    }
    if (!checkCaps(allCaps) || !checkCaps(extraCaps)) return false

    const checkAgainst = (m: Placed): boolean => {
      const mLat: 0 | 1 = m.lat ? 1 : 0
      if (mLat === lat && m.x === cand.x && m.z === cand.z) return false
      const mb = tileWalkBoxes(m)
      const mPier = mb[0]
      if (overlaps(pier, mPier, 0.5)) return false
      if (mLat !== lat && crossLatticeConflicts([m, cand]).length > 0) return false
      if (mb.some(q => boxes.some(bx => overlaps(bx, q, 0.5)))) {
        const mTop = deckTopOf(m)
        if (mTop > candTop + 0.5) {
          if (boxes.some(bx => overlaps(bx, mPier, 0.5))) return false
          if (m.y - ARCH_BAND < candTop + cfg.headroom) return false
        } else if (candTop > mTop + 0.5) {
          if (mb.some(q => overlaps(q, pier, 0.5))) return false
          if (candLow - ARCH_BAND < mTop + cfg.headroom) return false
        } else {
          return false
        }
      }
      return true
    }

    for (let i = 0; i < allTiles.length; i++) {
      if (i === ignoreAllIdx) continue
      if (!checkAgainst(allTiles[i])) return false
    }
    for (let i = 0; i < extraTiles.length; i++) {
      if (i === ignoreExtraIdx) continue
      if (!checkAgainst(extraTiles[i])) return false
    }
    return true
  }

  /** Validate all tiles & caps of a candidate assembled building against existing world state. */
  const buildingClear = (bt: CityTile[], caps: Array<{ x: number; z: number; top: number }>, roofTop: number): boolean => {
    const btPlaced = bt.map(toPlaced)
    for (let i = 0; i < btPlaced.length; i++) {
      const p = btPlaced[i]
      if (occupiedCells.has((p.lat ? 1 : 0) + ',' + p.x + ',' + p.z)) return false
      if (!tileClear(p, [], [])) return false
    }
    for (const cap of caps) {
      const foot: WalkBox = { x0: cap.x - 21.8, x1: cap.x + 21.8, z0: cap.z - 21.8, z1: cap.z + 21.8 }
      if (hitsExclusion(foot)) return false
      if (cisternPoolBoxes.some(cb => overlaps(foot, cb, 0))) return false
      for (const m of allTiles) {
        if (!tileWalkBoxes(m).some(q => overlaps(q, foot))) continue
        const mTop = deckTopOf(m)
        if (mTop > roofTop - CAP_DEPTH - 0.5 && mTop < roofTop + STEP * 2.5) {
          if (mTop > roofTop + 0.5 && m.y - ARCH_BAND >= roofTop + 2) continue
          return false
        }
      }
      if (landmarkPts.some(l => Math.hypot(l.x - cap.x, l.z - cap.z) < cfg.landmarkClear)) return false
      if (reserved.some(p => Math.hypot(p.x - cap.x, p.z - cap.z) < cfg.landmarkClear)) return false
      if (plan.lilypads.some(p => Math.max(Math.abs(p.x - cap.x), Math.abs(p.z - cap.z)) < 64 + p.diameter / 2)) return false
    }
    return true
  }

  interface LinkPlan {
    anchor: Anchor
    anchorUp: { type: TileType; r: number }
    rimIdx: number
    rimUp: { type: TileType; r: number }
    pathTiles: CityTile[]
    cost: number
  }

  /** Find the lowest-cost valid bridge or ramp connection from any compatible anchor to any rim tile of bt. */
  const findBestLink = (
    lat: 0 | 1,
    bt: CityTile[],
    caps: Array<{ x: number; z: number; top: number }>,
    level: number,
    maxDist: number,
    maxDeltaLv: number,
    excludeGroupId = -999,
    excludeRimIdx = -1,
    excludeAnchorAllIdx = -1,
  ): LinkPlan | null => {
    const btPlaced = bt.map(toPlaced)
    const btKeys = new Set(bt.map(t => t.x + ',' + t.z))

    // Pre-collect nearby compatible (anchor, rimIdx) pairs
    type Pair = { anchor: Anchor; rimIdx: number; dist: number; absDlv: number }
    const pairs: Pair[] = []
    for (const a of anchors) {
      if (a.lat !== lat) continue
      if (a.groupId === excludeGroupId || a.allIdx === excludeAnchorAllIdx) continue
      const absDlv = Math.abs(level - a.level)
      if (absDlv > maxDeltaLv) continue
      const aTile = allTiles[a.allIdx]
      if (aTile.type === 'cross' || aTile.type === 'ramp' || aTile.type === 'end' || aTile.kind === 'transition-b') continue
      for (let bi = 0; bi < bt.length; bi++) {
        if (bi === excludeRimIdx) continue
        if (bt[bi].type === 'cross') continue
        const dist = Math.abs(bt[bi].x - a.x) + Math.abs(bt[bi].z - a.z)
        if (dist === 0 || dist > maxDist) continue
        if (absDlv === 1 && dist < 2) continue
        if (absDlv === 2 && dist < 4) continue
        pairs.push({ anchor: a, rimIdx: bi, dist, absDlv })
      }
    }
    if (!pairs.length) return null
    pairs.sort((p, q) => (p.absDlv * 3 + p.dist) - (q.absDlv * 3 + q.dist))

    let best: LinkPlan | null = null
    const limit = Math.min(pairs.length, 48)
    for (let pi = 0; pi < limit; pi++) {
      const { anchor, rimIdx, dist, absDlv } = pairs[pi]
      const minPossibleCost = (dist - 1) * 10 + absDlv * 6
      if (best && minPossibleCost >= best.cost) continue

      const aTile = allTiles[anchor.allIdx]
      const bTile = btPlaced[rimIdx]
      const candPaths = buildConnectorPaths(lat, anchor.x, anchor.z, anchor.level, bTile.x, bTile.z, level)
      for (const cp of candPaths) {
        const anchorUp = canUpgradeTile(aTile, cp.firstDir)
        if (!anchorUp) continue
        const rimUp = canUpgradeTile(bTile, OPP[cp.lastDir])
        if (!rimUp) continue

        // Fast occupancy check on all path cells
        let cellClash = false
        for (const pt of cp.tiles) {
          if (occupiedCells.has(lat + ',' + pt.x + ',' + pt.z) || btKeys.has(pt.x + ',' + pt.z)) { cellClash = true; break }
        }
        if (cellClash) continue

        // Build upgraded copies of anchor and rim, plus placed path tiles
        const aUpPlaced: Placed = { ...aTile, type: anchorUp.type, r: anchorUp.r }
        const bUpPlaced: Placed = { ...bTile, type: rimUp.type, r: rimUp.r }
        const pathPlaced = cp.tiles.map(toPlaced)
        const btUpdated = btPlaced.map((p, idx) => idx === rimIdx ? bUpPlaced : p)

        // Validate every path tile
        let ok = true
        for (let k = 0; k < pathPlaced.length; k++) {
          const others = [...btUpdated, ...pathPlaced.slice(0, k)]
          if (!tileClear(pathPlaced[k], others, caps, anchor.allIdx)) { ok = false; break }
        }
        if (!ok) continue

        // Validate upgraded anchor (new arm must not collide with anything)
        const extraForAnchor = [...btUpdated, ...pathPlaced]
        if (!tileClear(aUpPlaced, extraForAnchor, caps, anchor.allIdx)) continue

        // Validate upgraded rim tile
        const extraForRim = [aUpPlaced, ...btUpdated.filter((_, idx) => idx !== rimIdx), ...pathPlaced]
        if (!tileClear(bUpPlaced, extraForRim, caps, anchor.allIdx)) continue

        const cost = cp.tiles.length * 10 + absDlv * 6
          + (anchorUp.type === 'cross' ? 4 : 0) + (rimUp.type === 'cross' ? 3 : 0)
          + (anchor.source === 'city' ? 1 : 0)
        if (!best || cost < best.cost) {
          best = { anchor, anchorUp, rimIdx, rimUp, pathTiles: cp.tiles, cost }
        }
      }
    }
    return best
  }

  /** Apply a validated anchor upgrade (to maze plan.tiles or an already-placed city tile). */
  const commitAnchorUpgrade = (anchor: Anchor, up: { type: TileType; r: number }) => {
    const prev = allTiles[anchor.allIdx].type
    allTiles[anchor.allIdx] = { ...allTiles[anchor.allIdx], type: up.type, r: up.r }
    if (anchor.source === 'maze') {
      tiles[anchor.srcIdx].type = up.type
      tiles[anchor.srcIdx].r = up.r
      upgrades.push({ index: anchor.srcIdx, from: prev, to: up.type, r: up.r })
      stats.junctionsUpgraded++
    } else {
      built[anchor.srcIdx].type = up.type
      built[anchor.srcIdx].r = up.r
    }
  }

  // ── 3. Candidate assembled building slots ──
  const levelChoices = [2, 4, 6, 8, 10, 12, 13, 14]
  type Slot = { lat: 0 | 1; a: number; b: number; shape: number; order: number; cx: number; cz: number }
  const slots: Slot[] = []
  for (const lat of [0, 1] as const) {
    for (let a = -20; a <= 24; a++) for (let b = -20; b <= 24; b++) {
      for (let s = 0; s < SHAPES.length; s++) {
        const shape = SHAPES[s]
        const hx = shape.holes.map(([dx]) => holeX(lat, a + dx))
        const hz = shape.holes.map(([, dz]) => holeX(lat, b + dz))
        const cx = hx.reduce((p, q) => p + q, 0) / hx.length, cz = hz.reduce((p, q) => p + q, 0) / hz.length
        const m = cfg.assembledMargin * CELL
        if (Math.min(...hx) < minX - m || Math.max(...hx) > maxX + m || Math.min(...hz) < minZ - m || Math.max(...hz) > maxZ + m) continue
        if (!insideFogRing(footprintOf(lat, shape, a, b))) continue
        slots.push({ lat, a, b, shape: s, order: hash01(plan.seed ^ 0x7f4a, lat * 7 + s, a, b), cx, cz })
      }
    }
  }

  const buildingSpecs: Array<{
    lat: 0 | 1; roofTop: number
    extWalls: Array<{ side: SideName; base: { x: number; z: number; r: number } }>
  }> = []

  const tryPlaceConnected = (slot: Slot, level: number): boolean => {
    const shape = SHAPES[slot.shape]
    const lat = slot.lat
    const y = protoTileY(level)
    const roofTop = protoDeckTopY(level)
    const bt: CityTile[] = shape.tiles.map(t => ({
      type: t.type, r: t.r, x: slot.a + t.dx, z: slot.b + t.dz, y, level,
      ...(lat ? { lat: 1 as const } : {}), role: 'building',
    }))
    const caps = shape.holes.map(([dx, dz]) => ({ a: slot.a + dx, b: slot.b + dz, x: holeX(lat, slot.a + dx), z: holeX(lat, slot.b + dz), top: roofTop }))
    const fp: WalkBox = {
      x0: Math.min(...caps.map(c => c.x)) - 42, x1: Math.max(...caps.map(c => c.x)) + 42,
      z0: Math.min(...caps.map(c => c.z)) - 42, z1: Math.max(...caps.map(c => c.z)) + 42,
    }
    const gap = cfg.assembledGap
    const fpGap: WalkBox = { x0: fp.x0 - gap, x1: fp.x1 + gap, z0: fp.z0 - gap, z1: fp.z1 + gap }
    if (placedFootprints.some(u => overlaps(u, fpGap))) return false
    if (used.some(u => overlaps(u, fp))) return false
    if (!buildingClear(bt, caps, roofTop)) return false

    const link = findBestLink(lat, bt, caps, level, 6, 2)
    if (!link) return false

    // Apply primary link
    const groupId = stats.assembledBuildings
    commitAnchorUpgrade(link.anchor, link.anchorUp)
    bt[link.rimIdx].type = link.rimUp.type
    bt[link.rimIdx].r = link.rimUp.r

    const btStartBuilt = built.length
    const btStartAll = allTiles.length
    for (const t of bt) {
      built.push(t)
      allTiles.push(toPlaced(t))
      occupiedCells.add(lat + ',' + t.x + ',' + t.z)
    }
    for (const pt of link.pathTiles) {
      built.push(pt)
      allTiles.push(toPlaced(pt))
      occupiedCells.add(lat + ',' + pt.x + ',' + pt.z)
      if (pt.type === 'ramp') stats.rampTiles++; else stats.bridgeTiles++
    }
    stats.buildingLinks++



    // Add all rim tiles of this connected building as new anchors so future buildings can chain & terrace off it!
    for (let i = 0; i < bt.length; i++) {
      anchors.push({
        source: 'city', srcIdx: btStartBuilt + i, allIdx: btStartAll + i,
        lat, x: bt[i].x, z: bt[i].z, level, groupId,
      })
    }

    // Record caps and exterior walls (walls fitted in final pass against complete tile set)
    for (const c of caps) {
      roofs.push({ x: c.x, z: c.z, top: roofTop, raise: level - 6, lat, a: c.a, b: c.b, src: FLAT_SRC, bottomY: roofTop - DECK_TOP - CAP_DEPTH, kind: 'assembled', typology: 'flat', enclosedSides: 0, ...(shape.holes.length > 1 ? { multiHole: true } : {}) })
      allCaps.push({ x: c.x, z: c.z, top: roofTop })
      stats.caps++
    }
    const own = new Set(bt.map(t => t.x + ',' + t.z))
    const extWalls: Array<{ side: SideName; base: { x: number; z: number; r: number } }> = []
    for (const c of caps) {
      const sides: Array<[SideName, Array<[number, number]>]> = [
        ['W', [[c.a - 1, c.b - 1], [c.a - 1, c.b]]],
        ['E', [[c.a, c.b - 1], [c.a, c.b]]],
        ['S', [[c.a - 1, c.b - 1], [c.a, c.b - 1]]],
        ['N', [[c.a - 1, c.b], [c.a, c.b]]],
      ]
      for (const [side, cells] of sides) {
        if (!cells.every(([x, z]) => own.has(x + ',' + z))) continue
        const beyond = cells.map(([x, z]): [number, number] => side === 'W' ? [x - 1, z] : side === 'E' ? [x + 1, z] : side === 'S' ? [x, z - 1] : [x, z + 1])
        if (beyond.some(([x, z]) => own.has(x + ',' + z))) continue
        extWalls.push({ side, base: sideWall(c.x, c.z, side) })
      }
    }
    buildingSpecs.push({ lat, roofTop, extWalls })

    placedFootprints.push(fp)
    stats.assembledTiles += bt.length
    stats.assembledBuildings++
    stats.connectedBuildings++
    if (shape.kind === '2x2') stats.assembled2x2++; else stats.assembled2x3++
    stats.buildings++
    noteTop(roofTop)
    return true
  }

  /** Nearest compatible anchor distance (in cells) for ordering candidate slots organically near the network. */
  const nearestAnchorDist = (slot: Slot, level: number): number => {
    let best = 999
    for (const a of anchors) {
      if (a.lat !== slot.lat) continue
      const dlv = Math.abs(level - a.level)
      if (dlv > 2) continue
      const d = Math.abs(slot.a - a.x) + Math.abs(slot.b - a.z) + dlv * 2
      if (d < best) best = d
    }
    return best
  }

  // Iterative organic growth: balance all 5 snapped heights while chaining rooftops off the maze and each other.
  const levelUse = new Map<number, number>()
  const usedSlots = new Set<number>()
  for (let round = 0; round < cfg.maxAssembled; round++) {
    if (stats.assembledBuildings >= cfg.maxAssembled) break
    const hasLv7 = anchors.some(a => a.level === 7)
    const orderedLevels = [...levelChoices].sort((p, q) => {
      if (!hasLv7 && p === 8 && q === 7) return 1
      if (!hasLv7 && p === 7 && q === 8) return -1
      return (levelUse.get(p) ?? 0) - (levelUse.get(q) ?? 0) || p - q
    })
    let placedOne = false
    for (const lv of orderedLevels) {
      // Score remaining slots by proximity to compatible anchors + seeded jitter for organic clustering
      const ranked: Array<{ idx: number; score: number }> = []
      for (let i = 0; i < slots.length; i++) {
        if (usedSlots.has(i)) continue
        const nd = nearestAnchorDist(slots[i], lv)
        if (nd > 8) continue
        // Reward slots that stack vertically over lower maze tiles instead of sprawling outward.
        const sl = slots[i]
        let underMaze = 0
        for (const c of centers) {
          if (Math.abs(c.x - sl.cx) <= CELL * 1.1 && Math.abs(c.z - sl.cz) <= CELL * 1.1) underMaze++
        }
        ranked.push({ idx: i, score: nd - Math.min(underMaze, 4) * 1.6 + sl.order * 2.5 })
      }
      ranked.sort((p, q) => p.score - q.score)
      for (const r of ranked) {
        if (tryPlaceConnected(slots[r.idx], lv)) {
          usedSlots.add(r.idx)
          levelUse.set(lv, (levelUse.get(lv) ?? 0) + 1)
          placedOne = true
          break
        }
      }
      if (placedOne) break
    }
    if (!placedOne) break
  }

  // ── 3b. Promenade loops: add a few short secondary skybridges/ramps between distinct buildings or back to the maze ──
  const linkedPairs = new Set<string>()
  const pairKey = (g1: number, g2: number) => g1 < g2 ? g1 + ':' + g2 : g2 + ':' + g1
  const maxLoops = 6
  let loopsAdded = 0
  for (let g = 0; g < stats.assembledBuildings && loopsAdded < maxLoops; g++) {
    const groupAnchors = anchors.filter(a => a.groupId === g)
    if (!groupAnchors.length) continue
    const lat = groupAnchors[0].lat
    const level = groupAnchors[0].level
    let bestLoop: {
      a: Anchor; aUp: { type: TileType; r: number }
      b: Anchor; bUp: { type: TileType; r: number }
      pathTiles: CityTile[]; cost: number
    } | null = null

    for (const a of groupAnchors) {
      const aTile = allTiles[a.allIdx]
      if (aTile.type === 'cross') continue
      for (const b of anchors) {
        if (b.lat !== lat || b.groupId === g) continue
        if (linkedPairs.has(pairKey(g, b.groupId))) continue
        const absDlv = Math.abs(level - b.level)
        if (absDlv > 1) continue
        const bTile = allTiles[b.allIdx]
        if (bTile.type === 'cross' || bTile.type === 'ramp' || bTile.type === 'end' || bTile.kind === 'transition-b') continue
        const dist = Math.abs(b.x - a.x) + Math.abs(b.z - a.z)
        if (dist === 0 || dist > 3 || (absDlv === 1 && dist < 2)) continue
        const minCost = (dist - 1) * 10 + absDlv * 6
        if (bestLoop && minCost >= bestLoop.cost) continue

        for (const cp of buildConnectorPaths(lat, a.x, a.z, a.level, b.x, b.z, b.level)) {
          const aUp = canUpgradeTile(aTile, cp.firstDir)
          if (!aUp) continue
          const bUp = canUpgradeTile(bTile, OPP[cp.lastDir])
          if (!bUp) continue
          if (cp.tiles.some(pt => occupiedCells.has(lat + ',' + pt.x + ',' + pt.z))) continue

          const aUpPlaced: Placed = { ...aTile, type: aUp.type, r: aUp.r }
          const bUpPlaced: Placed = { ...bTile, type: bUp.type, r: bUp.r }
          const pathPlaced = cp.tiles.map(toPlaced)

          let ok = true
          for (let k = 0; k < pathPlaced.length; k++) {
            const others = [aUpPlaced, bUpPlaced, ...pathPlaced.slice(0, k)]
            if (!tileClear(pathPlaced[k], others, [], a.allIdx, -1) || !tileClear(pathPlaced[k], others, [], b.allIdx, -1)) {
              ok = false; break
            }
          }
          if (!ok) continue
          // Validate both upgraded endpoints against allTiles (excluding themselves) + path tiles + other endpoint
          const checkEnd = (endP: Placed, selfIdx: number, otherP: Placed, otherIdx: number): boolean => {
            const boxes = tileWalkBoxes(endP)
            const pier = boxes[0]
            if (boxes.some(bx => hitsExclusion(bx))) return false
            const endTop = deckTopOf(endP)
            for (let i = 0; i < allTiles.length; i++) {
              if (i === selfIdx || i === otherIdx) continue
              const m = allTiles[i]
              if ((m.lat ? 1 : 0) !== lat && crossLatticeConflicts([m, endP]).length > 0) return false
              const mb = tileWalkBoxes(m)
              if (overlaps(pier, mb[0], 0.5)) return false
              if (mb.some(q => boxes.some(bx => overlaps(bx, q, 0.5)))) {
                const mTop = deckTopOf(m)
                if (mTop > endTop + 0.5) {
                  if (boxes.some(bx => overlaps(bx, mb[0], 0.5)) || m.y - ARCH_BAND < endTop + cfg.headroom) return false
                } else if (endTop > mTop + 0.5) {
                  if (mb.some(q => overlaps(q, pier, 0.5)) || endP.y - ARCH_BAND < mTop + cfg.headroom) return false
                } else return false
              }
            }
            for (const m of [otherP, ...pathPlaced]) {
              const mb = tileWalkBoxes(m)
              if (overlaps(pier, mb[0], 0.5)) return false
              if (mb.some(q => boxes.some(bx => overlaps(bx, q, 0.5)))) {
                const mTop = deckTopOf(m)
                if (mTop > endTop + 0.5) {
                  if (boxes.some(bx => overlaps(bx, mb[0], 0.5)) || m.y - ARCH_BAND < endTop + cfg.headroom) return false
                } else if (endTop > mTop + 0.5) {
                  if (mb.some(q => overlaps(q, pier, 0.5)) || endP.y - ARCH_BAND < mTop + cfg.headroom) return false
                } else return false
              }
            }
            return true
          }
          if (!checkEnd(aUpPlaced, a.allIdx, bUpPlaced, b.allIdx)) continue
          if (!checkEnd(bUpPlaced, b.allIdx, aUpPlaced, a.allIdx)) continue

          const cost = cp.tiles.length * 10 + absDlv * 6 + (aUp.type === 'cross' ? 4 : 0) + (bUp.type === 'cross' ? 4 : 0)
          if (!bestLoop || cost < bestLoop.cost) bestLoop = { a, aUp, b, bUp, pathTiles: cp.tiles, cost }
        }
      }
    }
    if (bestLoop) {
      commitAnchorUpgrade(bestLoop.a, bestLoop.aUp)
      commitAnchorUpgrade(bestLoop.b, bestLoop.bUp)
      for (const pt of bestLoop.pathTiles) {
        built.push(pt)
        allTiles.push(toPlaced(pt))
        occupiedCells.add(lat + ',' + pt.x + ',' + pt.z)
        if (pt.type === 'ramp') stats.rampTiles++; else stats.bridgeTiles++
      }
      linkedPairs.add(pairKey(g, bestLoop.b.groupId))
      stats.buildingLinks++
      loopsAdded++
    }
  }

    // ── 4. Final wall pass against the complete tile set (maze + buildings + bridges + ramps) ──
  for (const lm of landmarks) {
    let placed = 0
    for (const side of SIDES) {
      const w = fitWall(sideWall(lm.x, lm.z, side), lm.top, lm.top, latticeOf(lm.x, lm.z), allTiles, cfg.headroom, stats)
      if (!w) { stats.wallsSkippedUndercrossing++; continue }
      w.owner = lm.kind
      if (addWall(w)) placed++
    }
    if (placed) { if (lm.kind === 'bowl') stats.bowlsWalled++; else stats.pedestalsWalled++ }
    stats.landmarkWalls += placed
  }

  for (const c of courtyardSpecs) {
    for (const side of c.sides) {
      const w = fitWall(sideWall(c.x, c.z, side), c.rimTop, c.rimTop, c.lat, allTiles, cfg.headroom, stats)
      if (!w) { stats.wallsSkippedUndercrossing++; continue }
      if (hitsExclusion(cityWallBox(w, 0))) { stats.wallsSkippedUndercrossing++; continue }
      if (addWall(w)) stats.buildingWalls++
    }
  }

  for (const b of buildingSpecs) {
    for (const ew of b.extWalls) {
      const w = fitWall(ew.base, b.roofTop, b.roofTop, b.lat, allTiles, cfg.headroom, stats)
      if (!w) { stats.wallsSkippedUndercrossing++; continue }
      if (hitsExclusion(cityWallBox(w, 0))) { stats.wallsSkippedUndercrossing++; continue }
      if (addWall(w)) stats.buildingWalls++
    }
  }

  stats.caps += stats.courtyardBuildings
  stats.wallsShortened = walls.filter(w => w.shortened).length

  // Cisterns whose holes became buildings lose their water plane (buildings have no water on top).
  const keptPools = pools.filter(p => {
    const hit = p.holes.some(h => { const c = holeXZ(h); return roofs.some(r => Math.hypot(r.x - c.x, r.z - c.z) < 4) })
      || p.holes.some(h => { const c = holeXZ(h); return landmarks.some(l => Math.hypot(l.x - c.x, l.z - c.z) < 4) })
    if (hit) stats.cisternsReplaced++
    return !hit
  }).map(p => ({ ...p, pillars: countCisternPillars(p.pools, p.walkTopY, allTiles) }))
    const ruins = planRuins(plan, built, roofs, walls, stats)
  assignInfillTypologies(plan, roofs, walls, allTiles, ruins, stats)
  applyTowerAltTiles(plan, roofs, built)
  applyOrbHutAltTiles(plan, roofs, built)
  return { walls, roofs, tiles: built, upgrades, pools: keptPools, ruins, stats }
}


// ── Ruined broken-column tiles (tile32-ruin-a / tile32-ruin-b) ─────────────────────────────────────────────
export interface CityRuin {
  x: number; z: number; y: number; r: number; lat?: 1
  src: string
  variant: 0 | 1
  kind: 'swap' | 'spur'
  /** For swaps: which list the replaced connecting tile came from, and its original type. */
  from?: 'maze' | 'bridge'
  fromType?: TileType
}

/** Walkable adjacency (openings face each other at matching heights, ramps rise to their high side, transition-b joins partners). */
function walkAdjacency(list: Placed[]): number[][] {
  const cellMap = new Map<string, number>()
  list.forEach((t, i) => { const k = (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z; if (!cellMap.has(k)) cellMap.set(k, i) })
  const adj: number[][] = list.map(() => [])
  const link = (i: number, j: number) => { if (!adj[i].includes(j)) adj[i].push(j); if (!adj[j].includes(i)) adj[j].push(i) }
  for (let i = 0; i < list.length; i++) {
    const t = list[i]
    const lat = t.lat ? 1 : 0
    const lv = levelOf(t)
    if (t.kind === 'transition-b') {
      for (let j = 0; j < list.length; j++) if (j !== i && transitionPartner(t, list[j]) && levelOf(list[j]) === lv) link(i, j)
      const bd = OPP[t.r as Dir]
      const nb = cellMap.get(lat + ',' + (t.x + DX[bd]) + ',' + (t.z + DZ[bd]))
      if (nb !== undefined) link(i, nb)
      continue
    }
    const ops = openingsAt(t.type, t.r)
    const hd = highDirAt(t.type, t.r)
    for (const d of ops) {
      const nbIdx = cellMap.get(lat + ',' + (t.x + DX[d]) + ',' + (t.z + DZ[d]))
      if (nbIdx === undefined || nbIdx === i) continue
      const nb = list[nbIdx]
      const expectedLv = hd === d ? lv + 1 : lv
      const nbHd = highDirAt(nb.type, nb.r)
      const nbOps = nb.kind === 'transition-b' ? new Set<Dir>([OPP[nb.r as Dir]]) : openingsAt(nb.type, nb.r)
      const nbLvAtFace = nbHd === OPP[d] ? levelOf(nb) + 1 : levelOf(nb)
      if (!nbOps.has(OPP[d]) || nbLvAtFace !== expectedLv) continue
      link(i, nbIdx)
    }
  }
  return adj
}

function bfsFrom(adj: number[][], starts: number[]): Set<number> {
  const seen = new Set<number>(starts)
  const q = [...starts]
  for (let qi = 0; qi < q.length; qi++) for (const nb of adj[q[qi]]) if (!seen.has(nb)) { seen.add(nb); q.push(nb) }
  return seen
}

/**
 * Ruined columns: swap some non-critical connecting tiles (city skybridge / promenade-loop tiles and maze
 * connector / dead-end tiles) for a jagged broken-column pier, but only while the spawn, every remaining maze
 * tile, every descent ramp and at least roofReachMin of the assembled rooftops stay reachable on foot.
 * If swaps give fewer than minRuins, add spur ruins one cell out from a closed side of a walkway / building tile.
 */
function planRuins(
  plan: VerticalPrototypePlan, built: CityTile[], roofs: CityRoof[], walls: CityWall[], stats: CityStats,
): CityRuin[] {
  const cfg = CONFIG.cityBuildings
  const ruins: CityRuin[] = []
  stats.ruins = 0; stats.ruinSwaps = 0; stats.ruinSpurs = 0; stats.ruinA = 0; stats.ruinB = 0
  stats.ruinSwapMaze = 0; stats.ruinSwapBridge = 0
  if (!cfg.ruinsEnabled) return ruins
  const srcs = cfg.ruinSrcs
  const seed = plan.seed ^ 0x2b1d
  const maxRuins = cfg.maxRuins
  const maze = plan.tiles

  const lmPts = [
    ...[...Object.values(plan.bowls), ...(plan.extraLayers?.map(e => e.bowl) ?? [])].map(b => ({ x: b.x, z: b.z })),
    ...(plan.courts ?? []).map(c => ({ x: c.x, z: c.z })),
    ...Object.values(plan.orbs).map(o => ({ x: o.x, z: o.z })),
    ...(plan.extraLayers?.map(e => e.orb) ?? []).map(o => ({ x: o.x, z: o.z })),
    ...(plan.extraLayers?.map(e => e.orb) ?? []).map(o => ({ x: o.x, z: o.z })),
    { x: plan.spawn.x, z: plan.spawn.z },
  ]
  const exBoxes: WalkBox[] = [
    ...[...Object.values(plan.bowls), ...(plan.extraLayers?.map(e => e.bowl) ?? [])].map(b => ({ x0: b.x - 28, x1: b.x + 28, z0: b.z - 28, z1: b.z + 28 })),
    ...(plan.courts ?? []).map(c => ({ x0: c.x - 28, x1: c.x + 28, z0: c.z - 28, z1: c.z + 28 })),
    { x0: plan.spawn.x - 16, x1: plan.spawn.x + 16, z0: plan.spawn.z - 16, z1: plan.spawn.z + 16 },
  ]
  const hitsEx = (b: WalkBox) => exBoxes.some(e => overlaps(b, e, 0))
  const centreOf = (t: { lat?: 1; x: number; z: number }) => cellCenter(t.lat ? 1 : 0, t.x, t.z)
  const nearLandmark = (t: { lat?: 1; x: number; z: number }, d: number) => {
    const c = centreOf(t)
    return lmPts.some(p => Math.hypot(p.x - c.x, p.z - c.z) < d)
  }
  const tileBox = (t: { lat?: 1; x: number; z: number }): WalkBox => {
    const c = centreOf(t)
    return { x0: c.x - CELL / 2, x1: c.x + CELL / 2, z0: c.z - CELL / 2, z1: c.z + CELL / 2 }
  }

  const pickRuin = (t: { lat?: 1; x: number; z: number }, kind: 'swap' | 'spur', extra: Partial<CityRuin>): CityRuin => {
    const lat = t.lat ? 1 : 0
    const variant = (hash01(seed ^ 0x51, lat * 131 + t.x, t.z, 1) < 0.5 ? 0 : 1) as 0 | 1
    const r = Math.floor(hash01(seed ^ 0x77, lat * 131 + t.x, t.z, 2) * 4) % 4
    return { x: t.x, z: t.z, y: (t as unknown as { y: number }).y, r, ...(lat ? { lat: 1 as const } : {}), src: srcs[variant] ?? srcs[0], variant, kind, ...extra }
  }

  // ── connectivity model: maze tiles (tagged) + city tiles ──
  type Tagged = Placed & { ruinMaze?: boolean }
  const snapshot = (): Tagged[] => [
    ...maze.map(t => ({ ...t, ruinMaze: true })),
    ...built.map(t => toPlaced(t) as Tagged),
  ]
  const assembledRoofIdx = roofs.map((r, i) => (r.kind === 'assembled' ? i : -1)).filter(i => i >= 0)
  const baseline = snapshot()
  const baseAdj = walkAdjacency(baseline)
  const spawnIdx = (() => {
    let best = 0, bd = Infinity
    baseline.forEach((t, i) => { if (!t.ruinMaze) return; const c = centreOf(t); const d = Math.hypot(c.x - plan.spawn.x, c.z - plan.spawn.z) + Math.abs(t.y - plan.spawn.y) * 0.5; if (d < bd) { bd = d; best = i } })
    return best
  })()
  const baseReach = bfsFrom(baseAdj, [spawnIdx])
  const roofsReached = (list: Tagged[], reach: Set<number>) => {
    const cm = new Map<string, number>()
    list.forEach((t, i) => { const k = (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z; if (!cm.has(k)) cm.set(k, i) })
    let n = 0
    for (const ri of assembledRoofIdx) {
      const rf = roofs[ri]
      const ringCells: Array<[number, number]> = [[rf.a - 1, rf.b - 1], [rf.a, rf.b - 1], [rf.a - 1, rf.b], [rf.a, rf.b]]
      if (ringCells.every(([rx, rz]) => { const idx = cm.get(rf.lat + ',' + rx + ',' + rz); return idx !== undefined && reach.has(idx) })) n++
    }
    return n
  }
  const baseRoofs = roofsReached(baseline, baseReach)
  const cellKey = (t: Placed) => (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z
  const baseMazeReachedKeys = new Set(baseline.filter((t, i) => t.ruinMaze && baseReach.has(i)).map(cellKey))

  const connectivityOk = (): boolean => {
    const list = snapshot()
    // spawn index may shift only if spawn tile removed; spawn tile is never a candidate, find it again
    let s = -1, bd = Infinity
    list.forEach((t, i) => { if (!t.ruinMaze) return; const c = centreOf(t); const d = Math.hypot(c.x - plan.spawn.x, c.z - plan.spawn.z) + Math.abs(t.y - plan.spawn.y) * 0.5; if (d < bd) { bd = d; s = i } })
    const reach = bfsFrom(walkAdjacency(list), [s])
    // every maze tile that was reachable before must still be reachable (spawn, orbs, bowls, pedestals, descents)
    for (let i = 0; i < list.length; i++) {
      const t = list[i]
      if (t.ruinMaze && baseMazeReachedKeys.has(cellKey(t)) && !reach.has(i)) return false
    }
    if (assembledRoofIdx.length === 0) return true
    return roofsReached(list, reach) >= Math.ceil(assembledRoofIdx.length * cfg.roofReachMin - 1e-9) && roofsReached(list, reach) >= Math.min(baseRoofs, Math.ceil(assembledRoofIdx.length * cfg.roofReachMin - 1e-9))
  }

  // ── swap candidates ──
  type Cand = { where: 'maze' | 'bridge'; idx: number; order: number }
  const cands: Cand[] = []
  const degreeOf = (t: Placed) => t.kind ? 9 : openingsAt(t.type, t.r).size
  built.forEach((t, idx) => {
    if (t.role !== 'bridge' || t.type === 'ramp') return
    if (nearLandmark(t, 44) || hitsEx(tileBox(t))) return
    cands.push({ where: 'bridge', idx, order: hash01(seed, (t.lat ? 1 : 0) * 131 + t.x, t.z, 3) })
  })
  maze.forEach((t, idx) => {
    if (t.type === 'ramp' || t.kind || t.type === 'end') return
    const deg = degreeOf(t)
    if (deg > 2) return // junctions stay: they carry the route network
    if (nearLandmark(t, 44) || hitsEx(tileBox(t))) return
    // never a courtyard rim tile that frames a capped hole
    if (roofs.some(rf => rf.kind === 'courtyard' && rf.lat === (t.lat ? 1 : 0) && Math.abs(rf.a - t.x) <= 1 && Math.abs(rf.b - t.z) <= 1 && (rf.a === t.x || rf.a - 1 === t.x) && (rf.b === t.z || rf.b - 1 === t.z))) return
    cands.push({ where: 'maze', idx, order: hash01(seed, (t.lat ? 1 : 0) * 131 + t.x, t.z, 4) + (deg === 1 ? -0.15 : 0) })
  })
  cands.sort((p, q) => p.order - q.order)

  const mazeOrig = maze.slice()
  const builtOrig = built.slice()
  const removedMaze = new Set<number>()
  const removedCity = new Set<number>()
  const applyRemovals = () => {
    maze.splice(0, maze.length, ...mazeOrig.filter((_, i) => !removedMaze.has(i)))
    built.splice(0, built.length, ...builtOrig.filter((_, i) => !removedCity.has(i)))
  }
  // spacing: keep ruins from clumping
  const farEnough = (t: { lat?: 1; x: number; z: number }) => {
    const c = centreOf(t)
    return ruins.every(r => Math.hypot(centreOf(r).x - c.x, centreOf(r).z - c.z) >= CELL * 1.5 - 1)
  }

  for (const c of cands) {
    if (ruins.length >= maxRuins) break
    const t = c.where === 'maze' ? mazeOrig[c.idx] : builtOrig[c.idx]
    const roll = hash01(seed ^ 0x9c, (t.lat ? 1 : 0) * 131 + t.x, t.z, 5)
    if (roll >= cfg.ruinChance) continue
    if (!farEnough(t)) continue
    const ruin = pickRuin(t, 'swap', { from: c.where, fromType: t.type })
    if (c.where === 'maze') removedMaze.add(c.idx); else removedCity.add(c.idx)
    applyRemovals()
    if (connectivityOk()) {
      ruins.push(ruin)
      stats.ruinSwaps++
      if (c.where === 'maze') stats.ruinSwapMaze++; else stats.ruinSwapBridge++
    } else {
      if (c.where === 'maze') removedMaze.delete(c.idx); else removedCity.delete(c.idx)
      applyRemovals()
    }
  }

  // ── spur ruins: one cell out from a closed side, until minRuins ──
  if (ruins.length < Math.min(cfg.minRuins, maxRuins)) {
    const occupied = new Set<string>([...maze, ...built].map(t => (t.lat ? 1 : 0) + ',' + t.x + ',' + t.z))
    const hosts = [...built, ...maze].filter(t => t.type !== 'ramp' && !(t as Placed).kind)
    const spurCands: Array<{ lat: 0 | 1; x: number; z: number; y: number; order: number }> = []
    for (const h of hosts) {
      const lat: 0 | 1 = h.lat ? 1 : 0
      const ops = openingsAt(h.type, h.r)
      for (const d of [N, E, S, W] as Dir[]) {
        if (ops.has(d)) continue
        const x = h.x + DX[d], z = h.z + DZ[d]
        if (occupied.has(lat + ',' + x + ',' + z)) continue
        spurCands.push({ lat, x, z, y: h.y, order: hash01(seed ^ 0x33, lat * 131 + x, z, 6) })
      }
    }
    spurCands.sort((p, q) => p.order - q.order)
    const seen = new Set<string>()
    const allNow: Placed[] = [...maze, ...built.map(toPlaced)]
    for (const s of spurCands) {
      if (ruins.length >= Math.min(cfg.minRuins, maxRuins) || ruins.length >= maxRuins) break
      const k = s.lat + ',' + s.x + ',' + s.z
      if (seen.has(k)) continue
      seen.add(k)
      const cand: Placed = { type: 'cross', r: 0, x: s.x, z: s.z, y: s.y, order: 0, ...(s.lat ? { lat: 1 as const } : {}) }
      const c = centreOf(cand)
      if (!insideFogRing({ x0: c.x - CELL / 2, x1: c.x + CELL / 2, z0: c.z - CELL / 2, z1: c.z + CELL / 2 })) continue
      if (hitsEx(tileBox(cand)) || nearLandmark(cand, 40)) continue
      if (!farEnough(cand)) continue
      if (plan.lilypads.some(p => Math.max(Math.abs(p.x - c.x), Math.abs(p.z - c.z)) < CELL / 2 + p.diameter / 2)) continue
      const pier: WalkBox = { x0: c.x - 5 * TILE_SCALE, x1: c.x + 5 * TILE_SCALE, z0: c.z - 5 * TILE_SCALE, z1: c.z + 5 * TILE_SCALE }
      const cell: WalkBox = { x0: c.x - CELL / 2 + 0.5, x1: c.x + CELL / 2 - 0.5, z0: c.z - CELL / 2 + 0.5, z1: c.z + CELL / 2 - 0.5 }
      let bad = false
      for (const rf of roofs) {
        const fb: WalkBox = { x0: rf.x - 22, x1: rf.x + 22, z0: rf.z - 22, z1: rf.z + 22 }
        if (overlaps(cell, fb, 0.2)) { bad = true; break }
      }
      if (bad) continue
      for (const w of walls) if (overlaps(cell, cityWallBox(w, 0), 0.2)) { bad = true; break }
      if (bad) continue
      const top = s.y + DECK_TOP
      for (const m of allNow) {
        const mb = tileWalkBoxes(m)
        const mLat = m.lat ? 1 : 0
        if (mLat === s.lat && m.x === s.x && m.z === s.z) { bad = true; break }
        if (mLat !== s.lat && crossLatticeConflicts([m, cand]).length > 0) { bad = true; break }
        if (overlaps(pier, mb[0], 0.5)) { bad = true; break }
        // arms of neighbouring tiles reaching into this cell at a similar height
        if (mb.some(q => overlaps(q, pier, 0.5))) { bad = true; break }
        if (mb.some(q => overlaps(q, cell, 0.5))) {
          const mTop = deckTopOf(m)
          if (Math.abs(mTop - top) < 0.5) { bad = true; break }
          // a higher deck / arch over this cell, or a lower deck under the broken top: keep clear
          if (mTop > top + 0.5 && m.y - ARCH_BAND < top + 1) { bad = true; break }
        }
      }
      if (bad) continue
      ruins.push(pickRuin(cand, 'spur', {}))
      stats.ruinSpurs++
      occupied.add(k)
    }
  }

  stats.ruins = ruins.length
  stats.ruinA = ruins.filter(r => r.variant === 0).length
  stats.ruinB = ruins.filter(r => r.variant === 1).length
  return ruins
}

/** Footprints of city walls, roofs and assembled/connector tiles, for keeping ambient lily pads out of the buildings. */
export function cityObstacleBoxes(city: CityPlan): WalkBox[] {
  return [
    ...city.walls.filter(w => w.bottomY < 140 + BEVY_TEST_Y_OFFSET).map(w => cityWallBox(w)),
    ...city.roofs.map(r => ({ x0: r.x - 22, x1: r.x + 22, z0: r.z - 22, z1: r.z + 22 })),
    ...city.tiles.map(t => { const c = cellCenter(t.lat ? 1 : 0, t.x, t.z); return { x0: c.x - 22, x1: c.x + 22, z0: c.z - 22, z1: c.z + 22 } }),
    ...city.ruins.map(t => { const c = cellCenter(t.lat ? 1 : 0, t.x, t.z); return { x0: c.x - 22, x1: c.x + 22, z0: c.z - 22, z1: c.z + 22 } }),
  ]
}

// ── Walkable infill typologies (blockouts) ─────────────────────────────────────────────────────────────
// Sunken courtyard (infill-sunken-court.glb): replaces a flush courtyard cap; rim flush with the decks, stairs down
//   1.6 m into a recessed court. Only on 'courtyard' caps (the flush squares framed by the maze).
// Raised pavilion (Luke's tower_05): only where the hole below is a true
//   enclosed building mass, i.e. all 4 sides are closed below the cap by a building wall (or shared with the
//   neighbouring hole of the same 2x3 building). The tower is built from 4 rotated copies (0/90/180/270 deg) of the
//   quarter-slice unit, each standing on the deck of one of the 4 cross tiles of the 2x2 ring around the hole and
//   meeting the others over the hole centre. The quarter GLB's origin is the hole centre (same as the cap origin),
//   its feet rest at native z = 0.25 (the deck top), and it reaches 21 native = 42 m out from the hole centre.
//   The flush cap stays in place under the open arcade. Its crown rises PAVILION_HEIGHT above the deck, so it is
//   skipped when any tile, ruin or other roof intrudes into that space above the cap.
//   Towers only spawn on standalone square single-hole buildings, separated from other towers.
//   Layer 2 gets only a few towers; Layer 3 keeps its original placement. Layer 1 has none.
const PAVILION_HEIGHT = 179.081665
// Layer 1: floor 6 and above; Layer 2: floor 4; Layer 3: floor 2; Layer 4: floor 0.
// The previous 200 m towers on Layer 2 were verified visually in Explorer and are not clipped; tower_03 is lower.
// Layer 1 clips the crowns, so Layer 1 is excluded. Clearance checks below only consider real geometry.
// 7-layer scene (L1=floor 12 .. L7=floor 0): spawn water is at floor 12 (259.988 m).
// Layer 5 (floor 4, deck 89.516 m) + PAVILION_HEIGHT (179.082 m) = 268.598 m (+8.61 m above spawn water),
// so tower crowns just peek above the water at spawn while staying well under the 330 m Worlds cap.
// Layer 4 (floor 6, deck 132.584 m) also spawns towers (Luke, Dec 29): top 311.666 m, under the 330 m cap.
// Only the main decks of Layers 4 and 5; the half-step between them is excluded.
const PAVILION_MIN_TOP = (protoDeckTopY(2) + protoDeckTopY(4)) / 2
const PAVILION_MAX_TOP = (protoDeckTopY(4) + protoDeckTopY(6)) / 2
/** Half-width of the assembled tower footprint around the hole centre (21 native x TILE_SCALE), plus margin. */
const PAVILION_HALF = 21 * TILE_SCALE + 0.5

/** Building wall closing one side of a roof hole (walls sit just outside the hole edge, 22 m from the centre). */
function sideClosedByWall(r: CityRoof, side: SideName, walls: CityWall[]): boolean {
  for (const w of walls) {
    if (w.owner !== 'building') continue
    const b = cityWallBox(w, 0)
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2
    const dx = cx - r.x, dz = cz - r.z
    const alongX = Math.abs(dx) > Math.abs(dz)
    const s: SideName = alongX ? (dx < 0 ? 'W' : 'E') : (dz < 0 ? 'S' : 'N')
    if (s !== side) continue
    const gap = alongX ? Math.abs(dx) : Math.abs(dz)
    if (gap < 20 || gap > 36) continue
    // Wall top must sit right under this cap, and the wall must reach below the cap underside.
    if (Math.abs(w.y - (r.top - DECK_TOP)) > 1.0) continue
    if (w.bottomY > r.bottomY - 1.0) continue
    return true
  }
  return false
}

function sideSharedWithSibling(r: CityRoof, side: SideName, roofs: CityRoof[]): boolean {
  if (r.kind !== 'assembled') return false
  const tx = r.x + (side === 'W' ? -CELL : side === 'E' ? CELL : 0)
  const tz = r.z + (side === 'S' ? -CELL : side === 'N' ? CELL : 0)
  return roofs.some(o => o !== r && o.kind === 'assembled' && Math.abs(o.top - r.top) < 0.5 && Math.hypot(o.x - tx, o.z - tz) < 2)
}

function pavilionClearAbove(r: CityRoof, tiles: Placed[], ruins: CityRuin[], roofs: CityRoof[]): boolean {
  const foot: WalkBox = { x0: r.x - PAVILION_HALF, x1: r.x + PAVILION_HALF, z0: r.z - PAVILION_HALF, z1: r.z + PAVILION_HALF }
  const lo = r.top + 0.3
  const hi = r.top + PAVILION_HEIGHT + 0.5
  for (const t of tiles) {
    if (!tileWalkBoxes(t).some(bx => overlaps(bx, foot, 0))) continue
    const top = deckTopOf(t)
    // Solid extent of a tile: from its pier bottom up to its deck (ramp top). Conservative.
    const bottom = t.y - PIER_DEPTH
    if (top > lo && bottom < hi) return false
  }
  for (const t of ruins) {
    const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
    if (!overlaps({ x0: c.x - 22, x1: c.x + 22, z0: c.z - 22, z1: c.z + 22 }, foot, 0)) continue
    if (t.y + DECK_TOP > lo && t.y - PIER_DEPTH < hi) return false
  }
  for (const o of roofs) {
    if (o === r) continue
    if (!overlaps({ x0: o.x - 22, x1: o.x + 22, z0: o.z - 22, z1: o.z + 22 }, foot, 0)) continue
    if (o.top > lo && o.bottomY < hi) return false
  }
  return true
}

/** A standalone square hole, with its own four walls and no coplanar adjoining cap. */
function pavilionSingleHole(r: CityRoof, walls: CityWall[], roofs: CityRoof[]): boolean {
  if (r.multiHole || !SIDES.every(s => sideClosedByWall(r, s, walls))) return false
  return !roofs.some(o => {
    if (o === r || Math.abs(o.top - r.top) >= 0.5) return false
    const dx = Math.abs(o.x - r.x), dz = Math.abs(o.z - r.z)
    // Neighbouring caps on the same row/column (including those separated only by their shared rim),
    // or caps whose physical edges meet.
    return (dx <= CELL + 0.01 && dz < 1) || (dz <= CELL + 0.01 && dx < 1) || (dx <= 44.01 && dz <= 44.01)
  })
}

/** Adjacent orthogonally or diagonally, including neighbouring holes on the offset lattice, on any layer. */
function pavilionsAdjacent(a: CityRoof, b: CityRoof): boolean {
  // Tower quarters sit up to 64 m from the hole centre, so centres within 128 m on both axes can share a quarter tile.
  // Quarters stand on their own deck, so towers on different decks do not share a quarter tile.
  if (Math.abs(a.top - b.top) > 1) return false
  return Math.abs(a.x - b.x) <= 2 * CELL + 0.01 && Math.abs(a.z - b.z) <= 2 * CELL + 0.01
}

function assignInfillTypologies(
  plan: VerticalPrototypePlan, roofs: CityRoof[], walls: CityWall[], tiles: Placed[], ruins: CityRuin[], stats: CityStats,
): void {
  const tc = CONFIG.infillTypologies
  for (const r of roofs) {
    r.enclosedSides = SIDES.filter(s => sideClosedByWall(r, s, walls) || sideSharedWithSibling(r, s, roofs)).length
    if (r.enclosedSides === 4) stats.enclosedRoofs++
  }
  if (!tc || !tc.enabled) return
  const pavilions: CityRoof[] = []
  for (const r of roofs) {
    const h = hash01(plan.seed ^ 0x7a11c, r.lat, r.a, r.b)
    if (r.enclosedSides === 4 && h < tc.raisedPavilionShare) {
      const onLayer3 = (r.top >= PAVILION_MIN_TOP && r.top < PAVILION_MAX_TOP)
        || (r.top >= (protoDeckTopY(5) + protoDeckTopY(6)) / 2 && r.top < (protoDeckTopY(6) + protoDeckTopY(7)) / 2) // tower layers
        || (r.top >= (protoDeckTopY(7) + protoDeckTopY(8)) / 2 && r.top < (protoDeckTopY(8) + protoDeckTopY(9)) / 2) // next lower layer
        || (r.top >= (protoDeckTopY(9) + protoDeckTopY(10)) / 2 && r.top < (protoDeckTopY(10) + protoDeckTopY(11)) / 2) // upper deck 183.72, short towers only
        || (r.top >= (protoDeckTopY(11) + protoDeckTopY(12)) / 2 && r.top < (protoDeckTopY(12) + protoDeckTopY(13)) / 2) // upper deck 226.788, shortest towers only
      const clear = pavilionClearAbove(r, tiles, ruins, roofs)
      const allowed = onLayer3 && pavilionSingleHole(r, walls, roofs)
        && !pavilions.some(o => pavilionsAdjacent(r, o))
      if (clear && !allowed) {
        // Keep previously towered caps flush; do not turn removing a tower into a new sunken courtyard.
        continue
      }
      if (clear) {
        r.typology = 'raisedPavilion'
        pavilions.push(r)
        // Keep the flush cap: the 4 tower quarters stand on the surrounding decks and arch over the hole.
        stats.raisedPavilions++
        continue
      }
      stats.pavilionsSkippedClearance++
    }
    if (r.kind === 'courtyard' && hash01(plan.seed ^ 0x5c0a7, r.lat, r.a, r.b) < tc.sunkenCourtShare) {
      r.typology = 'sunkenCourt'
      r.src = tc.sunkenCourtSrc
      stats.sunkenCourts++
    }
  }

}

/**
 * Swaps the 4 ring tiles around each spawned tower for the matching tower alt tile
 * (turn, fork-a, fork-b, or cross). Each alt tile fuses one tower quarter directly onto
 * the regular tile column, so no separate tower quarters are spawned.
 */
function applyTowerAltTiles(
  plan: VerticalPrototypePlan, roofs: CityRoof[], cityTiles: CityTile[],
): void {
  const tc = CONFIG.infillTypologies
  const sets = tc?.raisedPavilionTileSets ?? []
  if (!sets.length) return
  const pavs = roofs.filter(r => r.typology === 'raisedPavilion')
  if (!pavs.length) return
  const capSrc = tc?.raisedPavilionCapSrc
  if (capSrc) for (const r of pavs) r.src = capSrc

  // Pick one tower height variant per tower so all 4 quarters match, biased toward variety:
  // prefer variants not yet used in this level, then the variant whose nearest already-picked
  // tower with the same variant is farthest away, so neighbouring towers rarely share a height.
  const setFor = new Map<CityRoof, (typeof sets)[number]>()
  const variants = TOWER_HEIGHT_VARIANTS
  const order = pavs.map((r, i) => ({ r, i, h: hash01(plan.seed ^ 0x7a11f, r.lat, r.a, r.b) }))
    .sort((a, b) => a.h - b.h || a.i - b.i)
  const picked: Array<{ r: CityRoof; v: number }> = []
  const used = new Map<number, number>()
  for (const { r } of order) {
    let best = -1, bestScore = -Infinity
    for (let v = 0; v < variants.length; v++) {
      // Keep roof and updraft apex under the 329.5 m ceiling. Upper decks only take shorter towers.
      const rise = r.top >= 76 ? 6.05 : 14.45
      if (r.top + variants[v].height + rise > 329.5) continue
      const count = used.get(v) ?? 0
      let nearest = Infinity
      for (const p of picked) if (p.v === v) nearest = Math.min(nearest, Math.hypot(p.r.x - r.x, p.r.z - r.z))
      const jitter = hash01(plan.seed ^ 0x5bd1e995, r.lat + v * 131, r.a, r.b)
      // Taller towers prefer lower decks: penalise height in proportion to deck height.
      const deckBias = -(r.top / 240) * (variants[v].height / 179) * 40
      const score = -count * 1e6 + Math.min(nearest, 1e5) + jitter + deckBias
      if (score > bestScore) { bestScore = score; best = v }
    }
    used.set(best, (used.get(best) ?? 0) + 1)
    picked.push({ r, v: best })
    const variant = variants[best]
    const base = sets[0]
    const suffix = variant.id === 'tower05' ? '' : '-' + variant.id
    const pick = { ...base, id: variant.id,
      turn: base.turn.replace(/\.glb$/, suffix + '.glb'),
      forkA: base.forkA.replace(/\.glb$/, suffix + '.glb'),
      forkB: base.forkB.replace(/\.glb$/, suffix + '.glb'),
      cross: base.cross.replace(/\.glb$/, suffix + '.glb') }
    r.towerSet = variant.id
    setFor.set(r, pick)
  }

  const swapRing = (list: Array<{ type: TileType; r: number; x: number; z: number; y: number; lat?: 1; model?: string }>) => {
    for (const r of pavs) {
      const srcs = setFor.get(r)!
      for (const t of list) {
        if (Math.abs(t.y - (r.top - DECK_TOP)) >= 1.0) continue
        const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
        const dx = c.x - r.x, dz = c.z - r.z
        if (Math.abs(Math.abs(dx) - CELL / 2) > 2 || Math.abs(Math.abs(dz) - CELL / 2) > 2) continue
        // Quadrant rotation matching canonical SW tile (r=0: SW, 1: NW, 2: NE, 3: SE).
        const qr = dx < 0 ? (dz < 0 ? 0 : 1) : (dz > 0 ? 2 : 3)
        if (t.type === 'turn') {
          t.model = srcs.turn
        } else if (t.type === 'fork') {
          if (t.r === (qr + 1) % 4) t.model = srcs.forkA
          else if (t.r === (qr + 2) % 4) t.model = srcs.forkB
        } else if (t.type === 'cross') {
          t.r = qr
          t.model = srcs.cross
        }
      }
    }
  }
  swapRing(plan.tiles)
  swapRing(cityTiles)
}

/**
 * Swaps the 4 surrounding arch tiles around the bottom white-bowl orb hut and the peak orb hut
 * for their integrated orb-hut arch-tile variants (turn, fork-a, fork-b, cross), matching how
 * full-height tower05 alt tiles fuse the superstructure onto the arch tiles below.
 * Kept pure (no engine imports) so prebuild-levels.ts can run planCity under Node.
 */
function applyOrbHutAltTiles(
  plan: VerticalPrototypePlan, roofs: CityRoof[], cityTiles: CityTile[],
): void {
  const tc = CONFIG.infillTypologies
  if (!tc?.orbHutBowlTileSet || !tc?.orbHutPeakTileSet) return

  type HutSet = { turn: string; forkA: string; forkB: string; cross: string }
  const swapCenter = (cx: number, topY: number, cz: number, srcs: HutSet): number => {
    let swapped = 0
    const swapList = (list: Array<{ type: TileType; r: number; x: number; z: number; y: number; lat?: 1; model?: string }>) => {
      for (const t of list) {
        if (Math.abs(t.y - (topY - DECK_TOP)) >= 1.0) continue
        const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
        const dx = c.x - cx, dz = c.z - cz
        if (Math.abs(Math.abs(dx) - CELL / 2) > 2 || Math.abs(Math.abs(dz) - CELL / 2) > 2) continue
        const qr = dx < 0 ? (dz < 0 ? 0 : 1) : (dz > 0 ? 2 : 3)
        if (t.type === 'turn') {
          t.model = srcs.turn; swapped++
        } else if (t.type === 'fork') {
          if (t.r === (qr + 1) % 4) { t.model = srcs.forkA; swapped++ }
          else if (t.r === (qr + 2) % 4) { t.model = srcs.forkB; swapped++ }
        } else if (t.type === 'cross') {
          t.r = qr
          t.model = srcs.cross; swapped++
        }
      }
    }
    swapList(plan.tiles)
    swapList(cityTiles)
    return swapped
  }

  // 1) Bottom d20 orb hut centered on the white finish bowl
  swapCenter(plan.bowls.white.x, plan.bowls.white.top, plan.bowls.white.z, tc.orbHutBowlTileSet)

  // 2) Peak d20 orb hut centered on the highest clear flat surface (same selection as peakTower.findPeakTower)
  const HEIGHT_LIMIT = 329.5 + BEVY_TEST_Y_OFFSET
  const FULL_TOP_NATIVE = 29.791
  const BASE_NATIVE = 0.25
  const HALF_WIDTH = 21.002 * TILE_SCALE
  const surfaces: Array<{ x: number; z: number; top: number; roof: boolean; flat: boolean }> = []
  for (const r of roofs) {
    if (r.src.includes('pinkzone-tile-flat')) {
      surfaces.push({ x: r.x, z: r.z, top: r.top, roof: true, flat: true })
    }
  }
  for (const t of [...plan.tiles, ...cityTiles]) {
    const c = cellCenter(t.lat ? 1 : 0, t.x, t.z)
    const ramp = t.type === 'ramp' && !(t as Placed).kind
    surfaces.push({ x: c.x, z: c.z, top: t.y + DECK_TOP + (ramp ? STEP : 0), roof: false, flat: !ramp })
  }
  if (!surfaces.length) return
  const highest = Math.max(...surfaces.map(s => s.top))
  if (highest >= HEIGHT_LIMIT) return
  const landmarks = [
    ...Object.values(plan.bowls).map(b => ({ x: b.x, y: b.top, z: b.z })),
    ...Object.values(plan.orbs).map(o => ({ x: o.x, y: o.deck, z: o.z })),
    ...(plan.extraLayers ?? []).flatMap(e => [
      { x: e.bowl.x, y: e.bowl.top, z: e.bowl.z },
      { x: e.orb.x, y: e.orb.deck, z: e.orb.z },
    ]),
  ]
  const blocked = (s: { x: number; z: number }, p: { x: number; z: number }, m: number) =>
    Math.abs(s.x - p.x) < HALF_WIDTH + m && Math.abs(s.z - p.z) < HALF_WIDTH + m
  const cands = surfaces.filter(s =>
    s.flat && Math.abs(s.top - highest) < 0.01 &&
    !blocked(s, plan.spawn, 12) &&
    !landmarks.some(p => Math.abs(p.y - highest) < 8 && blocked(s, p, 8))
  )
  cands.sort((a, b) =>
    Number(b.roof) - Number(a.roof) ||
    ((a.x - plan.spawn.x) ** 2 + (a.z - plan.spawn.z) ** 2) - ((b.x - plan.spawn.x) ** 2 + (b.z - plan.spawn.z) ** 2) ||
    a.x - b.x || a.z - b.z
  )
  const peak = cands[0]
  if (peak) {
    const fitsFull = (FULL_TOP_NATIVE - BASE_NATIVE) * TILE_SCALE <= HEIGHT_LIMIT - (peak.top + STACK_DROP)
    swapCenter(peak.x, peak.top, peak.z, fitsFull ? tc.orbHutBowlTileSet : tc.orbHutPeakTileSet)
  }
}
