// TEMP: master switch for the temporary debug drain button (Dec 29, 2026).
// Set to false to disable the button and all of its behavior. Local to this client only.
export const TEMP_DEBUG_DRAIN_BUTTON = false

// TEMP: force live level generation (skip src/data/prebuiltLevels.json) so the reordered green puzzle
// can be tested in game before rebuilding dailies. Set to false and run npm run prebuild-levels after approval.
export const TEMP_FORCE_LIVE_LEVEL = false

let usedThisRun = false
let active = false

export function isDebugDrainActive(): boolean { return TEMP_DEBUG_DRAIN_BUTTON && active }
export function isDebugDrainRun(): boolean { return TEMP_DEBUG_DRAIN_BUTTON && usedThisRun }
export function setDebugDrainActive(on: boolean): void {
  active = TEMP_DEBUG_DRAIN_BUTTON && on
  if (active) usedThisRun = true
}
export function clearDebugDrainRun(): void {
  active = false
  usedThisRun = false
}
export function restoreDebugDrainFlags(isActive: boolean, isRun: boolean): void {
  active = TEMP_DEBUG_DRAIN_BUTTON && isActive
  usedThisRun = TEMP_DEBUG_DRAIN_BUTTON && (isRun || active)
}
