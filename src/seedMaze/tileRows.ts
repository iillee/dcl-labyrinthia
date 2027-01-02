/** tileRows.ts - the tiles of a seed as the generator describes them: rows of 6 [type, r, x, z, y, flags]. Written by scripts/make-seed-mazes.ts. */
import type { Placed } from '../level/generator'

export const TILE_TYPES: readonly Placed['type'][] = ['end', 'straight', 'turn', 'fork', 'cross', 'ramp']
/** flags: 1 = on the shifted grid, 2 = connector between the grids. */
export function readTiles(rows: readonly number[]): Placed[] {
  const out: Placed[] = []
  for (let i = 0; i < rows.length; i += 6) out.push({
    type: TILE_TYPES[rows[i]], r: rows[i + 1], x: rows[i + 2], z: rows[i + 3], y: rows[i + 4], order: i / 6,
    ...(rows[i + 5] & 1 ? { lat: 1 as const } : {}), ...(rows[i + 5] & 2 ? { kind: 'transition-b' as const } : {}),
  } as Placed)
  return out
}
