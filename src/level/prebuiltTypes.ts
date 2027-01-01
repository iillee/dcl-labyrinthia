/**
 * Compact prebuilt daily level table format (src/data/prebuiltLevels.json).
 *
 * All model paths / repeated string tokens live in top-level `strings`, and all
 * resolved under-tile MeshCollider box sets live in top-level `boxSets`.
 * Numeric coordinates are rounded to 3 decimals (millimetre precision).
 */

export const PREBUILT_FORMAT_VERSION = 1

/** Bitmask flags for level tiles (`lt`). */
export const LT_FLAG_OWN_COLLIDER = 1 // invisibleMeshesCollisionMask = CL_PHYSICS | CL_POINTER (tiles32)
export const LT_FLAG_VIS_COLLIDER = 2 // visibleMeshesCollisionMask = CL_PHYSICS | CL_POINTER (tiles16)

/** Bitmask flags for city building pieces (`cb`). */
export const CB_FLAG_INVIS_COLLIDER = 1  // invisibleMeshesCollisionMask = CL_PHYSICS | CL_POINTER
export const CB_FLAG_ALWAYS_VISIBLE = 2  // towers and near-tower walls ignore stage-0 minY deferral
export const CB_FLAG_SUBMERGED_WALL = 4  // wall bottomY < stageWaters[0] (feeds waterLap barriers)

/** City building piece kinds (`cb` stride-10 element 0). */
export const CB_KIND_WALL = 0
export const CB_KIND_ROOF = 1
export const CB_KIND_TILE = 2
export const CB_KIND_RUIN = 3

/** Bowl flags (`bw`). */
export const BW_FLAG_INVIS_COLLIDER = 1

/** Bitmask flags for lapT element 5. */
export const LAPT_FLAG_SHIFTED = 1
export const LAPT_FLAG_HAS_KIND = 2

export interface PrebuiltExtraPair {
  id: 'cyan' | 'yellow' | 'orange' | 'violet'
  /** RGB 0..1 */
  c: [number, number, number]
  /** Bowl [x, z, top] */
  b: [number, number, number]
  /** Orb [x, z, deck] */
  o: [number, number, number]
  /** Water drain stage index */
  st: number
}

export interface PrebuiltOrbs {
  /** Magenta bowl [x, z, top] */
  mB: [number, number, number]
  /** Magenta orb [x, z, deck] */
  mO: [number, number, number]
  /** Optional legacy L2 blue/yellow bowl [x, z, top] (omitted in 6-layer) */
  bB?: [number, number, number]
  /** Optional legacy L2 blue/yellow orb [x, z, deck] (omitted in 6-layer) */
  bO?: [number, number, number]
  /** Green bowl [x, z, top] */
  gB: [number, number, number]
  /** Green orb [x, z, deck] */
  gO: [number, number, number]
  /** Extra lower-layer orb/bowl pairs (Layers 4-6) */
  ex: PrebuiltExtraPair[]
}

export interface PrebuiltDay {
  /** Daily seed. */
  s: number
  /** Winning expedition attempt number. */
  a: number
  /** Spawn point [x, y, z]. */
  sp: [number, number, number]
  /** Water heights per drain stage (stage 0 .. N). */
  w: number[]
  /** Number of level tiles in the plan. */
  tc: number
  /** Number of ramp tiles in the plan. */
  rc: number
  /** 1 if expedition recipe is present (enables equipment/chests), else 0. */
  rec: number
  /**
   * Level tiles, flat stride 10:
   * [srcIdx, x, y, z, yaw, scale, tier, flags, revealStage, boxSetIdx]
   */
  lt: number[]
  /**
   * Pier extension boxes (visual only, no collider), flat stride 9:
   * [x, y, z, sx, sy, sz, tier, srcIdx, revealStage]
   */
  pr: number[]
  /**
   * City buildings (walls, roofs, tiles, ruins), flat stride 10:
   * [kind, srcIdx, x, y, z, yaw, scale, flags, revealStage, aux]
   * where aux = boxSetIdx for TILE, bottomY for WALL/ROOF, -1 for RUIN.
   */
  cb: number[]
  /**
   * Bowls (magenta, yellow, green, extra layers, court flat caps), flat stride 10:
   * [srcIdx, x, y, z, yaw, scale, flags, tintR, tintG, tintB] (tintR = -1 means no custom 'bowl' node tint)
   */
  bw: number[]
  /**
   * White finish bowl + beacon:
   * [x, top, z, deckLevel, requiredStage]
   */
  fb: [number, number, number, number, number]
  /**
   * Orb & bowl gameplay coordinates (feeds placePrototypeKeyOrbs).
   */
  ob: PrebuiltOrbs
  /**
   * Court pedestals / treasure + d20 theme switches, flat stride 5:
   * [x, top, z, layer, rewardStrIdx] (rewardStrIdx = -1 means no reward)
   */
  pd: number[]
  /**
   * Fixed prototype bridge lily pads, flat stride 5:
   * [x, z, diameter, yaw, yOffset]
   */
  lp: number[]
  /**
   * Cistern walls, flat stride 7:
   * [srcIdx, x, y, z, yaw, scale, revealStage]
   */
  cw: number[]
  /**
   * Cistern pools (still water + layers + floor collider + koi pool anchor), flat stride 6:
   * [x, z, sx, sz, waterY, revealStage]
   */
  cp: number[]
  /**
   * Tower updraft beams, flat stride 3:
   * [x, z, deck]
   */
  bm: number[]
  /**
   * Moss drapes, flat stride 9:
   * [modelStrIdx, x, y, z, yaw, sx, sy, sz, revealStage]
   */
  ms: number[]
  /**
   * Dragonfly open-water/cistern anchor points, flat stride 2: [x, z, ...]
   */
  fp: number[]
  /**
   * City obstacle boxes (feeds setCityObstacles without running planCityBuildings), flat stride 4:
   * [x0, x1, z0, z1]
   */
  co: number[]
  /**
   * Level tiles (first `tc` entries) + city tiles (remaining), flat stride 6:
   * [typeStrIdx, r, gx, gz, y, flags] (flags: bit 0 = lat shifted, bit 1 = has kind)
   * Feeds waterLap, ambientLife, keyOrb solid meshes, lilypads, and session fall-rescue.
   */
  lapT: number[]
}

export interface PrebuiltTable {
  version: number
  generatedAt: string
  firstDay: string
  lastDay: string
  dayCount: number
  strings: string[]
  /**
   * Deduplicated resolved under-tile MeshCollider box sets shared across all days.
   * Each entry is a flat array [cx, cy, cz, sx, sy, sz, ...] in parent-local space.
   */
  boxSets: number[][]
  days: Record<string, PrebuiltDay>
}
