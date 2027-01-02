/**
 * waterLapScroll.ts - shoreline ripples as still strips with a scrolling picture (Luke, Jan 1). The Explorer slides the
 * picture out from the wall by itself, so nothing here runs per frame except the height of one parent while the water falls.
 *  - Every edge has one strip per entry of CONFIG.water.lap.layers, all starting at the wall, each a little wider. A ripple
 *    loses strength each time it slides off the end of one; the Explorer has no separate fade picture for a material.
 *  - Farther away there is one strip per edge instead.
 *  - A corner is one square per layer. A plane is two triangles that meet on the line from its inner to its outer corner, so
 *    with the right UVs the ripples of both walls meet there at 45 degrees, at outer and inner corners alike.
 *  - The picture has a plain joint at every quarter, where strips and corners connect.
 */
import { engine, Entity, EasingFunction, Material, MaterialTransparencyMode, MeshRenderer, TextureMovementType, TextureWrapMode, Transform, Tween } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import type { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, waterAt } from './water'
import { LapPiece, planLapPieces, planLapSegments } from './waterLapPlan'

const SRC = 'assets/images/water-lap-scroll.png'
const LIFT = 0.06
/** Repeats in one tween: hours of scrolling. */
const LAPS = 2000

interface Shown { e: Entity; alpha: number }
let root: Entity | null = null
const shown = new Map<string, Shown>()
const spare: Entity[] = []
/** How far the picture has slid, in repeats. New pieces start here, so they join the ripples next to them. */
let phase = 0
let fast = false

function keyOf(p: LapPiece): string {
  return [p.x, p.z, p.sx, p.sz, p.yaw, p.layer].map(v => v.toFixed(2)).join() + p.uvs.join()
}
function slide(e: Entity): void {
  const cycle = fast ? CONFIG.water.lap.drainCycleS : CONFIG.water.lap.cycleS
  Tween.createOrReplace(e, {
    mode: Tween.Mode.TextureMove({ start: Vector2.create(0, -phase), end: Vector2.create(0, -phase - LAPS), movementType: TextureMovementType.TMT_OFFSET }),
    duration: LAPS * cycle * 1000, easingFunction: EasingFunction.EF_LINEAR, playing: true,
  })
}
function paint(e: Entity, alpha: number): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({ src: SRC, wrapMode: TextureWrapMode.TWM_REPEAT, offset: Vector2.create(0, -phase) }),
    albedoColor: Color4.create(0.87, 0.98, 1, alpha), metallic: 0, roughness: 1, specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows: false,
  })
}
function place(p: LapPiece): Entity {
  const e = spare.pop() ?? engine.addEntity()
  Transform.createOrReplace(e, { parent: root!, position: Vector3.create(p.x, p.layer * 0.004, p.z), rotation: Quaternion.fromEulerDegrees(90, p.yaw, 0), scale: Vector3.create(p.sx, p.sz, 1) })
  MeshRenderer.setPlane(e, p.uvs)
  return e
}
function drop(key: string, s: Shown): void {
  Transform.getMutable(s.e).scale = Vector3.Zero()
  Tween.deleteFrom(s.e)
  spare.push(s.e)
  shown.delete(key)
}
function distance(p: LapPiece, px: number, pz: number): number {
  return Math.hypot(Math.max(0, Math.abs(p.x - px) - p.wx / 2), Math.max(0, Math.abs(p.z - pz) - p.wz / 2))
}
/** Strength by distance, in four steps, so that walking about rarely repaints anything. */
function fade(d: number): number {
  const { scrollRangeM: range, fadeStart } = CONFIG.water.lap
  return Math.ceil(4 * Math.max(0, Math.min(1, (range - d) / (range * (1 - fadeStart))))) / 4
}

/** Every frame: slide on, and follow the sea. */
export function stepLapScroll(dt: number): void {
  const draining = isWaterDraining(), cfg = CONFIG.water.lap
  phase = (phase + dt / (fast ? cfg.drainCycleS : cfg.cycleS)) % 1
  if (draining !== fast) { fast = draining; for (const s of shown.values()) slide(s.e) }
  if (root === null) { root = engine.addEntity(); Transform.create(root) }
  const y = getWaterLevel() + LIFT
  if (Transform.get(root).position.y !== y) Transform.getMutable(root).position.y = y
}
/** The shoreline around the player has changed: keep what stays, and move only the rest. */
export function rebuildLapScroll(tiles: Placed[], px: number, pz: number): number {
  const cfg = CONFIG.water.lap, want = new Map<string, { p: LapPiece; alpha: number }>()
  const layers = [...cfg.layers, cfg.farLayer], far = cfg.layers.length
  const near = planLapPieces(planLapSegments(tiles, waterAt, { x: px, z: pz, range: cfg.scrollRangeM }), layers.map(l => l.width), cfg.pictureAlong, cfg.pictureOut)
    .map(p => ({ p, d: distance(p, px, pz) })).filter(({ p, d }) => d < cfg.scrollRangeM && (p.layer === far) === (d > cfg.detailM)).sort((a, b) => a.d - b.d)
  for (const { p, d } of near.slice(0, cfg.scrollPool)) want.set(keyOf(p), { p, alpha: layers[p.layer].alpha * fade(d) })
  for (const [key, s] of shown) if (!want.has(key)) drop(key, s)
  for (const [key, { p, alpha }] of want) {
    let s = shown.get(key)
    if (s && s.alpha === alpha) continue
    const fresh = !s
    if (!s) { s = { e: place(p), alpha }; shown.set(key, s) }
    s.alpha = alpha
    paint(s.e, alpha)
    if (fresh) slide(s.e)
  }
  return shown.size
}
export function clearLapScroll(): void {
  for (const [key, s] of shown) drop(key, s)
}
