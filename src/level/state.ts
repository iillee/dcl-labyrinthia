/**
 * state.ts — shared level state + seed actions. No engine-runtime-only imports (safe in the server bundle),
 * so ui.tsx can import it statically.
 */
import { CONFIG } from '../config'
import { SeedHolder, seedHolder } from './components'
import { isDailyMode, restartCurrentSeed } from './daily'

export type Status = 'waiting' | 'generating' | 'built' | 'failed'
export interface LevelInfo {
  status: Status
  requestedSeed: number
  winningSeed: number
  tiles: number
  ramps: number
  fallback: boolean
  genMs: number
  slices: number
  /** Flat tile counts: [L-1, L0, L+1]. */
  levels: [number, number, number]
  /** Wall time from request to tiles placed, ms. */
  totalMs: number
  /** Shifted lattice: tiles, ramps, crossings under/over the main grid, transitions (a, a-mirror, b), ms; note when it could not fit. */
  shift: { on: boolean; tiles: number; ramps: number; under: number; a: number; am: number; b: number; ms: number; note: string; tiers: number; perTier: string }
  /** Dressing pass: variant swaps / eligible tiles, per-variant counts ("straight:gate 4, …"), ms. */
  dress: { on: boolean; swapped: number; eligible: number; byVariant: string; ms: number }
}
export const info: LevelInfo = {
  status: 'waiting', requestedSeed: 0, winningSeed: 0, tiles: 0, ramps: 0, fallback: false, genMs: 0, slices: 0, levels: [0, 0, 0], totalMs: 0,
  shift: { on: false, tiles: 0, ramps: 0, under: 0, a: 0, am: 0, b: 0, ms: 0, note: '', tiers: 1, perTier: '' },
  dress: { on: false, swapped: 0, eligible: 0, byVariant: '', ms: 0 },
}

/** Ask everyone to build the level for this seed (writes the synced seed). */
export function requestSeed(seed: number): void {
  const s = Math.max(1, Math.floor(seed)) | 0
  SeedHolder.createOrReplace(seedHolder, { seed: s })
}
export const nextSeed = () => requestSeed((info.winningSeed || info.requestedSeed || CONFIG.seed) + 1)
export const prevSeed = () => requestSeed(Math.max(1, (info.requestedSeed || CONFIG.seed) - 1))
/** Seed already generated ahead of time by session.ts (0 = none), so a reroll can use it straight away. */
let preparedSeed = 0
export function setPreparedSeed(seed: number): void { preparedSeed = seed }
/** Legacy debug seed action: the preloaded seed if there is one, else a fresh random seed.
 *  Daily mode (Luke, Dec 17): restarts today's daily instead (same seed, local only, nothing written to the synced seed). */
export const randomSeed = () => { if (isDailyMode()) { restartCurrentSeed(); return } requestSeed(preparedSeed || 1 + Math.floor(Math.random() * 999999)) }
export const resetSeed = () => requestSeed(CONFIG.seed)
