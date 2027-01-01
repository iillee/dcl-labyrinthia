/**
 * themeRipple.ts — spreads a d20 colour-scheme swap over several frames so it radiates out from the player
 * instead of rewriting every themed entity in one frame (Luke, Dec 29: "if we cant fix it, can we have the
 * lag radiate out from the user?").
 *
 * Flow: setTheme() calls beginThemeRipple() (or beginThemeRipple(true) for an instant reset), then every
 * onThemeChange listener hands its per-entity writes to deferThemePaint(entity, apply) instead of writing
 * directly. While a ripple runs, the writes are queued, sorted by horizontal distance from the player's
 * position at switch time, and released as an expanding ring, capped at maxPerFrame writes per frame.
 * Each apply() reads the CURRENT theme when it runs, so a new switch mid-ripple (which drops the old queue
 * and re-collects every entity) can never leave mixed or stale colours behind.
 * Outside a ripple (level build, load pumps) deferThemePaint writes immediately, exactly as before.
 */
import { engine, Entity, Transform } from '@dcl/sdk/ecs'

export const THEME_RIPPLE = {
  /** false = old behaviour: every themed entity is rewritten in the switch frame. */
  enabled: false,
  /** Seconds for the ring to travel from the player to the farthest queued entity. */
  durationS: 1.0,
  /** Entities closer than this (m) to the player change on the first ripple frame. */
  startRadiusM: 20,
  /** Hard cap on recolour writes per frame while the ring expands. */
  maxPerFrame: 32,
  /** Seconds after durationS over which leftovers held back by the cap are drained (at a bounded rate). */
  /** Hard cap on writes per frame during the tail and the final safety flush, so the tail never dumps a big batch. */
  tailMaxPerFrame: 48,
  tailS: 0.5,
  /** Console log per ripple: entities, frames, max writes in one frame, duration. */
  log: true,
}

type Job = { e: Entity; d: number; apply: () => void }

let active = false
let instant = false
let queue: Job[] = []
const queued = new Map<Entity, Job>()
let ox = 0
let oz = 0
let elapsed = 0
let sorted = false
let frames = 0
let maxWrites = 0
let totalWrites = 0
let collected = 0

/** World-space horizontal position (walks the parent chain, so child entities of pedestals are placed correctly). */
function worldXZ(e: Entity): { x: number; z: number } | null {
  const t0 = Transform.getOrNull(e)
  if (!t0) return null
  let x = t0.position.x, y = t0.position.y, z = t0.position.z
  let parent = t0.parent
  for (let guard = 0; parent !== undefined && parent !== null && parent !== engine.RootEntity && guard < 8; guard++) {
    const p = Transform.getOrNull(parent)
    if (!p) break
    // scale
    x *= p.scale.x; y *= p.scale.y; z *= p.scale.z
    // rotate by p.rotation: v' = v + 2 * cross(q.xyz, cross(q.xyz, v) + q.w * v)
    const qx = p.rotation.x, qy = p.rotation.y, qz = p.rotation.z, qw = p.rotation.w
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
    x = x + qw * tx + (qy * tz - qz * ty)
    z = z + qw * tz + (qx * ty - qy * tx)
    y = y + qw * ty + (qz * tx - qx * tz)
    x += p.position.x; y += p.position.y; z += p.position.z
    parent = p.parent
  }
  return { x, z }
}

function finish(): void {
  if (THEME_RIPPLE.log && collected) {
    console.log('[ThemeRipple] ' + collected + ' entities over ' + frames + ' frames, max ' + maxWrites +
      ' writes/frame, ' + elapsed.toFixed(2) + ' s')
  }
  active = false
  queue = []
  queued.clear()
}

/**
 * Called by setTheme before the listeners run.
 * instant = true: listeners write immediately (level reset / reseed back to the default scheme).
 */
export function beginThemeRipple(instantApply = false): void {
  if (active && THEME_RIPPLE.log && collected) console.log('[ThemeRipple] interrupted after ' + totalWrites + '/' + collected)
  active = false
  queue = []
  queued.clear()
  if (instantApply || !THEME_RIPPLE.enabled) { instant = true; return }
  instant = false
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  ox = p ? p.x : 800
  oz = p ? p.z : 800
  elapsed = 0
  sorted = false
  frames = 0
  maxWrites = 0
  totalWrites = 0
  collected = 0
  active = true
}

/** True while a ripple is collecting or releasing writes. */
export function themeRippleActive(): boolean { return active }

/**
 * Queue one entity's recolour during a ripple, or run it now when no ripple is running.
 * apply must read the current theme itself (all existing paint code does).
 */
export function deferThemePaint(e: Entity, apply: () => void): void {
  if (!active) { apply(); return }
  const prev = queued.get(e)
  if (prev) { prev.apply = apply; return }
  const w = worldXZ(e)
  const d = w ? Math.hypot(w.x - ox, w.z - oz) : 0
  const job = { e, d, apply }
  queue.push(job)
  queued.set(e, job)
  collected++
  sorted = false
}

function run(job: Job): void {
  queued.delete(job.e)
  if (!Transform.getOrNull(job.e)) return
  try { job.apply() } catch (err) { console.error('[ThemeRipple] paint failed:', err) }
}

function rippleSystem(dt: number): void {
  if (!active) return
  if (!queue.length) {
    // Nothing collected on the switch frame (or everything drained).
    if (frames > 0 || elapsed > 0 || collected === 0) finish()
    return
  }
  if (!sorted) { queue.sort((a, b) => a.d - b.d); sorted = true }
  frames++
  elapsed += dt
  const T = THEME_RIPPLE
  const far = queue[queue.length - 1].d
  const span = Math.max(1, far - T.startRadiusM)
  const radius = T.startRadiusM + span * Math.min(1, elapsed / Math.max(0.05, T.durationS))
  let budget = T.maxPerFrame
  if (elapsed > T.durationS) {
    // Ring has reached the far edge: drain the rest evenly across the tail.
    const left = Math.max(1, Math.ceil(((T.durationS + T.tailS - elapsed) / Math.max(dt, 1 / 120))))
    budget = Math.min(T.tailMaxPerFrame, Math.max(budget, Math.ceil(queue.length / left)))
  }
  if (elapsed > T.durationS + T.tailS + 1) budget = T.tailMaxPerFrame   // safety: never leave colours stuck
  let writes = 0
  let i = 0
  while (i < queue.length && writes < budget) {
    const job = queue[i]
    if (job.d > radius && elapsed <= T.durationS) break
    run(job)
    writes++
    i++
  }
  if (i) queue.splice(0, i)
  totalWrites += writes
  if (writes > maxWrites) maxWrites = writes
  if (!queue.length) finish()
}
engine.addSystem(rippleSystem, 2, 'theme-ripple')
