/**
 * waterLapScroll.ts - shoreline ripples as still strips with a scrolling picture (Luke, Jan 1). The Explorer slides the
 * picture out from the wall by itself, so nothing here runs per frame except the height of one parent while the water falls.
 *  - Every edge has one strip per entry of CONFIG.water.lap.layers, all starting at the wall, each a little wider. A ripple
 *    loses strength each time it slides off the end of one; the Explorer has no separate fade picture for a material.
 *  - Farther away there is one strip per edge instead.
 *  - A corner is one square per layer. A plane is two triangles that meet on the line from its inner to its outer corner, so
 *    with the right UVs the ripples of both walls meet there at 45 degrees.
 *  - Ripples run round an outer corner in a curve (Luke). A scrolling picture cannot do that, so each is a single square that
 *    plays 64 drawn frames, in step with the strips; far ones every other frame. It is the same piece at any distance, so it
 *    never changes shape as you come closer. Curves are the only thing this file repaints while you stand still.
 *  - The picture has a plain joint at every quarter, where strips and corners connect.
 */
import { engine, Entity, EasingFunction, Material, MaterialTransparencyMode, MeshRenderer, TextureMovementType, TextureWrapMode, Transform, Tween } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import type { Placed } from '../level/generator'
import { getWaterLevel, isWaterDraining, waterAt } from './water'
import { LapPiece, planLapPieces, planLapSegments, ROUND_UVS, roundFrame, roundOffset } from './waterLapPlan'

const SRC = 'assets/images/water-lap-scroll.png', ROUND_SRC = 'assets/images/water-lap-round.png'
const LIFT = 0.06
/** Repeats in one tween: hours of scrolling. */
const LAPS = 2000
/** The strips slide on the Explorer's clock and the curves on ours: seconds until both are set alike again. */
const RESYNC_S = 30

/** A far curve skips to every such frame: at most 5 cm behind the strips, from 45 m away or more. */
const FAR_FRAMES = 2

interface Shown { e: Entity; alpha: number; round: boolean; far: boolean }
let root: Entity | null = null
const shown = new Map<string, Shown>()
const spare: Entity[] = []
/** How far the picture has slid, in repeats. New pieces start here, so they join the ripples next to them. */
let phase = 0
let fast = false
let frame = -1, sinceSync = 0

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
function paint(e: Entity, alpha: number, round: boolean): void {
  const [u, v] = round ? roundOffset(frame) : [0, -phase]
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({ src: round ? ROUND_SRC : SRC, wrapMode: round ? TextureWrapMode.TWM_CLAMP : TextureWrapMode.TWM_REPEAT, offset: Vector2.create(u, v) }),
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
  sinceSync += dt
  if (draining !== fast || sinceSync > RESYNC_S) { fast = draining; sinceSync = 0; for (const s of shown.values()) if (!s.round) slide(s.e) }
  const f = roundFrame(phase)
  if (f !== frame) { frame = f; for (const s of shown.values()) if (s.round && (!s.far || f % FAR_FRAMES === 0)) paint(s.e, s.alpha, true) }
  if (root === null) { root = engine.addEntity(); Transform.create(root) }
  const y = getWaterLevel() + LIFT
  if (Transform.get(root).position.y !== y) Transform.getMutable(root).position.y = y
}
/** The shoreline around the player has changed: keep what stays, and move only the rest. */
export function rebuildLapScroll(tiles: Placed[], px: number, pz: number): number {
  const cfg = CONFIG.water.lap, want = new Map<string, { p: LapPiece; alpha: number; round: boolean; far: boolean }>()
  const layers = [...cfg.layers, cfg.farLayer], far = cfg.layers.length
  // One curve per outer corner, near or far, instead of the squares of all layers.
  const near = planLapPieces(planLapSegments(tiles, waterAt, { x: px, z: pz, range: cfg.scrollRangeM }), layers.map(l => l.width), cfg.pictureAlong, cfg.pictureOut)
    .map(p => ({ p, d: distance(p, px, pz) })).filter(({ p, d }) => d < cfg.scrollRangeM && (p.outer ? p.layer === far - 1 : (p.layer === far) === (d > cfg.detailM))).sort((a, b) => a.d - b.d)
  for (const { p, d } of near.slice(0, cfg.scrollPool)) {
    const round = !!p.outer, piece = round ? { ...p, uvs: ROUND_UVS } : p
    want.set(keyOf(piece), { p: piece, alpha: (round ? 1 : layers[p.layer].alpha) * fade(d), round, far: d > cfg.detailM })
  }
  for (const [key, s] of shown) if (!want.has(key)) drop(key, s)
  for (const [key, { p, alpha, round, far }] of want) {
    let s = shown.get(key)
    if (s) s.far = far
    if (s && s.alpha === alpha) continue
    const fresh = !s
    if (!s) { s = { e: place(p), alpha, round, far }; shown.set(key, s) }
    s.alpha = alpha
    paint(s.e, alpha, round)
    if (fresh && !round) slide(s.e)
  }
  return shown.size
}
export function clearLapScroll(): void {
  for (const [key, s] of shown) drop(key, s)
}
