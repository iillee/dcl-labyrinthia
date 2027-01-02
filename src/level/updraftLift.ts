/**
 * updraftLift.ts - how hard a tower's updraft pushes (client/towerUpdraft.ts). Pure, so scripts/updraft-test.ts can fly it
 * through a copy of the Explorer's jump physics.
 */
export const LIFT = {
  /** Fastest climb in the shaft, m/s. */
  climb: 40,
  /** How far above the roof the launch carries you, metres, at any tower. Enough to step or glide off (Luke: not too high, then higher than 6, then than 10). */
  rise: 18,
  /** The huts are a third as high as a tall tower: a gentler ride and a smaller launch. */
  small: { climb: 30, rise: 10 },
  /** Worlds end at 330 m; a tower close to that launches less high. */
  ceiling: 328,
  /** It slows down early, as if it could only brake this hard (m/s2), so a slow frame does not become a high launch. */
  brake: 20,
  /** Gravity while rising: 10 x JumpGravityFactor 4. This force holds a speed. */
  hold: 40,
  gain: 9,
  maxForce: 110,
  /** The push ends this far below the roof. */
  endBelowTop: 1,
}

/** Upward force for a player at height y climbing at vy, in a shaft whose roof is at top. Negative = brake. 0 = let go. */
export function liftForce(y: number, vy: number, top: number, small = false): number {
  const { climb, rise: aim } = small ? LIFT.small : LIFT, rise = Math.max(4, Math.min(aim, LIFT.ceiling - top)), exit = Math.sqrt(2 * LIFT.hold * rise), end = top - LIFT.endBelowTop
  if (y >= end) {
    // Still too fast above the roof, from a jump or a slow frame: hold back.
    const fine = Math.sqrt(2 * LIFT.hold * Math.max(0, top + rise - y))
    return vy > fine + 2 ? Math.max(-LIFT.maxForce, -LIFT.gain * (vy - fine)) : 0
  }
  const want = Math.min(climb, Math.sqrt(exit * exit + 2 * LIFT.brake * (end - y)))
  let force = LIFT.hold + LIFT.gain * (want - vy)
  // Falling in or standing: overcome gravity quickly.
  if (vy <= 0.5) force = Math.max(force, 60)
  return Math.max(0, Math.min(LIFT.maxForce, force))
}
