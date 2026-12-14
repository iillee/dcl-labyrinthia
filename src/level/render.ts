/**
 * render.ts — turns generator tiles into GLB entities (and removes the previous level).
 *
 * Ported from Pixelwars rebuild.ts with paint, bots, lobby and persistent-tile logic removed.
 * Tiles are spawned with no collider, then the collision mask is written once the GLB has loaded
 * (and, with config.reveal, once the grow-in scale is done): a mask written on the spawn frame can
 * bake the collider on the origin, half a metre under the deck.
 */
import {
  engine, Transform, GltfContainer, GltfContainerLoadingState, LoadingState, ColliderLayer,
  Tween, EasingFunction, Entity, MeshCollider, MeshRenderer, Material, GltfNodeModifiers, PBMaterial,
  TextureWrapMode, TextureFilterMode,
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { Placed, TILE_SCALE, CELL, ROT_OFFSET, MAZE_ORIGIN, BASE_Y, baseSpawnTile } from './generator'
import { TILES, TILESET } from './tiles'

let spawned: Entity[] = []
let spawnTileEntity: Entity | null = null
const teardownQueue: Entity[] = []
interface SpawnStep { p: Placed; delay: number }
let spawnQueue: SpawnStep[] = []
let spawnClock = 0
const TEARDOWN_PER_FRAME = 25
const STAGGER = 0.03

const TILE_MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
type TileLoad = { ent: Entity; src: string; wait: number; tries: number; wrote: boolean; full: number }
const tileLoads: TileLoad[] = []
let pumping = false
let retryGap = 0

/** Where the player stands: centre of the RED base cell (grid 0,0), 1.5 m above the L0 deck origin. */
export function spawnPoint(): { x: number; y: number; z: number } {
  return { x: 0.5 * CELL + MAZE_ORIGIN, y: BASE_Y + 1.5, z: 0.5 * CELL + MAZE_ORIGIN }
}

/** Small invisible collider under the spawn point so a joining avatar never falls while the first GLB loads. */
export function installHoldFloor(): void {
  const s = spawnPoint()
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(s.x, BASE_Y + 0.0, s.z), scale: Vector3.create(6, 0.8, 6) })
  MeshCollider.setBox(e)
}

export function tileCount(): number {
  return spawned.length
}

export function buildLevel(tiles: Placed[]): void {
  for (const e of spawned) teardownQueue.push(e)
  spawned = []
  spawnQueue = []
  spawnClock = 0
  spawnTileEntity = null
  const spawnTile_ = baseSpawnTile(1, tiles)
  for (const p of tiles) {
    // The spawn tile is always placed at full size so the avatar can land on it straight away.
    if (!CONFIG.reveal || p === spawnTile_) {
      const e = spawnTile(p, true)
      if (p === spawnTile_) spawnTileEntity = e
    } else {
      spawnQueue.push({ p, delay: spawnQueue.length * STAGGER })
    }
  }
}

/** True once the spawn tile's GLB has loaded with its physics collider written. */
export function isSpawnFloorReady(): boolean {
  const e = spawnTileEntity
  if (e === null) return false
  const g = GltfContainer.getOrNull(e)
  if (!g || (((g.visibleMeshesCollisionMask ?? 0) | (g.invisibleMeshesCollisionMask ?? 0)) & ColliderLayer.CL_PHYSICS) === 0) return false
  return GltfContainerLoadingState.getOrNull(e)?.currentState === LoadingState.FINISHED
}

const PRESETS: Record<string, [number, number, number]> = { terracotta: [0.86, 0.45, 0.3], pink: [1.0, 0.66, 0.62], grey: [0.82, 0.82, 0.84], orange: [1.0, 0.8, 0.6] }
type TileColor = typeof CONFIG.tileColor
const rgb = (c: TileColor): [number, number, number] => typeof c === 'string' ? (PRESETS[c] ?? PRESETS.pink) : c
const matCache = new Map<string, PBMaterial>()
/** Per-tile baked masonry (CONFIG.masonry) x tint for a tier (CONFIG.tierColors[tier] ?? CONFIG.tileColor). */
export function tileMaterial(tier: number, model: string): PBMaterial {
  const tile = model.split('/').pop()!.replace(/\.glb$/, '')
  const key = tier + '|' + tile
  let m = matCache.get(key)
  if (!m) {
    const [r, g, b] = rgb((CONFIG.tierColors[tier] as TileColor | undefined) ?? CONFIG.tileColor)
    // Each tile GLB has its own non-overlapping UV atlas, so the texture is CLAMPed (not repeated); trilinear = mipmapped.
    const tex = (CONFIG.masonry === 'painted' || CONFIG.masonry === 'accent' || CONFIG.masonry === 'hybrid') && CONFIG.tileSet === 'tiles32'
      ? (CONFIG.masonry === 'hybrid'
        ? Material.Texture.Common({ src: 'assets/textures/ashlar_joints.png', wrapMode: TextureWrapMode.TWM_REPEAT, filterMode: TextureFilterMode.TFM_TRILINEAR })
        : Material.Texture.Common({ src: `assets/textures/masonry/${tile}-${CONFIG.masonry}.png`, wrapMode: TextureWrapMode.TWM_CLAMP, filterMode: TextureFilterMode.TFM_TRILINEAR }))
      : undefined
    m = { material: { $case: 'pbr', pbr: { texture: tex, albedoColor: Color4.create(r, g, b, 1), roughness: 0.85, metallic: 0, specularIntensity: 0.3 } } }
    matCache.set(key, m)
  }
  return m
}

/** 'modeled' / 'modeled-lite': swap the tiles32 GLB for its tiles32_arch twin (lite: column blocks only down to the ground). */
const LITE_DEPTHS = [20, 45, 70, 100]
function modeledSrc(model: string, y: number): string {
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_tall/')
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  const base = model.replace('/tiles32/', '/tiles32_arch/').replace(/\.glb$/, '')
  if (CONFIG.masonry === 'modeled') return base + '.glb'
  const need = y / TILE_SCALE + 0.5   // native units from the deck down to world y = 0
  const d = LITE_DEPTHS.find(v => v >= need) ?? 100
  return base + '-lite-d' + d + '.glb'
}

function spawnTile(p: Placed, full: boolean): Entity {
  const [dx, dz] = ROT_OFFSET[p.r]
  const e = engine.addEntity()
  const fullScale = TILE_SCALE * TILES[p.type].modelScale
  const scale = full ? fullScale : 0.001
  Transform.create(e, {
    position: Vector3.create(p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), p.y, p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)),
    rotation: Quaternion.fromEulerDegrees(0, p.r * 90, 0),
    scale: Vector3.create(scale, scale, scale),
  })
  const src = modeledSrc(p.model ?? TILES[p.type].model, p.y)
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  tileLoads.push({ ent: e, src, wait: 0, tries: 0, wrote: false, full: fullScale })
  if (!pumping) { pumping = true; engine.addSystem(pumpColliders, 1, 'tile-colliders') }
  if (!full) {
    Tween.create(e, {
      mode: Tween.Mode.Scale({ start: Vector3.create(0.001, 0.001, 0.001), end: Vector3.create(fullScale, fullScale, fullScale) }),
      duration: 500,
      easingFunction: EasingFunction.EF_EASEOUTBACK,
    })
  }
  spawned.push(e)
  // The GLB pier stops 100 m under the deck. High tiers would leave it hanging, so carry it on to the ground
  // with a plain 10×10 box (no collider: nothing can walk there).
  const pierBottom = p.y - TILESET.pierDepth * TILE_SCALE * TILES[p.type].modelScale
  const mat = tileMaterial(p.tier ?? 0, src)
  if (CONFIG.tileSet === 'tiles32') GltfNodeModifiers.create(e, { modifiers: [{ path: CONFIG.tileNodePath, material: mat }] })
  if (pierBottom > 0.05) {
    const x = p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), z = p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
    const ext = engine.addEntity()
    // same footprint, centre and material as the GLB pier, so the join does not show
    Transform.create(ext, { position: Vector3.create(x, pierBottom / 2, z), scale: Vector3.create(10 * TILE_SCALE, pierBottom + 0.02, 10 * TILE_SCALE) })
    MeshRenderer.setBox(ext)
    // plain tint only: a default box UV would stretch the texture over the whole column
    Material.setPbrMaterial(ext, { albedoColor: (mat.material as any).pbr.albedoColor, roughness: 1, metallic: 0, specularIntensity: 0 })
    spawned.push(ext)
  }
  return e
}

function pumpColliders(dt: number): void {
  retryGap = Math.max(0, retryGap - dt)
  const keep: TileLoad[] = []
  let retried = false
  for (const item of tileLoads) {
    if (!GltfContainer.getOrNull(item.ent)) continue
    const state = GltfContainerLoadingState.getOrNull(item.ent)?.currentState
    const scale = Transform.getOrNull(item.ent)?.scale.y ?? 0
    if (state === LoadingState.FINISHED && scale >= item.full * 0.99) {
      const mesh = GltfContainer.getMutable(item.ent)
      // tiles32 GLBs carry a flush invisible 'tile_collider' solid (the outline hull with outward normals);
      // the visible inverted outline hull must not collide (it snagged the avatar at ramp kinks at 2x scale)
      const ownCollider = CONFIG.tileSet === 'tiles32'
      mesh.visibleMeshesCollisionMask = ownCollider ? 0 : TILE_MASK
      mesh.invisibleMeshesCollisionMask = ownCollider ? TILE_MASK : 0
      item.wrote = true
      continue
    }
    const failed = state === LoadingState.NOT_FOUND || state === LoadingState.FINISHED_WITH_ERROR
    const never = state === undefined || state === LoadingState.UNKNOWN
    item.wait += dt
    if (item.tries < 3 && !retried && retryGap <= 0 && ((failed && item.wait >= 1) || (never && item.wait >= 6))) {
      retried = true
      retryGap = 0.75
      item.tries++
      item.wait = 0
      console.log(`[Tiles] mesh not in, retry ${item.tries} src=${item.src}`)
      GltfContainer.deleteFrom(item.ent)
      GltfContainer.create(item.ent, { src: item.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    }
    if (item.tries < 3) keep.push(item)
  }
  tileLoads.length = 0
  for (const i of keep) tileLoads.push(i)
  if (!tileLoads.length) { engine.removeSystem('tile-colliders'); pumping = false }
}

// Reveal cascade + chunked teardown.
engine.addSystem((dt: number) => {
  if (spawnQueue.length) {
    spawnClock += dt
    while (spawnQueue.length && spawnQueue[0].delay <= spawnClock) spawnTile(spawnQueue.shift()!.p, false)
  }
  if (teardownQueue.length) {
    const n = Math.min(TEARDOWN_PER_FRAME, teardownQueue.length)
    for (let i = 0; i < n; i++) {
      const e = teardownQueue.pop()!
      const idx = tileLoads.findIndex(t => t.ent === e)
      if (idx >= 0) tileLoads.splice(idx, 1)
      engine.removeEntity(e)
    }
  }
})




