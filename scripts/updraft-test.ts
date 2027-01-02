/**
 * Flies a player up a tower's updraft with the Explorer's own rules (ApplyGravity, ApplyJump, ApplyExternalForce and
 * ...Impulse, ApplyExternalVelocityDragAndClamp; decentraland/unity-explorer), at several frame rates, with lag and with
 * jumps on the way: npx tsx scripts/updraft-test.ts
 */
import assert from 'node:assert/strict'
import { LIFT, liftForce } from '../src/level/updraftLift'

const DT = 0.02, KICK = 15
/** Highest point above the roof. jumpAt: height below the roof at which an air jump is pressed. lag: frames before the scene sees a position. */
function fly(height: number, fps: number, lag: number, jumpAt: number | null, force: (y: number, vy: number, top: number) => number = liftForce): { rise: number; time: number } {
  let y = 1, gravity = 0, outside = KICK, push = 0, next = 0, jumps = 0, wait = 0, t = 0, high = 0, prev = y, held = -1
  const seen: number[] = []
  for (; t < 60; t += DT) {
    if (t >= next) { next += 1 / fps; seen.push(y); const at = seen[Math.max(0, seen.length - 1 - lag)]; push = force(at, (at - prev) * fps, height); prev = at }
    // ApplyJump: an air jump stops you, waits, then throws you 2 m up.
    let weight = 1
    if (jumpAt !== null && !jumps && y > height - jumpAt) { jumps = 1; wait = 0.2; held = t }
    if (wait > 0) { wait -= DT; if (wait > 0) { gravity = 0; weight = 0 } else gravity = Math.sqrt(2 * 2 * 40) }
    let g = 10 * weight
    if (held >= 0 && t - held < 0.5) g *= 0.5
    if (gravity > 0) g *= 4
    gravity -= (g - push) * DT
    outside *= 1 - 1.5 * DT
    y += (gravity + outside) * DT
    high = Math.max(high, y)
    if (high > height && gravity + outside < 0 && y < high - 0.2) break
  }
  return { rise: high - height, time: t }
}
const old = (y: number, vy: number, top: number, exit: number) => y >= top - 1 ? 0 : Math.max(0, Math.min(110, Math.max(vy <= 0.5 ? 60 : 0, 40 + 12 * ((top - 1 - y < 25 ? exit : Math.min(32, exit)) - vy))))
const worst = { now: 0, before: 0 }, least = { now: 99 }
let slowest = 0, n = 0
for (const height of [84, 108, 132, 156, 179]) for (const fps of [60, 30, 15, 10]) for (const lag of [0, 1, 2]) for (const jump of [null, 60, 20, 5, -2]) {
  const a = fly(height, fps, lag, jump), b = fly(height, fps, lag, jump, (y, v, top) => old(y, v, top, 34)); n++
  worst.now = Math.max(worst.now, a.rise); worst.before = Math.max(worst.before, b.rise); least.now = Math.min(least.now, a.rise); slowest = Math.max(slowest, a.time)
  if (process.argv[2]) console.log(height, fps, lag, jump, a.rise.toFixed(1), b.rise.toFixed(1))
}
console.log(`[Updraft] ${n} flights: ${least.now.toFixed(1)} to ${worst.now.toFixed(1)} m above the roof, aim ${LIFT.rise} (before: up to ${worst.before.toFixed(1)}), at most ${slowest.toFixed(1)} s`)
// The huts: gentler, and lower over the roof.
const hut = { least: 99, most: 0, slow: 0 }
for (const fps of [60, 30, 15, 10]) for (const lag of [0, 1, 2]) for (const jump of [null, 40, 20, 5, -2]) { const a = fly(58.8, fps, lag, jump, (y, v, top) => liftForce(y, v, top, true)); hut.least = Math.min(hut.least, a.rise); hut.most = Math.max(hut.most, a.rise); hut.slow = Math.max(hut.slow, a.time) }
console.log(`[Updraft] huts: ${hut.least.toFixed(1)} to ${hut.most.toFixed(1)} m above the roof, aim ${LIFT.small.rise}, at most ${hut.slow.toFixed(1)} s`)
assert(hut.least > 1.5, 'does not clear the hut'); assert(hut.most < LIFT.small.rise + 10, 'a hut launches too high')
assert(least.now > 1.5, 'does not clear the roof'); // Only at 10 frames a second with two frames of lag does it get this far.
assert(worst.now < LIFT.rise + 12, 'launched too high')
