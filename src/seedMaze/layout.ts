/**
 * layout.ts - the four partial seeds of the seed maze test (design/seed-maze.md). Pure data and maths, no engine.
 *
 * All four seeds share one grid, one maze tile per cell, so a cell is the same spot in every seed.
 * Gates are fixed: each sits on a flat tile at the same height in both of its seeds, so going through it swaps the world
 * and leaves the player where they stand. generate.ts builds the rest of each seed around them, from CONFIG.seedMaze.seed.
 */
import { CONFIG } from '../config'
import { Dir, openingsAt, TILES, TILESET, TileType } from '../level/tiles'
import { cellKey, generatePlan, mulberry, Plan, Spot } from './generate'

export type SeedId = 1 | 2 | 3 | 4
export const SEED_IDS: readonly SeedId[] = [1, 2, 3, 4]

export const CELL_M: number = CONFIG.seedMaze.cellSize
export const TILE_SCALE = CELL_M / TILESET.native
/** Level height = ramp rise. Too high to jump up, but you can drop down. */
export const TIER_M = TILESET.rampRise * TILE_SCALE
/** A tile's deck is this far above its origin. */
const DECK_M = 0.25 * TILE_SCALE
/** Top of the level 1 decks. scene.json spawns the player at (736, 249.5, 736), above the S1 spawn cell. */
export const TIER1_Y = 236
export const WATER_Y = TIER1_Y - 18 * TILE_SCALE
/** Feet below this = fell off: back to the last safe deck. Above the water, so nobody swims in this test. */
export const FALL_Y = WATER_Y + 6

export const SPAWN = { col: 3, row: 4 }
const ORIGIN = { x: 736, z: 736 }

export const COLS = 6
export const ROWS = 6

export interface Gate extends Spot { id: string; seeds: readonly [SeedId, SeedId] }
export const GATES: readonly Gate[] = [
  { id: '1-2', seeds: [1, 2], col: 1, row: 4, tier: 1 },
  { id: '1-3', seeds: [1, 3], col: 3, row: 2, tier: 1 },
  { id: '1-4', seeds: [1, 4], col: 2, row: 3, tier: 2 },
  { id: '2-3', seeds: [2, 3], col: 1, row: 1, tier: 2 },
  { id: '2-4', seeds: [2, 4], col: 3, row: 4, tier: 2 },
  { id: '3-4', seeds: [3, 4], col: 4, row: 1, tier: 3 },
]

/**
 * Which gates are joined on foot in each seed. Gates in different zones of one seed are only joined through other seeds.
 * S1's 1-4 zone can be seen from the start, but the way there is S1 > S2 > S3 > S4 > S1.
 */
export const ZONES: Record<SeedId, readonly { gates: readonly string[]; claim: readonly [number, number]; extraRegions: number }[]> = {
  1: [{ gates: ['1-2', '1-3'], claim: [22, 28], extraRegions: 4 }, { gates: ['1-4'], claim: [4, 7], extraRegions: 0 }],
  2: [{ gates: ['1-2', '2-3'], claim: [14, 20], extraRegions: 2 }, { gates: ['2-4'], claim: [4, 8], extraRegions: 0 }],
  3: [{ gates: ['2-3', '3-4'], claim: [14, 20], extraRegions: 2 }, { gates: ['1-3'], claim: [4, 8], extraRegions: 0 }],
  4: [{ gates: ['3-4', '2-4', '1-4'], claim: [18, 26], extraRegions: 2 }],
}

let plans: Record<SeedId, Plan> | null = null
/** Build all four seeds from one number. The same number gives every player the same maze. */
export function useMazeSeed(seed: number): void {
  const next = {} as Record<SeedId, Plan>
  for (const id of SEED_IDS) {
    const zones = ZONES[id].map(z => ({
      claim: z.claim, extraRegions: z.extraRegions,
      fixed: [...z.gates.map(g => GATES.find(x => x.id === g)!), ...(id === 1 && z.gates.includes('1-2') ? [{ ...SPAWN, tier: 1 }] : [])]
        .map(({ col, row, tier }) => ({ col, row, tier })),
    }))
    const plan = generatePlan(zones, COLS, ROWS, mulberry(seed * 31 + id))
    if (!plan) throw new Error('[SeedMaze] no layout for S' + id + ' from seed ' + seed)
    next[id] = plan
  }
  plans = next
}
export function planOf(seed: SeedId): Plan {
  if (!plans) useMazeSeed(CONFIG.seedMaze.seed)
  return plans![seed]
}

export function otherSeed(g: Gate, from: SeedId): SeedId { return g.seeds[0] === from ? g.seeds[1] : g.seeds[0] }

/** Level of a flat cell, or 0 for nothing / a ramp. */
export function tierAt(seed: SeedId, col: number, row: number): number {
  const c = planOf(seed).get(cellKey(col, row))
  return c && c.up === undefined ? c.tier : 0
}
/** Deck height of a level. */
export function tierY(tier: number): number { return TIER1_Y + (tier - 1) * TIER_M }
/** Cell centres. */
export function cellX(col: number): number { return ORIGIN.x + (col - SPAWN.col) * CELL_M }
export function cellZ(row: number): number { return ORIGIN.z - (row - SPAWN.row) * CELL_M }
export interface MazeTile { type: TileType; r: number; col: number; row: number; tier: number; x: number; y: number; z: number; src: string }

const FLAT_TYPES: TileType[] = ['straight', 'turn', 'fork', 'cross']
/** The maze tiles of one seed, ready to place (x, z = the model's corner pivot after rotation). */
export function tilesFor(seed: SeedId): MazeTile[] {
  const out: MazeTile[] = []
  for (const { col, row, tier, up, arms } of planOf(seed).values()) {
    let type: TileType = 'ramp', r: number = up ?? 0
    if (up === undefined) {
      const fit = FLAT_TYPES.flatMap(t => [0, 1, 2, 3].map(q => ({ t, q }))).find(({ t, q }) => {
        const o = openingsAt(t, q)
        return o.size === arms.length && arms.every((d: Dir) => o.has(d))
      })
      if (!fit) throw new Error('Seed ' + seed + ' cell ' + col + ',' + row + ': no tile with arms ' + arms.join())
      type = fit.t
      r = fit.q
    }
    out.push({
      type, r, col, row, tier,
      x: cellX(col) - CELL_M / 2 + (r === 2 || r === 3 ? CELL_M : 0),
      y: tierY(tier) - DECK_M,
      z: cellZ(row) - CELL_M / 2 + (r === 1 || r === 2 ? CELL_M : 0),
      // The same models the daily maze uses (CONFIG.masonry 'plain').
      src: TILES[type].model.replace('/tiles32/', '/tiles32_shortcol/'),
    })
  }
  return out
}

// Gate shape and jump trigger. The pad has two low steps an avatar can walk up.
export const PAD_STEPS = [{ width: 5, height: 0.3 }, { width: 3.6, height: 0.3 }] as const
export const PAD_TOP = 0.6
export const D20_HOVER = 2.9
/** In the air, close under the d20. */
export function jumpsIntoGate(dx: number, dz: number, rise: number): boolean {
  return Math.hypot(dx, dz) < 1.9 && rise >= 0.55 && rise < D20_HOVER + 1.5
}
/** Landed again, or moved away: the gate may fire again. */
export function clearOfGate(dx: number, dz: number, rise: number): boolean {
  return Math.hypot(dx, dz) > 2.6 || rise < 0.3
}
