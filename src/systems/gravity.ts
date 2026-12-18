/**
 * gravity.ts — simple reusable gravity for dropped items (Luke, Dec 17: "add a gravity system").
 *
 * Copied from Flagtag's flag / trap / bomb drop (flagtag src/systems/flagSystem.ts updateFlagVisualFall,
 * src/systems/bombSystem.ts, src/server/combat.ts): local Euler integration every frame,
 *   velocity += GRAVITY * dt;  y -= velocity * dt;   clamped to the landing height, no bounce.
 * Flagtag finds the landing height with a downward raycast and falls back to a fixed floor when it misses.
 * Here the caller supplies the landing height (the key orb uses the level's tile deck data, which cannot miss),
 * and a fall that runs longer than maxFallS is forced to land, so an item can never be left hanging.
 */
export const GRAVITY = 15 // m/s^2, Flagtag FLAG_GRAVITY / FLAG_LOCAL_GRAVITY

export interface FallState {
  x: number
  y: number
  z: number
  /** Downward speed, m/s (positive). */
  velocity: number
  /** Centre height where the item comes to rest. */
  targetY: number
  elapsed: number
  landed: boolean
}

export function startFall(x: number, y: number, z: number, targetY: number): FallState {
  return { x, y: Math.max(y, targetY), z, velocity: 0, targetY, elapsed: 0, landed: y <= targetY }
}

/** Advance one frame. Returns true once landed. */
export function stepFall(f: FallState, dt: number, gravity = GRAVITY, maxFallS = 6): boolean {
  if (f.landed) return true
  const clampedDt = Math.min(dt, 0.1) // Flagtag clamps dt to 0.1 s
  f.elapsed += clampedDt
  f.velocity += gravity * clampedDt
  f.y -= f.velocity * clampedDt
  if (f.y <= f.targetY || f.elapsed >= maxFallS) {
    f.y = f.targetY
    f.velocity = 0
    f.landed = true
  }
  return f.landed
}
