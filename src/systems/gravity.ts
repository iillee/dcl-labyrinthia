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
  // Sub-step instead of clamping: a single clamp (Flagtag's 0.1 s) threw away time on slow frames, so drops fell in slow
  // motion whenever the frame rate dropped (deployed World). Integrate the whole frame in pieces of at most 0.02 s;
  // only extreme hitches (> 0.25 s) are capped.
  let remaining = Math.min(dt, 0.25)
  while (remaining > 1e-6) {
    const h = Math.min(remaining, 0.02)
    remaining -= h
    f.elapsed += h
    f.velocity += gravity * h
    f.y -= f.velocity * h
    if (f.y <= f.targetY || f.elapsed >= maxFallS) {
      f.y = f.targetY
      f.velocity = 0
      f.landed = true
      break
    }
  }
  return f.landed
}
