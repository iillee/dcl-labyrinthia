/**
 * waterLevel.ts — per-seed water height: the water sits under a chosen deck with the same gap it used to have under the lowest deck.
 *
 * Target deck = topDeckLevel - CONFIG.water.underDeck (deck levels counted down from the top deck).
 * Default underDeck 3 = bottom deck of Layer 2 (Layer 2 = CONFIG.voids.levelBands[1] = [2, 3] below the top).
 * Gap = top surface of the lowest deck level (lowest tile origin + 0.5 m deck) - CONFIG.water.y (1.58). Measured: 3.08 - 1.58 = 1.5 m.
 * Water y = target deck top - gap.
 * If no tile is on the target deck, the highest deck below it that has tiles and is inside the same layer band is used instead
 * (underDeck 3: the Layer 2 band, top-2..top-3); if there is none, the deck height of the target level itself is used.
 * CONFIG.water.followLayer3 = false restores the old fixed height CONFIG.water.y.
 * Pure and deterministic: same tiles → same height.
 */
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { Placed, STEP, MIN_Y, STACK_DROP, TILE_SCALE } from './generator'
import { topDeckLevel } from './levelVoids'

const DECK_TOP = 0.25 * TILE_SCALE
const lvlOf = (p: Placed) => Math.round((p.y + STACK_DROP - MIN_Y) / STEP)
/** Highest walking surface of a tile: a ramp's top end is one level up. */
const topLvlOf = (p: Placed) => lvlOf(p) + (p.type === 'ramp' && !p.kind ? 1 : 0)
const deckTopY = (level: number) => MIN_Y + level * STEP + DECK_TOP

export interface WaterLevel { y: number; gap: number; deck: number; note: string }

export function layerWaterLevel(tiles: Placed[]): WaterLevel {
  const lowestTop = tiles.length ? Math.min(...tiles.map(p => p.y)) + DECK_TOP : MIN_Y + DECK_TOP
  const gap = lowestTop - CONFIG.water.y
  if (!CONFIG.water.followLayer3 || !tiles.length) return { y: CONFIG.water.y - CONFIG.water.extraDrop, gap, deck: -1, note: 'fixed height (CONFIG.water.followLayer3 = false)' }
  const top = topDeckLevel(tiles)
  const off = Math.max(0, Math.round(tiles.some(p => p.peak) && CONFIG.peakFirst.enabled ? CONFIG.peakFirst.waterUnderDeck : CONFIG.water.underDeck))
  const want = top - off
  const present = new Set<number>()
  for (const p of tiles) { present.add(lvlOf(p)); present.add(topLvlOf(p)) }
  let deck = want, note = 'under deck L' + want + ' (top L' + top + ' - ' + off + ')'
  if (!present.has(want)) {
    // same layer band as the target (bands are offsets below the top), else just the target offset
    const band = CONFIG.voids.levelBands.find(b => off >= Math.min(b[0], b[1]) && off <= Math.max(b[0], b[1])) ?? [off, off]
    const lo = top - Math.max(band[0], band[1])
    const below = [...present].filter(l => l >= lo && l < want).sort((a, b) => b - a)
    if (below.length) { deck = below[0]; note = 'no deck L' + want + ': next deck down in its layer band, L' + deck }
    else note = 'no deck L' + want + ' (none below it in its layer band either): deck height of L' + want
  }
  return { y: deckTopY(deck) - gap - CONFIG.water.extraDrop, gap, deck, note }
}

/**
 * Water heights at the four drain stages (LAB-71, Luke Dec 18), same rule as src/client/water.ts setWaterDrainStage:
 * stage 0 = start (layerWaterLevel), stage k = base - k x drainLevels levels (never below CONFIG.water.y), and
 * stage 3 (all three orbs seated) = always the bottom water CONFIG.water.y (1.58 m), whatever 3 x drainLevels would give.
 * [stage0, stage1, stage2, stage3]. Pure and deterministic.
 */
export function drainStageWaters(tiles: Placed[]): [number, number, number, number] {
  const base = layerWaterLevel(tiles).y
  const floorY = Math.max(BEVY_TEST_Y_OFFSET, CONFIG.water.y)
  const step = Math.max(0, CONFIG.water.drainLevels) * STEP
  const at = (k: number) => Math.max(floorY, base - Math.min(k * step, Math.max(0, base - floorY)))
  return [at(0), at(1), at(2), floorY]
}

/** Bowl recess: the bowl floor sits this far below the bowl's deck top (white bowl: 3.38 - 1.78 = 1.60 m), plus 0.10 m wave crests. */
export const BOWL_FLOOR_DROP = 1.6
export const WAVE_CREST = 0.1
/** A bowl is dry when its floor is above the water (crests included): walkTopY > water + BOWL_DRY_CLEARANCE. */
export const BOWL_DRY_CLEARANCE = BOWL_FLOOR_DROP + WAVE_CREST


