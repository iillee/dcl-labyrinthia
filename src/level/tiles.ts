/**
 * tiles.ts — pure tile catalog and direction math.
 *
 * No engine imports, no state, no side effects. Safe to import from
 * anywhere (including tests). Every generator/validator/renderer in the
 * maze package reads from here.
 *
 * Coordinate convention: N=+Z, E=+X, S=-Z, W=-X. Rotation `r` is a
 * 0..3 quarter-turn count applied clockwise (viewed from above).
 */

import { CONFIG } from '../config'

export type Dir = 0 | 1 | 2 | 3
export const N: Dir = 0
export const E: Dir = 1
export const S: Dir = 2
export const W: Dir = 3
export const ALL_DIRS: Dir[] = [N, E, S, W]
export const OPP: Dir[] = [S, W, N, E]
export const DX = [0, 1, 0, -1]
export const DZ = [1, 0, -1, 0]

export const rotDir = (d: Dir, r: number): Dir =>
  (((d + r) % 4) + 4) % 4 as Dir

// ─── Tile catalog (canonical orientations) ──────────────────────────
export type TileType = 'end' | 'straight' | 'turn' | 'fork' | 'cross' | 'ramp'

export interface TileDef {
  openings: Dir[]
  model: string
  /** Extra scale on top of TILE_SCALE (1 for every tile except a 16-native end inside tiles32). */
  modelScale: number
  isRamp?: boolean
  /** Which opening is the "high" (Y + STEP) side in canonical orientation. */
  rampHighDir?: Dir
}

/**
 * Tile sets. Both keep the same pivot convention (geometry fills one cell from the SW corner, +X/+Z),
 * the same canonical orientations, and decks with their top at +0.25 (native units).
 *   tiles16 — Pixelwars mass01 tiles (16×16 native, used at 2× for 32 m cells).
 *   tiles32 — Luke's 32×32 remodel (tiles_02.skp, Dec 13 2026), used at 1× for 32 m cells.
 *             The end piece was not remodeled: tiles32 reuses the 16×16 end at 2× (modelScale 2).
 *             The generator never places 'end' in line mode, so it only matters if that changes.
 *   rampRise — native height gained by the ramp (deck top to deck top).
 */
export interface TileSet { native: number; rampRise: number; /** Native depth of the pier below the tile origin. */ pierDepth: number; models: Record<TileType, string>; modelScale?: Partial<Record<TileType, number>> }
export const TILESETS: Record<'tiles16' | 'tiles32', TileSet> = {
  tiles16: {
    native: 16,
    rampRise: 5.3835,
    pierDepth: 50,
    models: {
      end: 'assets/models/tiles16/tile-end_mass01.glb',
      straight: 'assets/models/tiles16/tile-straight_mass01.glb',
      turn: 'assets/models/tiles16/tile-turn_mass01.glb',
      fork: 'assets/models/tiles16/tile-fork_mass01.glb',
      cross: 'assets/models/tiles16/tile-cross_mass01.glb',
      ramp: 'assets/models/tiles16/tile-ramp_mass01.glb',
    },
  },
  tiles32: {
    native: 32,
    rampRise: 10.767,
    pierDepth: 159.75, // piers lengthened 60 m in SketchUp (tilework/tiles_02_longpiers.skp)
    models: {
      end: 'assets/models/tiles16/tile-end_mass01.glb',
      straight: 'assets/models/tiles32/tile32-straight.glb',
      turn: 'assets/models/tiles32/tile32-turn.glb',
      fork: 'assets/models/tiles32/tile32-fork.glb',
      cross: 'assets/models/tiles32/tile32-cross.glb',
      ramp: 'assets/models/tiles32/tile32-ramp.glb',
    },
    modelScale: { end: 2 },
  },
}
export const TILESET: TileSet = TILESETS[CONFIG.tileSet]

const def = (t: TileType, d: Omit<TileDef, 'model' | 'modelScale'>): TileDef =>
  ({ ...d, model: TILESET.models[t], modelScale: TILESET.modelScale?.[t] ?? 1 })
export const TILES: Record<TileType, TileDef> = {
  end:      def('end',      { openings: [N] }),
  straight: def('straight', { openings: [N, S] }),
  turn:     def('turn',     { openings: [N, E] }),
  fork:     def('fork',     { openings: [N, S, W] }),
  cross:    def('cross',    { openings: [N, E, S, W] }),
  ramp:     def('ramp',     { openings: [N, S], isRamp: true, rampHighDir: N }),
}

export const TYPES: TileType[] = ['end', 'straight', 'turn', 'fork', 'cross', 'ramp']

/**
 * Growth priority pool. Weighted by repetition: ramps are boosted to
 * counteract their higher validation-failure rate, so surviving mazes
 * still feature elevation. `end` is the fallback cap only.
 */
export const GROWTH_PRIMARY: TileType[] = [
  'ramp', 'ramp', 'ramp',
  'cross', 'cross',
  'fork', 'fork',
  'turn',
  'straight',
]
export const GROWTH_FALLBACK: TileType[] = ['end']

/** Set of world-facing opening directions for a tile at rotation `r`. */
export const openingsAt = (t: TileType, r: number): Set<Dir> =>
  new Set(TILES[t].openings.map(d => rotDir(d, r)))

/** For ramps: the world-facing direction of the high (upper) side, else null. */
export const highDirAt = (t: TileType, r: number): Dir | null => {
  const def = TILES[t]
  return def.isRamp && def.rampHighDir !== undefined
    ? rotDir(def.rampHighDir, r)
    : null
}

