/**
 * layout.ts - the four partial seeds of the seed maze test (design/seed-maze.md). Pure data and maths, no engine.
 *
 * All four maps share one grid, one maze tile per cell, so a cell is the same spot in every seed.
 * A gate sits on a flat tile at the same height in both of its seeds: going through it swaps the world and leaves the
 * player where they stand.
 * Map characters: '.' nothing, 1-3 level, '<' '>' '^' 'v' ramp going up that way ('^' = north = +z).
 * Neighbours on the same level are always joined. The tile type and rotation follow from the joins.
 */
import { CONFIG } from '../config'
import { ALL_DIRS, Dir, DX, DZ, E, N, OPP, openingsAt, S, TILES, TILESET, TileType, W } from '../level/tiles'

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

export const MAPS: Record<SeedId, readonly string[]> = {
  // Hub: a ring. The high tile in the middle can be seen from the start, but only reached through S4.
  1: [
    '.....',
    '.....',
    '.111.',
    '.121.',
    '.111.',
    '.....',
  ],
  // Low square, ramp, high square. The two high tiles to the east are reached from S4.
  2: [
    '.....',
    '22...',
    '22...',
    '.^...',
    '.112.',
    '.112.',
  ],
  // High path with a ramp to the top square. The low square is a dead end from S1.
  3: [
    '...33',
    '.2>33',
    '.2211',
    '...11',
    '.....',
    '.....',
  ],
  4: [
    '...33',
    '...33',
    '....^',
    '..222',
    '..222',
    '.....',
  ],
}

/** Ledges: an arm towards a tile one level down, which has an arm to land on. One-way. */
export const DROPS: readonly { seed: SeedId; col: number; row: number; dir: Dir }[] = [
  { seed: 1, col: 2, row: 3, dir: N },
  { seed: 1, col: 2, row: 3, dir: S },
  { seed: 2, col: 3, row: 4, dir: W },
  { seed: 2, col: 3, row: 5, dir: W },
  { seed: 3, col: 2, row: 2, dir: E },
]

export interface Gate { id: string; seeds: readonly [SeedId, SeedId]; col: number; row: number }
export const GATES: readonly Gate[] = [
  { id: '1-2', seeds: [1, 2], col: 1, row: 4 },
  { id: '1-3', seeds: [1, 3], col: 3, row: 2 },
  { id: '1-4', seeds: [1, 4], col: 2, row: 3 },
  { id: '2-3', seeds: [2, 3], col: 1, row: 1 },
  { id: '2-4', seeds: [2, 4], col: 3, row: 4 },
  { id: '3-4', seeds: [3, 4], col: 4, row: 1 },
]

export function otherSeed(g: Gate, from: SeedId): SeedId { return g.seeds[0] === from ? g.seeds[1] : g.seeds[0] }

export function cellAt(seed: SeedId, col: number, row: number): string { return MAPS[seed][row]?.[col] ?? '.' }
/** Level of a flat cell, or 0 for nothing / a ramp. */
export function tierAt(seed: SeedId, col: number, row: number): number {
  const c = cellAt(seed, col, row)
  return c >= '1' && c <= '3' ? Number(c) : 0
}
/** Deck height of a level. */
export function tierY(tier: number): number { return TIER1_Y + (tier - 1) * TIER_M }
/** Cell centres. */
export function cellX(col: number): number { return ORIGIN.x + (col - SPAWN.col) * CELL_M }
export function cellZ(row: number): number { return ORIGIN.z - (row - SPAWN.row) * CELL_M }
export function nextCell(col: number, row: number, d: Dir): { col: number; row: number } { return { col: col + DX[d], row: row - DZ[d] } }

/** Uphill direction of a ramp character. */
export const RAMP_UP: Record<string, Dir> = { '^': N, '>': E, 'v': S, '<': W }

/** Sides of a cell with an arm: same-level neighbours, ramp ends, and both sides of a ledge. */
export function armsAt(seed: SeedId, col: number, row: number): Dir[] {
  const up = RAMP_UP[cellAt(seed, col, row)]
  if (up !== undefined) return [up, OPP[up]]
  const tier = tierAt(seed, col, row)
  return tier === 0 ? [] : ALL_DIRS.filter(d => {
    const n = nextCell(col, row, d), nUp = RAMP_UP[cellAt(seed, n.col, n.row)]
    if (nUp === d || nUp === OPP[d]) return true
    if (tierAt(seed, n.col, n.row) === tier) return true
    return DROPS.some(p => p.seed === seed && (
      (p.col === col && p.row === row && p.dir === d) || (p.col === n.col && p.row === n.row && p.dir === OPP[d])))
  })
}

export interface MazeTile { type: TileType; r: number; col: number; row: number; tier: number; x: number; y: number; z: number; src: string }

const FLAT_TYPES: TileType[] = ['straight', 'turn', 'fork', 'cross']
/** The maze tiles of one seed, ready to place (x, z = the model's corner pivot after rotation). */
export function tilesFor(seed: SeedId): MazeTile[] {
  const out: MazeTile[] = []
  MAPS[seed].forEach((line, row) => [...line].forEach((ch, col) => {
    if (ch === '.') return
    const arms = armsAt(seed, col, row), up = RAMP_UP[ch]
    let type: TileType = 'ramp', r: number = up ?? 0, tier = tierAt(seed, col, row)
    if (up !== undefined) {
      const low = nextCell(col, row, OPP[up])
      tier = tierAt(seed, low.col, low.row)
    } else {
      const fit = FLAT_TYPES.flatMap(t => [0, 1, 2, 3].map(q => ({ t, q }))).find(({ t, q }) => {
        const o = openingsAt(t, q)
        return o.size === arms.length && arms.every(d => o.has(d))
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
  }))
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
