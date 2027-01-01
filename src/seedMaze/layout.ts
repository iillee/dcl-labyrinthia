/**
 * layout.ts - the four partial seeds of the seed maze test (design/seed-maze.md). Pure data and maths, no engine.
 *
 * All four maps share one grid, so a cell is the same spot in every seed. A gate sits on a cell that has floor at the
 * same height in both of its seeds: going through it swaps the world and leaves the player where they stand.
 * Map characters: '.' nothing, 1-3 deck height, '<' '>' '^' 'v' ramp going up that way ('^' = north = +z).
 * Tiers are 5 m apart: too high to jump up, but you can always drop down.
 */
export type SeedId = 1 | 2 | 3 | 4
export const SEED_IDS: readonly SeedId[] = [1, 2, 3, 4]

export const CELL_M = 8
export const TIER_M = 5
/** Top of the tier 1 decks. scene.json spawns the player at (736, 249.5, 736), above the S1 spawn cell. */
export const TIER1_Y = 240
export const WATER_Y = 226
/** Feet below this = fell off: back to the last safe deck. Above the water, so nobody swims in this test. */
export const FALL_Y = 231
/** Bottom of the deck blocks, under the water. */
export const BLOCK_BOTTOM_Y = 222

export const SPAWN = { col: 6, row: 9 }
const ORIGIN = { x: 736, z: 736 }

export const MAPS: Record<SeedId, readonly string[]> = {
  // Hub. The high block in the middle can be seen from the start, but only reached through S4.
  1: [
    '.............',
    '.............',
    '.....333.....',
    '.....333.....',
    '.....333.....',
    '...1111111...',
    '...1.....1...',
    '.111.....111.',
    '.1.1.....1.1.',
    '.1.1111111.1.',
    '.111.....111.',
  ],
  2: [
    '.............',
    '.222.........',
    '.222.........',
    '..2..........',
    '..^..........',
    '..111333.....',
    '..1.1333.....',
    '.1111333.....',
    '.111.........',
    '.............',
    '.............',
  ],
  3: [
    '.............',
    '.222.....333.',
    '.22222>33333.',
    '.222.....333.',
    '..........3..',
    '.........111.',
    '.........1.1.',
    '.........111.',
    '.........111.',
    '.............',
    '.............',
  ],
  4: [
    '.............',
    '.............',
    '.....33..333.',
    '.....33<2>33.',
    '.....33.2....',
    '........2....',
    '.....33<2....',
    '.....33.2....',
    '......222....',
    '.............',
    '.............',
  ],
}

export interface Gate { id: string; seeds: readonly [SeedId, SeedId]; col: number; row: number }
export const GATES: readonly Gate[] = [
  { id: '1-2', seeds: [1, 2], col: 2, row: 7 },
  { id: '1-3', seeds: [1, 3], col: 10, row: 7 },
  { id: '1-4', seeds: [1, 4], col: 6, row: 3 },
  { id: '2-3', seeds: [2, 3], col: 2, row: 2 },
  { id: '2-4', seeds: [2, 4], col: 6, row: 6 },
  { id: '3-4', seeds: [3, 4], col: 10, row: 2 },
]

export function otherSeed(g: Gate, from: SeedId): SeedId { return g.seeds[0] === from ? g.seeds[1] : g.seeds[0] }

export function cellAt(seed: SeedId, col: number, row: number): string { return MAPS[seed][row]?.[col] ?? '.' }
/** Deck tier of a cell, or 0 for nothing / a ramp. */
export function tierAt(seed: SeedId, col: number, row: number): number {
  const c = cellAt(seed, col, row)
  return c >= '1' && c <= '3' ? Number(c) : 0
}
export function tierY(tier: number): number { return TIER1_Y + (tier - 1) * TIER_M }
export function cellX(col: number): number { return ORIGIN.x + (col - SPAWN.col) * CELL_M }
export function cellZ(row: number): number { return ORIGIN.z - (row - SPAWN.row) * CELL_M }

export const RAMP_DIR: Record<string, readonly [number, number]> = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] }

export interface Block { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; rz: number; tier: number }

/** Boxes for one seed: same-height decks merged into rectangles, then the ramps. */
export function blocksFor(seed: SeedId): Block[] {
  const map = MAPS[seed], out: Block[] = [], used = new Set<string>()
  const free = (c: number, r: number, t: number) => tierAt(seed, c, r) === t && !used.has(c + ',' + r)
  const solid = (c0: number, r0: number, w: number, h: number, top: number, tier: number) => out.push({
    x: (cellX(c0) + cellX(c0 + w - 1)) / 2, z: (cellZ(r0) + cellZ(r0 + h - 1)) / 2, y: (top + BLOCK_BOTTOM_Y) / 2,
    sx: w * CELL_M, sy: top - BLOCK_BOTTOM_Y, sz: h * CELL_M, rx: 0, rz: 0, tier,
  })
  for (let r = 0; r < map.length; r++) for (let c = 0; c < map[r].length; c++) {
    const dir = RAMP_DIR[map[r][c]]
    if (dir) {
      const low = tierAt(seed, c - dir[0], r - dir[1])
      solid(c, r, 1, 1, tierY(low) - 0.05, low)
      const len = Math.hypot(CELL_M, TIER_M), a = Math.atan2(TIER_M, CELL_M), deg = a * 180 / Math.PI, thick = 1
      // The slab's top face runs exactly from the low deck edge to the high deck edge.
      const back = Math.sin(a) * thick / 2
      out.push({
        x: cellX(c) + dir[0] * back, z: cellZ(r) - dir[1] * back, y: tierY(low) + TIER_M / 2 - Math.cos(a) * thick / 2,
        sx: dir[0] ? len : CELL_M, sy: thick, sz: dir[0] ? CELL_M : len,
        rz: dir[0] * deg, rx: dir[1] * deg, tier: low,
      })
      continue
    }
    const t = tierAt(seed, c, r)
    if (!t || used.has(c + ',' + r)) continue
    let w = 1, h = 1
    while (free(c + w, r, t)) w++
    for (let ok = true; ok;) {
      for (let i = 0; i < w; i++) if (!free(c + i, r + h, t)) { ok = false; break }
      if (ok) h++
    }
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) used.add((c + i) + ',' + (r + j))
    solid(c, r, w, h, tierY(t), t)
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
