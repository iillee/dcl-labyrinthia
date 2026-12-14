/**
 * level.ts — derives the generator's constants from src/config.ts.
 *
 * Kept as a separate file (same export names Pixelwars used) so generator.ts stays
 * close to the original. Edit src/config.ts, not this file.
 * Always 'sky' mode: floating levels (L-1 / L0 / L+1) in a World, one STEP apart.
 */
import { CONFIG } from '../config'

export const IS_SKY = true

/** World Y of L0. */
export const SKY_ALTITUDE = CONFIG.altitude - CONFIG.levelYOffset
/** Levels incl. base level (L-1, L0, L+1). The base-line generator needs 3. */
export const SKY_LEVEL_COUNT = 3
export const SKY_BASES_ONLY = true
export const SKY_BASE_LINE = true
export const SKY_BASE_SIZE = 1
export const SKY_BASE_MARGIN = 0

export const SKY_PARCELS = CONFIG.parcels
export const SKY_SCENE_M = SKY_PARCELS * 16
/** Inset that centres the play grid in the scene. */
export const PLAY_GRID_N = CONFIG.gridSize
export const SKY_EDGE_INSET = (SKY_SCENE_M - PLAY_GRID_N * CONFIG.cellSize) / 2
if (SKY_EDGE_INSET < 0) throw new Error(`config: parcels (${SKY_PARCELS}) too small for gridSize ${PLAY_GRID_N}; need >= ${PLAY_GRID_N * 2}`)

export const SKY_SYMMETRIC = CONFIG.symmetric
// Unused in bases-only line mode, kept because generator.ts still has the older growth path.
export const SKY_CENTRE_HUB = true
export const SKY_BRANCH_DENSITY = 0.6
export const SKY_RAMP_WEIGHT = 3
export const SKY_MAX_TILES = 0

/** Southwest parcel, centred on 0,0 and clamped to the publishable -150..149 range. */
export function sceneOriginParcel(parcels = SKY_PARCELS): number {
  if (parcels >= 300) return -150
  const origin = -Math.floor(parcels / 2)
  const end = origin + parcels - 1
  if (end > 149) return 149 - (parcels - 1)
  if (origin < -150) return -150
  return origin
}
