/**
 * voidMarkers.ts — review aid: draws each picked void as a translucent pink box with no collider, plus a floating
 * "Layer n" label above it (Layer 1 = top).
 * CONFIG.voids.useTile: the pink box is replaced by Luke's pink-zone tile (assets/models/pinkzone/pinkzone-tile.glb).
 * The box's top face sits flush with the deck top surface of the level the void belongs to (its deckLevel:
 * y = MIN_Y + deckLevel × STEP + 0.5 m deck), and the box hangs down from there by its own height. Entities are pooled and reused; showVoidMarkers([]) hides them all (regenerate / seed change).
 */
import { engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextShape, Billboard, BillboardMode, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers, LoadingState, ColliderLayer } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { tileMaterial } from './render'
import { CONFIG } from '../config'
import type { Void } from './voids'
import { onThemeChange } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'
import { MIN_Y, STACK_DROP, STEP, TILE_SCALE } from './generator'

const DECK_TOP = 0.25 * TILE_SCALE
/** Deck top surface (walking surface) of deck level l. */
export const deckTopY = (l: number) => MIN_Y + l * STEP + DECK_TOP - STACK_DROP

type Marked = Void & { level?: number; band?: string; relaxed?: string }
const pool: Array<{ box: Entity; label: Entity; tile: Entity }> = []
/** The voids currently shown, by pool index (for the Layer 2 yellow swap). */
let shownVoids: Marked[] = []
/** Layer 2 yellow bowl (Luke, Dec 17): centre of the chosen Layer 2 pink zone, and whether it is active. */
let l2Yellow: { x: number; z: number } | null = null
let l2YellowOn = false
/** Layer 3 green bowl (Luke, Dec 17): centre of the chosen Layer 3 pink zone, and whether it is active. */
let l3Green: { x: number; z: number } | null = null
let l3GreenOn = false
const sameXZ = (v: { center: { x: number; z: number } }, z: { x: number; z: number } | null) => !!z && Math.abs(v.center.x - z.x) < 0.01 && Math.abs(v.center.z - z.z) < 0.01
/** Body material key: the yellow / green bowls get exactly the same orange masonry material as the magenta bowl. */
const bodyMatSrc = (src: string) => (src === CONFIG.key.layer2.yellowTileSrc || src === CONFIG.key.layer3.greenTileSrc) ? pinkTileSrc() : src
// All pink-zone tile bodies (flat fill and the plates around bowls) follow the height gradient.
// The separate 'bowl' node keeps the bowl's own fixed colour.
const TILE_MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
/** Tiles whose collider is still to be written once the GLB has loaded (same reason as render.ts: not on the spawn frame). */
let pendingTiles: Entity[] = []
let tilePump = false

function pumpTileColliders(): void {
  pendingTiles = pendingTiles.filter(e => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    // Replaced by a fresh entity (Layer 2 swap): drop the old one.
    if (!pool.some(m => m.tile === e) && !retiredTiles.includes(e)) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = CONFIG.voids.pinkTileCollider ? TILE_MASK : 0
      // Re-apply the orange body override once the GLB is loaded: a modifier written while the model was still loading
      // (Layer 2 yellow swap, fresh entity) could be missed, leaving the raw light-grey Masonry_pinkzone. Same material as
      // showVoidMarkers, so this is a no-op when the first write already applied.
      const src = m.src
      const matSrc = bodyMatSrc(src)
      deferThemePaint(e, () => {
        if (GltfContainer.getOrNull(e)) GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, matSrc, false, Transform.getOrNull(e)?.position.y) }] })
      })
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pendingTiles.length) { engine.removeSystem('pink-tile-colliders'); tilePump = false }
}

function make(): { box: Entity; label: Entity; tile: Entity } {
  const box = engine.addEntity()
  Transform.create(box, { position: Vector3.Zero(), scale: Vector3.Zero() })
  MeshRenderer.setBox(box)
  const label = engine.addEntity()
  Transform.create(label, { position: Vector3.Zero() })
  Billboard.create(label, { billboardMode: BillboardMode.BM_ALL })
  TextShape.create(label, { text: '', fontSize: 3, textColor: Color4.White() })
  const tile = engine.addEntity()
  Transform.create(tile, { position: Vector3.Zero(), scale: Vector3.Zero() })
  return { box, label, tile }
}

/** Pink-zone tile model: the magenta-bowl copy when CONFIG.pinkzone.magentaBowl is on, else CONFIG.voids.pinkTileSrc. */
function pinkTileSrc(): string {
  return CONFIG.pinkzone.magentaBowl ? CONFIG.pinkzone.magentaTileSrc : CONFIG.voids.pinkTileSrc
}

/**
 * The one pink zone that gets the pink-zone tile when CONFIG.pinkzone.onlyFirst is on: the Layer 1 pick (level 0), else the
 * pick with the highest deck. Returns null when onlyFirst is off (every pick gets the tile) or there are no picks.
 * Shared with keyOrb.ts so the orb treats only this tile as a bowl.
 */
export function featuredPinkZone<T extends { level?: number; walkTopY: number; deckLevel: number }>(voids: T[]): T | null {
  if (!CONFIG.pinkzone.onlyFirst || !voids.length) return null
  const first = voids.find(v => v.level === 0)
  if (first) return first
  const h = (v: T) => v.walkTopY ?? deckTopY(v.deckLevel)
  return voids.reduce((best, v) => (h(v) > h(best) ? v : best), voids[0])
}

/** True if this pick gets the pink-zone tile (with its bowl). */
export function isFeaturedPinkZone<T extends { level?: number; walkTopY: number; deckLevel: number }>(voids: T[], v: T): boolean {
  const f = featuredPinkZone(voids)
  return f === null || f === v
}

/** Tile model for a shown pink zone: the Layer 2 yellow bowl / Layer 3 green bowl while active, the magenta bowl for the featured zone, flat otherwise. */
function tileSrcFor<T extends { level?: number; walkTopY: number; deckLevel: number; center: { x: number; z: number } }>(voids: T[], v: T): string {
  if (l2YellowOn && sameXZ(v, l2Yellow) && !isFeaturedPinkZone(voids, v)) return CONFIG.key.layer2.yellowTileSrc
  if (l3GreenOn && sameXZ(v, l3Green) && !isFeaturedPinkZone(voids, v) && !sameXZ(v, l2YellowOn ? l2Yellow : null)) return CONFIG.key.layer3.greenTileSrc
  return isFeaturedPinkZone(voids, v) ? pinkTileSrc() : CONFIG.pinkzone.flatTileSrc
}

/** Old tile entities replaced by a Layer 2 swap, removed once the replacement's collider is in (no gap to fall through). */
let retiredTiles: Entity[] = []
let retiredAge = 0

/** Fresh tile entity with src, set up exactly like showVoidMarkers does for the Layer 1 magenta bowl: transform copied from
 *  the old one, collider off until the GLB reports FINISHED (pink-tile-colliders pump), orange masonry on the 'body' node.
 *  The material is keyed by the magenta / flat tile name so the deck gets exactly the same material as those tiles. */
function spawnTileLike(old: Entity, src: string): Entity {
  const e = engine.addEntity()
  const t = Transform.getOrNull(old)
  Transform.create(e, t ? { position: { ...t.position }, rotation: { ...t.rotation }, scale: { ...t.scale } } : { scale: Vector3.Zero() })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const matSrc = bodyMatSrc(src)
  GltfNodeModifiers.create(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, matSrc, false, t?.position.y) }] })
  pendingTiles.push(e)
  if (!tilePump) { tilePump = true; engine.addSystem(pumpTileColliders, 1, 'pink-tile-colliders') }
  return e
}

function tileReady(e: Entity): boolean {
  const g = GltfContainer.getOrNull(e)
  if (!g || (((g.visibleMeshesCollisionMask ?? 0) | (g.invisibleMeshesCollisionMask ?? 0)) & ColliderLayer.CL_PHYSICS) === 0) return false
  return GltfContainerLoadingState.getOrNull(e)?.currentState === LoadingState.FINISHED
}

function retirePump(dt: number): void {
  retiredAge += dt
  retiredTiles = retiredTiles.filter(old => {
    // Keep the old tile until a replacement at the same spot is solid; give up after 15 s.
    const ot = Transform.getOrNull(old)
    const replaced = pool.some(m => {
      const t = Transform.getOrNull(m.tile)
      return !!ot && !!t && Math.abs(t.position.x - ot.position.x) < 0.01 && Math.abs(t.position.z - ot.position.z) < 0.01 && tileReady(m.tile)
    })
    if (replaced || retiredAge > 15 || !ot) { engine.removeEntity(old); return false }
    return true
  })
  if (!retiredTiles.length) { engine.removeSystem('pink-tile-retire'); retiredAge = 0 }
}

/**
 * Layer 2 yellow bowl: swap the Layer 2 pink zone at (x, z) to pinkzone-tile-yellow.glb (on) or back to the flat tile (off).
 * The old tile entity is NOT reused: changing GltfContainer.src in place left the flat tile's collider (Luke walked over the
 * bowl) and the body kept its raw light-grey material. A fresh entity is spawned the same way as the Layer 1 magenta bowl,
 * and the old one is removed once the new collider is ready.
 * Remembered, so a later showVoidMarkers keeps the state. zone null = forget.
 */
export function setLayer2Yellow(zone: { x: number; z: number } | null, on: boolean): void {
  l2Yellow = zone
  l2YellowOn = !!zone && on
  if (!CONFIG.voids.useTile) return
  shownVoids.forEach((v, i) => {
    const m = pool[i]
    if (!m || !v) return
    if (!l2Yellow || Math.abs(v.center.x - l2Yellow.x) >= 0.01 || Math.abs(v.center.z - l2Yellow.z) >= 0.01) return
    const src = tileSrcFor(shownVoids, v)
    const cur = GltfContainer.getOrNull(m.tile)
    if (cur && cur.src === src) return
    const old = m.tile
    m.tile = spawnTileLike(old, src)
    retiredTiles.push(old)
    retiredAge = 0
    engine.addSystem(retirePump, 2, 'pink-tile-retire')
    console.log('[Layer2] pink zone at (' + v.center.x.toFixed(1) + ', ' + v.center.z.toFixed(1) + ') -> ' + src + ' (fresh entity)')
  })
}

/**
 * Layer 3 green bowl: swap the Layer 3 pink zone at (x, z) to pinkzone-tile-green.glb (on) or back to the flat tile (off).
 * Same fresh-entity swap as setLayer2Yellow (collider 0 until FINISHED, orange body on spawn and re-applied by the pump).
 * Remembered, so a later showVoidMarkers keeps the state. zone null = forget.
 */
export function setLayer3Green(zone: { x: number; z: number } | null, on: boolean): void {
  l3Green = zone
  l3GreenOn = !!zone && on
  if (!CONFIG.voids.useTile) return
  shownVoids.forEach((v, i) => {
    const m = pool[i]
    if (!m || !v) return
    if (!sameXZ(v, l3Green)) return
    const src = tileSrcFor(shownVoids, v)
    const cur = GltfContainer.getOrNull(m.tile)
    if (cur && cur.src === src) return
    const old = m.tile
    m.tile = spawnTileLike(old, src)
    retiredTiles.push(old)
    retiredAge = 0
    engine.addSystem(retirePump, 2, 'pink-tile-retire')
    console.log('[Layer3] pink zone at (' + v.center.x.toFixed(1) + ', ' + v.center.z.toFixed(1) + ') -> ' + src + ' (fresh entity)')
  })
}

function hide(m: { box: Entity; label: Entity; tile: Entity }): void {
  Transform.getMutable(m.box).scale = Vector3.Zero()
  Transform.getMutable(m.tile).scale = Vector3.Zero()
  if (GltfContainer.getOrNull(m.tile)) GltfContainer.deleteFrom(m.tile)
  TextShape.getMutable(m.label).text = ''
}

export function clearVoidMarkers(): void {
  for (const m of pool) hide(m)
  for (const e of retiredTiles) engine.removeEntity(e)
  retiredTiles = []
  engine.removeSystem('pink-tile-retire')
  shownVoids = []
  l2Yellow = null
  l2YellowOn = false
  l3Green = null
  l3GreenOn = false
}

export function showVoidMarkers(voids: Marked[]): void {
  const cfg = CONFIG.voids
  if (!cfg.enabled || !cfg.markers) voids = []
  shownVoids = voids
  l2Yellow = null
  l2YellowOn = false
  l3Green = null
  l3GreenOn = false
  while (pool.length < voids.length) pool.push(make())
  pool.forEach((m, i) => {
    const v = voids[i]
    if (!v) { hide(m); return }
    // Snap to the walkway surface where the framing walkways meet the hole, not the lowest framing deck: a ramp framing
    // the hole from below makes deckLevel one level lower, which sank the tile under the surrounding decks on some seeds.
    const topY = v.walkTopY ?? deckTopY(v.deckLevel)
    const bt = Transform.getMutable(m.box)
    bt.position = Vector3.create(v.center.x, topY - v.size.y / 2, v.center.z)
    bt.scale = Vector3.create(v.size.x, v.size.y, v.size.z)
    // Pink-zone tile instead of the pink box (CONFIG.voids.useTile).
    const tt = Transform.getMutable(m.tile)
    if (cfg.useTile) {
      bt.scale = Vector3.Zero()
      const s = TILE_SCALE * cfg.pinkTileScale
      // tile origin is y = 0 native with its top at +0.25, so the origin goes on the deck origin of this level
      tt.position = Vector3.create(v.center.x, topY - 0.25 * TILE_SCALE, v.center.z)
      tt.rotation = Quaternion.fromEulerDegrees(0, cfg.pinkTileRotation * 90, 0)
      tt.scale = Vector3.create(s, s, s)
      // Only one pink-zone tile (CONFIG.pinkzone.onlyFirst): the other pink zones get the flat orange copy.
      const src = tileSrcFor(voids, v)
      GltfContainer.createOrReplace(m.tile, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      GltfNodeModifiers.createOrReplace(m.tile, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, bodyMatSrc(src), false, tt.position.y) }] })
      pendingTiles.push(m.tile)
      if (!tilePump) { tilePump = true; engine.addSystem(pumpTileColliders, 1, 'pink-tile-colliders') }
    } else {
      tt.scale = Vector3.Zero()
      if (GltfContainer.getOrNull(m.tile)) GltfContainer.deleteFrom(m.tile)
    }
    const c = cfg.markerColors[(v.level ?? 0) % cfg.markerColors.length] ?? [1, 0.25, 0.7]
    Material.setPbrMaterial(m.box, {
      albedoColor: Color4.create(c[0], c[1], c[2], cfg.markerAlpha),
      emissiveColor: Color3.create(c[0], c[1], c[2]),
      emissiveIntensity: 0.6,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false,
    })
    const lt = Transform.getMutable(m.label)
    lt.position = Vector3.create(v.center.x, topY + 4, v.center.z)
    const ts = TextShape.getMutable(m.label)
    ts.text = '' // label hidden (Luke, Dec 17); was the 'Layer n' text
    ts.textColor = Color4.create(c[0], c[1], c[2], 1)
  })
}

// d20 theme swap: repaint the plates; tiles still loading are repainted by pumpTileColliders.
onThemeChange(() => {
  for (const e of [...pool.map(m => m.tile), ...retiredTiles]) {
    const g = GltfContainer.getOrNull(e)
    // Paint now; pumpTileColliders repaints loading plates with the current theme once they load.
    if (!g) continue
    deferThemePaint(e, () => {
      const gg = GltfContainer.getOrNull(e)
      if (!gg) return
      GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, bodyMatSrc(gg.src), false, Transform.getOrNull(e)?.position.y) }] })
    })
  }
})
