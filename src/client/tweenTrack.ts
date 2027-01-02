/**
 * tweenTrack.ts - an animal that thinks a fraction of a second ahead while Decentraland's tween moves it there. The client
 * draws every frame of it, also when the scene itself runs slowly, and the scene writes a few times a second instead of 30.
 */
import { EasingFunction, Entity, Transform, Tween } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }
export interface Track { on: boolean; /** Where it is drawn now. */ shown: Pose; from: Pose; to: Pose; /** Seconds since the tween began, until its brain is caught up, and the whole tween. */ age: number; step: number; total: number }
/** The tween runs on this long in the same direction, in case the next one is late. */
const SPARE_S = 0.15
/** Farther than this is a new place, not a move. */
const JUMP_M = 12

const pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 })
export const newTrack = (): Track => ({ on: false, shown: pose(), from: pose(), to: pose(), age: 0, step: 0, total: 1 })
const turn = (p: Pose) => {
  const cy = Math.cos(p.yaw / 2), sy = Math.sin(p.yaw / 2), cp = Math.cos(p.pitch / 2), sp = Math.sin(p.pitch / 2)
  return Quaternion.create(cy * sp, sy * cp, -sy * sp, cy * cp)
}
/** Time passes. Returns how far its brain is ahead of what is drawn; below dt the next tween is due. */
export function advance(t: Track, dt: number): number {
  if (!t.on) return 0
  t.age += dt
  const u = Math.min(1, t.age / t.total), { from: a, to: b, shown: s } = t
  s.x = a.x + (b.x - a.x) * u; s.y = a.y + (b.y - a.y) * u; s.z = a.z + (b.z - a.z) * u
  s.yaw = a.yaw + (b.yaw - a.yaw) * u; s.pitch = a.pitch + (b.pitch - a.pitch) * u
  return t.step - t.age
}
/** Go from where it is drawn to p in `step` seconds. */
export function glide(e: Entity, t: Track, p: Pose, step: number, scale: number): void {
  const s = t.shown, fresh = !t.on || Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > JUMP_M
  if (fresh) Object.assign(s, p)
  let dy = (p.yaw - s.yaw) % (Math.PI * 2)
  if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2
  t.age = 0; t.step = step; t.total = step + SPARE_S
  const k = t.total / step
  Object.assign(t.from, s)
  Object.assign(t.to, { x: s.x + (p.x - s.x) * k, y: s.y + (p.y - s.y) * k, z: s.z + (p.z - s.z) * k, yaw: s.yaw + dy * k, pitch: s.pitch + (p.pitch - s.pitch) * k })
  const size = Vector3.create(scale, scale, scale)
  if (fresh) { t.on = true; Object.assign(Transform.getMutable(e), { position: Vector3.create(s.x, s.y, s.z), rotation: turn(s), scale: size }) }
  Tween.createOrReplace(e, {
    mode: { $case: 'moveRotateScale', moveRotateScale: {
      positionStart: Vector3.create(s.x, s.y, s.z), positionEnd: Vector3.create(t.to.x, t.to.y, t.to.z),
      rotationStart: turn(s), rotationEnd: turn(t.to), scaleStart: size, scaleEnd: size,
    } },
    duration: t.total * 1000, easingFunction: EasingFunction.EF_LINEAR, playing: true,
  })
}
/** Out of sight until the next glide. The size is checked again every time: the client may still report the one of the tween. */
export function vanish(e: Entity, t: Track): void {
  t.on = false
  if (Tween.has(e)) Tween.deleteFrom(e)
  const tr = Transform.getOrNull(e)
  if (tr && tr.scale.x !== 0) Transform.getMutable(e).scale = Vector3.Zero()
}

/**
 * For a path that is known ahead: one straight tween from time t for as long as it stays within `off` metres of the path, at
 * most `most` and at least `least` seconds. Bounces and bends so become the ends of tweens. Returns its length.
 */
export function followPath(e: Entity, at: (t: number) => Vector3, t: number, end: number, least: number, most: number, off: number): number {
  const TICK = 0.02, a = at(t), room = Math.max(0.001, end - t)
  let len = Math.min(room, Math.max(TICK, least))
  for (let n = len + TICK; n <= Math.min(room, most) + 1e-6; n += TICK) {
    const b = at(t + n)
    let bad = false
    for (let q = TICK; q < n && !bad; q += TICK) bad = Vector3.distance(at(t + q), Vector3.lerp(a, b, q / n)) > off
    if (bad) break
    len = n
  }
  Tween.createOrReplace(e, { mode: Tween.Mode.Move({ start: a, end: at(t + len) }), duration: len * 1000, easingFunction: EasingFunction.EF_LINEAR, playing: true })
  return len
}
export function stopTween(e: Entity): void { if (Tween.has(e)) Tween.deleteFrom(e) }
