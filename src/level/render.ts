/**
 * render.ts — turns generator tiles into GLB entities (and removes the previous level).
 *
 * Ported from Pixelwars rebuild.ts with paint, bots, lobby and persistent-tile logic removed.
 * Tiles are spawned with no collider, then the collision mask is written once the GLB has loaded
 * (and, with config.reveal, once the grow-in scale is done): a mask written on the spawn frame can
 * bake the collider on the origin, half a metre under the deck.
 */
import { groundTrimSrc } from './groundTrim'
import {
  engine, Transform, GltfContainer, GltfContainerLoadingState, LoadingState, ColliderLayer,
  Tween, EasingFunction, Entity, MeshCollider, MeshRenderer, Material, GltfNodeModifiers, PBMaterial,
  TextureWrapMode, TextureFilterMode,
} from '@dcl/sdk/ecs'
import { Vector2, Vector3, Quaternion, Color4 } from '@dcl/sdk/math'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { Placed, TILE_SCALE, CELL, ROT_OFFSET, MAZE_ORIGIN, BASE_Y, STEP, baseSpawnTile } from './generator'
import { TILES, TILESET } from './tiles'
import { addUnderTileColliders } from './underTileColliders'
import { getTheme, themeBlocks, onThemeChange, Theme } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'

let spawned: Entity[] = []
let spawnTileEntity: Entity | null = null
const teardownQueue: Entity[] = []
interface SpawnStep { p: Placed; delay: number }
let spawnQueue: SpawnStep[] = []
let staggerTiles: Placed[] = []
let deferredTiles: Placed[] = []
let spawnClock = 0
const TEARDOWN_PER_FRAME = 25
const TILES_PER_FRAME = 10
const STAGGER = 0.03

function tileDistSq(p: Placed, fx: number, fz: number): number {
  const x = p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const z = p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
  const dx = x - fx, dz = z - fz
  return dx * dx + dz * dz
}

const TILE_MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
/** fallback: base model for a variant tile, used if the variant GLB is missing (it also carries the tile's collider). */
type TileLoad = { ent: Entity; src: string; wait: number; tries: number; wrote: boolean; full: number; fallback?: string; seals?: number; age?: number; tier?: number; themePainted?: boolean }
const tileLoads: TileLoad[] = []
let pumping = false
let retryGap = 0
/** Tiles of the previous level, kept solid until every tile of the new level has its collider (Dec 17 reload fix). */
let retiring: Entity[] = []
let retirePending = false
/** Seconds since buildLevel; -1 = nothing to watch. */
let watchClock = -1
let watchLogged = false
let playerPad: Entity | null = null
let playerPadPlaced = false
const SAFETY_THICK = 1.0
const PAD_SETTLE_S = 0.5
const PAD_MAX_S = 8
/** Reload pad is never left behind longer than this, even if some tile never reports its collider. */
const PLAYER_PAD_MAX_S = 10
let levelBuiltOnce = false
let sinceBuild = 0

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
  // Preview reload: the avatar stays where it stood (often high up on Layer 1 / 2), and every tile is gone until the
  // level is generated and its GLBs have loaded. Hold it on a pad just under its feet until the new colliders are in.
  engine.addSystem(playerPadSystem, 0, 'reload-player-pad')
}

function playerPadSystem(): void {
  if (playerPadPlaced) return
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  playerPadPlaced = true
  if (levelBuiltOnce && watchClock < 0) return   // level already solid: no pad needed
  const feet = t.position.y
  // Only needed when the avatar is above the old base hold floor (scene.json spawn is near it).
  if (feet < BASE_Y + 3) return
  playerPad = engine.addEntity()
  Transform.create(playerPad, {
    position: Vector3.create(t.position.x, feet - 0.05 - SAFETY_THICK / 2, t.position.z),
    scale: Vector3.create(4, SAFETY_THICK, 4),
  })
  MeshCollider.setBox(playerPad, ColliderLayer.CL_PHYSICS)
  console.log('[Colliders] reload pad under the player at y ' + feet.toFixed(2))
}

function removePlayerPad(): void {
  if (playerPad !== null) { engine.removeEntity(playerPad); playerPad = null }
}

/** Tiles of the current level whose physics collider has not been written yet. */
function pendingColliders(): number {
  let n = spawnQueue.length + staggerTiles.length
  for (const t of tileLoads) if (!t.wrote) n++
  return n
}

export function tileCount(): number {
  return spawned.length
}

export function buildLevel(tiles: Placed[], opts?: { minY?: number; focus?: { x: number; z: number } }): void {
  // Keep the previous level's tiles (and their colliders) until the new tiles' colliders are written.
  if (retirePending) for (const e of retiring) teardownQueue.push(e)
  retiring = spawned
  retirePending = retiring.length > 0
  spawned = []
  levelBuiltOnce = true
  sinceBuild = 0
  watchClock = 0
  watchLogged = false
  spawnQueue = []
  staggerTiles = []
  deferredTiles = []
  spawnClock = 0
  spawnTileEntity = null
  const minY = opts?.minY
  if (minY !== undefined) {
    const initial: Placed[] = []
    for (const p of tiles) {
      if (p.y >= minY) initial.push(p)
      else deferredTiles.push(p)
    }
    const focus = opts?.focus ?? spawnPoint()
    let maxY = -Infinity
    for (const p of initial) if (p.y > maxY) maxY = p.y
    const topBandY = maxY - STEP * 1.2
    initial.sort((a, b) => tileDistSq(a, focus.x, focus.z) - tileDistSq(b, focus.x, focus.z))
    for (const p of initial) {
      // Spawn Layer 1 tiles immediately so the spawn island is solid on Frame 1; stagger Layer 2 nearest-first.
      if (p.y >= topBandY) {
        const e = spawnTile(p, true)
        if (spawnTileEntity === null) spawnTileEntity = e
      } else {
        staggerTiles.push(p)
      }
    }
    if (spawnTileEntity === null && staggerTiles.length) {
      spawnTileEntity = spawnTile(staggerTiles.shift()!, true)
    }
    return
  }
  const spawnTile_ = baseSpawnTile(1, tiles) ?? tiles[0]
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

/** Load the floor around a portal bowl at level start, regardless of the water stage. */
export function preloadPortalLevelTiles(x: number, y: number, z: number): number {
  if (!deferredTiles.length) return 0
  const keep: Placed[] = []
  let n = 0
  for (const p of deferredTiles) {
    const tx = p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
    const tz = p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
    if (Math.abs(tx - x) <= 80 && Math.abs(tz - z) <= 80 && p.y >= y - 45 && p.y <= y + 45) {
      staggerTiles.push(p)
      n++
    } else keep.push(p)
  }
  deferredTiles = keep
  return n
}

/** Stream deferred level tiles down to minY, nearest-first to (fx, fz), spread across frames. */
export function revealLevelTilesDownTo(minY: number, fx: number, fz: number): number {
  if (!deferredTiles.length) return 0
  const ready: Placed[] = []
  const keep: Placed[] = []
  for (const p of deferredTiles) {
    if (p.y >= minY) ready.push(p)
    else keep.push(p)
  }
  if (!ready.length) return 0
  deferredTiles = keep
  ready.sort((a, b) => tileDistSq(a, fx, fz) - tileDistSq(b, fx, fz))
  for (const p of ready) staggerTiles.push(p)
  return ready.length
}

let externalSpawnFloorReady: (() => boolean) | null = null
export function setExternalSpawnFloorReady(fn: (() => boolean) | null): void {
  externalSpawnFloorReady = fn
}

/** True once the spawn tile's GLB has loaded with its physics collider written. */
export function isSpawnFloorReady(): boolean {
  if (externalSpawnFloorReady) return externalSpawnFloorReady()
  const e = spawnTileEntity
  if (e === null) return false
  const g = GltfContainer.getOrNull(e)
  if (!g || (((g.visibleMeshesCollisionMask ?? 0) | (g.invisibleMeshesCollisionMask ?? 0)) & ColliderLayer.CL_PHYSICS) === 0) return false
  if (GltfContainerLoadingState.getOrNull(e)?.currentState !== LoadingState.FINISHED) return false
  // The Layer 1 spawn tile (spawn.ts) is not known here, and baseSpawnTile is the old low base tile:
  // wait until every tile of the new level has its collider written, so the real spawn tile is solid too.
  return spawnQueue.length === 0 && pendingColliders() === 0
}

const PRESETS: Record<string, [number, number, number]> = { terracotta: [0.86, 0.45, 0.3], pink: [1.0, 0.66, 0.62], grey: [0.82, 0.82, 0.84], orange: [1.0, 0.8, 0.6] }
type TileColor = typeof CONFIG.tileColor
const rgb = (c: TileColor): [number, number, number] => typeof c === 'string' ? (PRESETS[c] ?? PRESETS.pink) : c
const HEIGHT_GRADIENT_TEX: Record<Theme, string> = {
  default: 'assets/textures/height-gradient-default.png',
  neon: 'assets/textures/height-gradient-neon.png',
  sunset: 'assets/textures/height-gradient-sunset.png',
  blue: 'assets/textures/height-gradient-blue.png',
}
const HEIGHT_GRADIENT_STOPS: Record<Theme, readonly [number, number, number, number][]> = {
  default: [
    [0.00,  68 / 255,  24 / 255,  72 / 255],
    [0.20, 118 / 255,  36 / 255,  74 / 255],
    [0.45, 173 / 255,  62 / 255,  72 / 255],
    [0.75, 214 / 255, 107 / 255,  71 / 255],
    [1.00, 232 / 255, 134 / 255,  86 / 255],
  ],
  neon: [
    [0.00,  58 / 255,  22 / 255, 143 / 255],
    [0.50, 184 / 255,  37 / 255, 217 / 255],
    [1.00, 255 / 255,  45 / 255, 143 / 255],
  ],
  sunset: [
    [0.00, 184 / 255,  41 / 255,  94 / 255],
    [0.52, 255 / 255, 122 / 255,  47 / 255],
    [1.00, 255 / 255, 224 / 255,   0 / 255],
  ],
  blue: [
    [0.00,  12 / 255,  36 / 255, 102 / 255],
    [0.50,  31 / 255, 124 / 255, 240 / 255],
    [1.00, 116 / 255, 220 / 255, 255 / 255],
  ],
}
/** Evaluates the active theme's height gradient at worldY (used for plain pier extension boxes). */
export function heightGradientColor(worldY: number, useDefaultTheme = false): Color4 {
  const theme: Theme = useDefaultTheme ? 'default' : getTheme()
  const stops = HEIGHT_GRADIENT_STOPS[theme]
  const span = Math.max(1, CONFIG.heightGradient.maxY - CONFIG.heightGradient.minY)
  const t = Math.max(0, Math.min(1, (worldY - CONFIG.heightGradient.minY) / span))
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1]
    if (t >= a[0] && t <= b[0]) {
      const f = (t - a[0]) / Math.max(1e-9, b[0] - a[0])
      return Color4.create(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f, 1)
    }
  }
  const last = stops[stops.length - 1]
  return Color4.create(last[1], last[2], last[3], 1)
}
const matCache = new Map<string, PBMaterial>()
/** Per-tile baked masonry (CONFIG.masonry) x tint for a tier (CONFIG.tierColors[tier] ?? CONFIG.tileColor),
 *  or vertical world-Y gradient strip (cached per theme + quantized 0.5 m floor height) when CONFIG.heightGradient.enabled. */
export function tileMaterial(tier: number, model: string, useDefaultTheme = false, worldY?: number, actTheme?: Theme): PBMaterial {
  const theme: Theme = actTheme ?? (useDefaultTheme ? 'default' : getTheme())
  if (CONFIG.heightGradient.enabled && CONFIG.tileSet === 'tiles32' && worldY !== undefined) {
    const qy = Math.round(worldY * 2) / 2
    const key = 'hg|' + theme + '|' + qy
    let m = matCache.get(key)
    if (!m) {
      const span = Math.max(1, CONFIG.heightGradient.maxY - CONFIG.heightGradient.minY)
      const tilingY = CONFIG.heightGradient.uvSpan / span
      const offsetY = (qy - CONFIG.heightGradient.minY) / span
      const tex = Material.Texture.Common({
        src: HEIGHT_GRADIENT_TEX[theme],
        wrapMode: TextureWrapMode.TWM_CLAMP,
        filterMode: TextureFilterMode.TFM_BILINEAR,
        offset: Vector2.create(0, offsetY),
        tiling: Vector2.create(1, tilingY),
      })
      m = { material: { $case: 'pbr', pbr: { texture: tex, albedoColor: Color4.White(), roughness: 0.85, metallic: 0, specularIntensity: 0.3 } } }
      matCache.set(key, m)
    }
    return m
  }
  const tile = model.split('/').pop()!.replace(/\.glb$/, '')
  const key = tier + '|' + tile + ('|' + theme)
  let m = matCache.get(key)
  if (!m) {
    const [r, g, b] = (useDefaultTheme ? null : themeBlocks()) ?? rgb((CONFIG.tierColors[tier] as TileColor | undefined) ?? CONFIG.tileColor)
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
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_shortcol/')   // short tile_collider (stays above y = 0); tiles32_tall originals untouched
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  const base = model.replace('/tiles32/', '/tiles32_arch/').replace(/\.glb$/, '')
  if (CONFIG.masonry === 'modeled') return base + '.glb'
  const need = y / TILE_SCALE + 0.5   // native units from the deck down to world y = 0
  const d = LITE_DEPTHS.find(v => v >= need) ?? 100
  return base + '-lite-d' + d + '.glb'
}

/** The dressing pass's variant, only if CONFIG.dress.catalogue lists it (the list is the promise that the GLB exists). */
function catalogued(p: Placed): string | undefined {
  const list: readonly string[] | undefined = (CONFIG.dress.catalogue as Partial<Record<string, readonly string[]>>)[p.type]
  return p.variant && list?.includes(p.variant) ? p.variant : undefined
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
  const variant = !p.kind && !p.model && p.type !== 'end' ? (CONFIG.tileVariants[p.type] ?? catalogued(p)) : undefined
  const baseSrc = modeledSrc(p.model ?? TILES[p.type].model, p.y)
  const src = groundTrimSrc(variant ? `assets/models/tiles32_variants/tile32-${p.type}-${variant}.glb` : baseSrc, p.y)
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  tileLoads.push({ ent: e, src, wait: 0, tries: 0, wrote: false, full: fullScale, fallback: variant ? baseSrc : undefined, tier: p.tier ?? 0 })
  tileTiers.set(e, p.tier ?? 0)
  if (!pumping) { pumping = true; engine.addSystem(pumpColliders, 1, 'tile-colliders') }
  if (!full) {
    Tween.create(e, {
      mode: Tween.Mode.Scale({ start: Vector3.create(0.001, 0.001, 0.001), end: Vector3.create(fullScale, fullScale, fullScale) }),
      duration: 500,
      easingFunction: EasingFunction.EF_EASEOUTBACK,
    })
  }
  spawned.push(e)
  // shortcol tile_collider stops ~2 native under the deck: add arch-band + pier colliders down to y = 0.
  for (const c of addUnderTileColliders(e, src, p.y, fullScale)) spawned.push(c)
  // The GLB pier stops 100 m under the deck. High tiers would leave it hanging, so carry it on to the ground
  // with a plain 10×10 box (no collider: nothing can walk there).
  const pierBottom = p.y - TILESET.pierDepth * TILE_SCALE * TILES[p.type].modelScale
  const mat = tileMaterial(p.tier ?? 0, src, false, p.y)
  if (CONFIG.tileSet === 'tiles32') GltfNodeModifiers.create(e, { modifiers: [{ path: CONFIG.tileNodePath, material: mat }] })
  const groundY = BEVY_TEST_Y_OFFSET // pier extension boxes end at the world ground (y = 0, shifted by the Bevy test offset)
  if (pierBottom > groundY + 0.05) {
    const x = p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), z = p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
    const ext = engine.addEntity()
    // same footprint, centre and material as the GLB pier, so the join does not show
    Transform.create(ext, { position: Vector3.create(x, (pierBottom + groundY) / 2, z), scale: Vector3.create(10 * TILE_SCALE, pierBottom - groundY + 0.02, 10 * TILE_SCALE) })
    MeshRenderer.setBox(ext)
    // plain tint only: a default box UV would stretch the texture over the whole column
    const pierAlbedo = CONFIG.heightGradient.enabled ? heightGradientColor((pierBottom + groundY) / 2) : (mat.material as any).pbr.albedoColor
    Material.setPbrMaterial(ext, { albedoColor: pierAlbedo, roughness: 1, metallic: 0, specularIntensity: 0 })
    spawned.push(ext)
    pierBoxes.push({ e: ext, tier: p.tier ?? 0, src, y: (pierBottom + groundY) / 2 })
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
    if (!item.wrote && state === LoadingState.FINISHED && scale >= item.full * 0.99) {
      const mesh = GltfContainer.getMutable(item.ent)
      // tiles32 GLBs carry a flush invisible 'tile_collider' solid (the outline hull with outward normals);
      // the visible inverted outline hull must not collide (it snagged the avatar at ramp kinks at 2x scale)
      const ownCollider = CONFIG.tileSet === 'tiles32'
      mesh.visibleMeshesCollisionMask = ownCollider ? 0 : TILE_MASK
      mesh.invisibleMeshesCollisionMask = ownCollider ? TILE_MASK : 0
      item.wrote = true
      // Write again next frame (as Pixelwars does): the first write can land before the renderer placed the mesh.
      item.seals = 1
      keep.push(item)
      continue
    }
    if (item.wrote && state === LoadingState.FINISHED) {
      const mesh = GltfContainer.getMutable(item.ent)
      const ownCollider = CONFIG.tileSet === 'tiles32'
      mesh.visibleMeshesCollisionMask = ownCollider ? 0 : TILE_MASK
      mesh.invisibleMeshesCollisionMask = ownCollider ? TILE_MASK : 0
      item.seals = (item.seals ?? 1) - 1
      if (item.seals > 0) keep.push(item)
      continue
    }
    const failed = state === LoadingState.NOT_FOUND || state === LoadingState.FINISHED_WITH_ERROR
    const never = state === undefined || state === LoadingState.UNKNOWN
    item.wait += dt
    if (state === LoadingState.NOT_FOUND && item.fallback) {
      console.log(`[Tiles] variant missing, using base model: ${item.src}`)
      item.src = item.fallback
      item.fallback = undefined
      item.wait = 0
      GltfContainer.createOrReplace(item.ent, { src: item.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      keep.push(item)
      continue
    }
    if (item.tries < 3 && !retried && retryGap <= 0 && ((failed && item.wait >= 1) || (never && item.wait >= 6))) {
      retried = true
      retryGap = 0.75
      item.tries++
      item.wait = 0
      console.log(`[Tiles] mesh not in, retry ${item.tries} src=${item.src}`)
      GltfContainer.deleteFrom(item.ent)
      GltfContainer.create(item.ent, { src: item.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    }
    item.age = (item.age ?? 0) + dt
    if (!item.wrote && item.age >= 4 && state !== LoadingState.LOADING) {
      // Never leave a tile with mask 0 forever (e.g. loading state never reported after a preview reload).
      const mesh = GltfContainer.getMutable(item.ent)
      const ownCollider = CONFIG.tileSet === 'tiles32'
      mesh.visibleMeshesCollisionMask = ownCollider ? 0 : TILE_MASK
      mesh.invisibleMeshesCollisionMask = ownCollider ? TILE_MASK : 0
      item.wrote = true
      console.log('[Colliders] fallback mask write src=' + item.src + ' state=' + (state ?? 'none'))
      keep.push(item)
      continue
    }
    if (item.tries >= 3 && item.age >= 6 && (failed || never)) {
      // retry again later instead of dropping the tile with no collider
      item.tries = 0
      item.wait = 0
    }
    keep.push(item)
  }
  tileLoads.length = 0
  for (const i of keep) tileLoads.push(i)
  if (!tileLoads.length) { engine.removeSystem('tile-colliders'); pumping = false }
}

// ─── d20 theme swap (Luke, Dec 23) ────────────────────────────────────────────
// Level blocks are recoloured in place: the body material override (GltfNodeModifiers) is rewritten with the theme tint,
// so nothing reloads. Tiles still loading get the theme once their GLB reports FINISHED (theme pump), because a
// material written before the mesh is in may not stick.
const pierBoxes: { e: Entity; tier: number; src: string; y: number }[] = []
const tileTiers = new Map<Entity, number>()
let themePumpOn = false
function paintTile(item: TileLoad): void {
  if (CONFIG.tileSet !== 'tiles32' || !GltfContainer.getOrNull(item.ent)) return
  const y = Transform.getOrNull(item.ent)?.position.y
  GltfNodeModifiers.createOrReplace(item.ent, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(item.tier ?? 0, item.src, false, y) }] })
}
function themePump(): void {
  let waiting = false
  for (const item of tileLoads) {
    if (item.themePainted || !GltfContainer.getOrNull(item.ent)) continue
    if (GltfContainerLoadingState.getOrNull(item.ent)?.currentState === LoadingState.FINISHED) {
      deferThemePaint(item.ent, () => paintTile(item))
      item.themePainted = true
    } else waiting = true
  }
  if (!waiting) { engine.removeSystem('tile-theme'); themePumpOn = false }
}
onThemeChange(() => {
  let waiting = false
  for (const item of tileLoads) {
    if (!GltfContainer.getOrNull(item.ent)) continue
    // Write now, even if the client has not reported FINISHED. Keep the post-load repaint as well,
    // because a material override written before the mesh is loaded may not stick.
    deferThemePaint(item.ent, () => paintTile(item))
    if (GltfContainerLoadingState.getOrNull(item.ent)?.currentState === LoadingState.FINISHED) item.themePainted = true
    else { item.themePainted = false; waiting = true }
  }
  const live = new Set<Entity>(spawned)
  for (const e of retiring) live.add(e)
  for (const e of teardownQueue) live.add(e)
  for (let i = pierBoxes.length - 1; i >= 0; i--) {
    const b = pierBoxes[i]
    if (!Transform.getOrNull(b.e)) { pierBoxes.splice(i, 1); continue }
    const mat = tileMaterial(b.tier, b.src, false, b.y)
    const pierAlbedo = CONFIG.heightGradient.enabled ? heightGradientColor(b.y) : (mat.material as any).pbr.albedoColor
    deferThemePaint(b.e, () => { if (Transform.getOrNull(b.e)) Material.setPbrMaterial(b.e, { albedoColor: pierAlbedo, roughness: 1, metallic: 0, specularIntensity: 0 }) })
  }
  const loading = new Set<Entity>(tileLoads.map(t => t.ent))
  for (const e of live) {
    if (!GltfContainer.getOrNull(e) || loading.has(e)) continue
    const src = GltfContainer.get(e).src
    const y = Transform.getOrNull(e)?.position.y
    deferThemePaint(e, () => {
      if (!GltfContainer.getOrNull(e)) return
      // Read the theme / height when the write runs: a ripple may apply it a few frames later.
      const yy = Transform.getOrNull(e)?.position.y ?? y
      GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(tileTiers.get(e) ?? 0, GltfContainer.get(e).src, false, yy) }] })
    })
  }
  if (waiting && !themePumpOn) { themePumpOn = true; engine.addSystem(themePump, 1, 'tile-theme') }
})


// Reveal cascade + chunked teardown.
engine.addSystem((dt: number) => {
  if (staggerTiles.length) {
    const n = Math.min(TILES_PER_FRAME, staggerTiles.length)
    for (let i = 0; i < n; i++) spawnTile(staggerTiles.shift()!, true)
  }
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

// Collider watch: once every new tile has its collider written (plus a short settle), drop the
// reload pad under the player and the previous level's tiles.
engine.addSystem((dt: number) => {
  sinceBuild += dt
  if (playerPad !== null && sinceBuild > PLAYER_PAD_MAX_S) removePlayerPad()
  if (watchClock < 0) return
  watchClock += dt
  const pending = pendingColliders()
  if (pending > 0 && watchClock < PAD_MAX_S) return
  if (pending === 0 && watchClock < PAD_SETTLE_S) return
  if (!watchLogged) {
    watchLogged = true
    console.log('[Colliders] new level colliders ' + (pending === 0 ? 'ready' : 'still pending: ' + pending) + ' after ' + watchClock.toFixed(2) + ' s')
  }
  if (pending > 0) return   // keep the pads and the old tiles while anything is still without a collider
  removePlayerPad()
  if (retirePending) {
    for (const e of retiring) teardownQueue.push(e)
    retiring = []
    retirePending = false
  }
  watchClock = -1
})




