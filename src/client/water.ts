/**
 * water.ts — scene water + walking-in-water effects, ported from Flagtag (systems/waterSurface.ts, waterSplashSystem.ts,
 * waterSystem.ts wade sound, UnderwaterLayer). Flagtag's drowning, run lock, death/respawn and lever rise are NOT ported.
 *
 * - Surface: one baked GLB, a square covering the scene edge to edge (default) or a circular disk (config.water.shape) (assets/models/water-waves*.glb, npm run build-water) with a looping morph-target ripple clip,
 *   glossy PBR and a scrolling soft normal, centred on the scene; the circle is inscribed in the scene (Pixelwars shape). No collider: it never blocks anything.
 * - Local player only (as in Flagtag): billboard splash pool, looped wade sound, a plunge burst on entering from above, and an
 *   underwater tint flag read by ui.tsx.
 * - Optional sea bed collider (config.water.floorCollider) with a wade rescue back to the last deck.
 */
import {
  engine, Entity, Transform, MeshRenderer, MeshCollider, ColliderLayer, Material, MaterialTransparencyMode,
  Animator, Tween, GltfContainer, GltfNodeModifiers, Billboard, BillboardMode, AudioSource,
  TextureFilterMode, TextureWrapMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Vector2, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { CONFIG } from '../config'
import { WATER_SURFACE } from './waterLook'

const W = WATER_SURFACE
const WADE_SOUND_SRC = 'assets/sounds/water.mp3'
/** Pixelwars ocean bed (src/shared/waterLook.ts OCEAN_AMBIENCE_SRC there). */
const AMBIENCE_SRC = 'assets/sounds/ocean.mp3'
/** Feet this far under the surface still count as wading (deeper = sinking, no wade effects). */
const WADE_BAND = 2.0
const HEAD_HEIGHT = 1.7

export const waterState = { underwater: false }

let wadeS = 0
/** Seconds the player has stood in the water above a sea bed (0 unless floorCollider is on). session.ts rescues past wadeRescueS. */
export function getWadeSeconds(): number { return wadeS }
export function resetWade(): void { wadeS = 0 }

function sceneSize(): number { return CONFIG.parcels * 16 }
/** Diameter of the water circle (m). */
const isCircle = (): boolean => CONFIG.water.shape === 'circle'

function waterSize(): number {
  const s = CONFIG.water.size > 0 ? CONFIG.water.size : sceneSize()
  return Math.min(s, sceneSize())
}

function repeatTex(src: string) {
  return Material.Texture.Common({
    src,
    wrapMode: TextureWrapMode.TWM_REPEAT,
    filterMode: TextureFilterMode.TFM_TRILINEAR,
    tiling: Vector2.create(1, 1),
  })
}

function shade() {
  const c = W.color
  const hi = W.glossReflectivity
  return {
    albedoColor: Color4.create(c.r, c.g, c.b, W.clear ? W.clearAlpha : c.a),
    metallic: W.metallic,
    roughness: W.gloss ? W.glossRoughness : W.roughness,
    specularIntensity: W.gloss ? W.glossSpecular : W.specular,
    reflectivityColor: W.gloss ? Color3.create(hi.r, hi.g, hi.b) : Color3.create(c.r, c.g, c.b),
    transparencyMode: W.clear ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
    castShadows: false as const,
    texture: repeatTex(W.albedoSrc),
    bumpTexture: Material.Texture.Common({
      src: W.softNormalSrc,
      wrapMode: TextureWrapMode.TWM_REPEAT,
      filterMode: TextureFilterMode.TFM_TRILINEAR,
    }),
  }
}

function scrollTexture(ent: Entity): void {
  const x = W.softNormalDirX, z = W.softNormalDirZ
  const len = Math.hypot(x, z) || 1
  Tween.setTextureMoveContinuous(ent, Vector2.create(x / len, z / len), W.softNormalSpeed)
}

let surfaceY = 0
const fullSrc = (): string => (isCircle() ? W.meshSrc : W.squareMeshSrc)
const liteSrc = (): string => (isCircle() ? W.meshLiteSrc : W.squareMeshLiteSrc)

function addWaveMesh(src: string, playClip: boolean): Entity {
  const k = waterSize() / W.meshSizeM
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(sceneSize() / 2, surfaceY, sceneSize() / 2),
    scale: Vector3.create(k, CONFIG.water.waveScale, k),
  })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  if (playClip) {
    Animator.create(e, {
      states: [{ clip: 'wave', playing: true, loop: true, speed: W.clipS / Math.max(0.01, W.periodS), weight: 1 }],
    })
  }
  GltfNodeModifiers.create(e, {
    modifiers: [{ path: '', castShadows: false, material: { material: { $case: 'pbr', pbr: shade() } } }],
  })
  scrollTexture(e)
  return e
}

/** Flat plane (waves off): the same scrolling normal, no morph clip. */
function addFlatPlane(): Entity {
  const e = engine.addEntity()
  const s = waterSize()
  Transform.create(e, {
    position: Vector3.create(sceneSize() / 2, surfaceY, sceneSize() / 2),
    scale: Vector3.create(s - 1, 0.02, s - 1),
  })
  if (isCircle()) MeshRenderer.setCylinder(e, 0.5, 0.5)
  else MeshRenderer.setBox(e)
  Material.setPbrMaterial(e, shade())
  return e
}

function addSeaBed(): void {
  const e = engine.addEntity()
  const s = waterSize()
  Transform.create(e, {
    position: Vector3.create(sceneSize() / 2, CONFIG.water.floorY - 0.5, sceneSize() / 2),
    scale: Vector3.create(s - 1, 1, s - 1),
  })
  if (isCircle()) MeshRenderer.setCylinder(e, 0.5, 0.5)
  else MeshRenderer.setBox(e)
  const c = W.floorColor
  Material.setPbrMaterial(e, {
    albedoColor: Color4.create(c.r, c.g, c.b, c.a),
    roughness: 0.5, metallic: 0, specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_OPAQUE, castShadows: false,
  })
  if (isCircle()) MeshCollider.setCylinder(e, 0.5, 0.5, ColliderLayer.CL_PHYSICS)
  else MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
}

function watchMobile(desktop: Entity): void {
  let age = 0
  function tick(dt: number): void {
    age += dt
    if (isMobile()) {
      engine.removeEntity(desktop)
      addWaveMesh(liteSrc(), true)
      engine.removeSystem(tick)
    } else if (age > 5) engine.removeSystem(tick)
  }
  engine.addSystem(tick)
}

// ── Splashes (waterSplashSystem.ts) ──
const POOL_SIZE = 16
const SPLASH_LIFETIME = 0.5
const SPLASH_MAX_HEIGHT = 0.6
const SPLASH_SIZE = 0.25
const SPLASH_INTERVAL = 0.15
const SPLASH_SCATTER = 0.4
const HIDDEN = Vector3.create(0, -200, 0)

type Splash = { e: Entity; born: number; active: boolean; x: number; z: number; y: number; vx: number; vz: number; vy: number }
const pool: Splash[] = []
let poolIdx = 0
let clock = 0
let spawnTimer = 0

function initPool(): void {
  for (let i = 0; i < POOL_SIZE; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: HIDDEN, scale: Vector3.Zero() })
    MeshRenderer.setPlane(e)
    Billboard.create(e, { billboardMode: BillboardMode.BM_ALL })
    Material.setPbrMaterial(e, {
      albedoColor: Color4.create(0.85, 0.92, 1, 0.7),
      emissiveColor: Color4.create(0.7, 0.85, 1, 1),
      emissiveIntensity: 0.5,
      roughness: 1, metallic: 0, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false,
    })
    pool.push({ e, born: 0, active: false, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 })
  }
}

function spawnSplash(x: number, z: number, y: number, power = 1): void {
  const s = pool[poolIdx % POOL_SIZE]
  poolIdx++
  s.active = true
  s.born = clock
  s.x = x + (Math.random() - 0.5) * SPLASH_SCATTER * power
  s.z = z + (Math.random() - 0.5) * SPLASH_SCATTER * power
  s.y = y
  s.vx = (Math.random() - 0.5) * 0.5 * power
  s.vz = (Math.random() - 0.5) * 0.5 * power
  s.vy = (SPLASH_MAX_HEIGHT / SPLASH_LIFETIME) * (1.5 + Math.random() * 0.5) * (0.8 + 0.5 * power)
  const t = Transform.getMutable(s.e)
  t.position = Vector3.create(s.x, y + 0.1, s.z)
  const sz = SPLASH_SIZE * (0.6 + Math.random() * 0.8) * (0.8 + 0.4 * power)
  t.scale = Vector3.create(sz, sz, sz)
}

function animateSplashes(): void {
  for (const s of pool) {
    if (!s.active) continue
    const age = clock - s.born
    const progress = age / SPLASH_LIFETIME
    const t = Transform.getMutable(s.e)
    if (progress >= 1) {
      s.active = false
      t.position = HIDDEN
      t.scale = Vector3.Zero()
      continue
    }
    const yOff = s.vy * age - 4 * age * age
    t.position = Vector3.create(s.x + s.vx * age, s.y + 0.1 + Math.max(0, yOff), s.z + s.vz * age)
    const fade = progress > 0.5 ? (progress - 0.5) / 0.5 : 0
    const k = SPLASH_SIZE * (1 - fade * 0.7)
    t.scale = Vector3.create(k, k, k)
  }
}

// ── Local player effects ──
let soundEnt: Entity = 0 as Entity
let lastX = 0
let lastZ = 0
let lastY = 0
let havePrev = false

function setSound(on: boolean): void {
  if (!soundEnt) return
  const a = AudioSource.getMutableOrNull(soundEnt)
  if (a && a.playing !== on) a.playing = on
}

function effects(dt: number): void {
  clock += dt
  animateSplashes()
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  const p = t.position
  const half = waterSize() / 2, c = sceneSize() / 2
  const inZone = isCircle()
    ? Math.hypot(p.x - c, p.z - c) <= half
    : Math.abs(p.x - c) <= half && Math.abs(p.z - c) <= half

  waterState.underwater = CONFIG.water.underwaterTint && inZone && p.y + HEAD_HEIGHT < surfaceY - 0.05

  const wading = inZone && p.y <= surfaceY && p.y > surfaceY - WADE_BAND
  const planar = havePrev ? Math.hypot(p.x - lastX, p.z - lastZ) : 0
  const moving = dt > 0 && planar / dt > 0.4

  if (CONFIG.water.splashes && inZone) {
    if (havePrev && lastY > surfaceY && p.y <= surfaceY) {
      for (let i = 0; i < 8; i++) spawnSplash(p.x, p.z, surfaceY, 2)
    }
    if (wading && moving) {
      spawnTimer += dt
      if (spawnTimer >= SPLASH_INTERVAL) {
        spawnTimer = 0
        const n = 2 + Math.floor(Math.random() * 2)
        for (let i = 0; i < n; i++) spawnSplash(p.x, p.z, surfaceY)
      }
    } else spawnTimer = wading ? SPLASH_INTERVAL * 0.8 : 0
  }
  setSound(CONFIG.water.sound && wading && moving)

  wadeS = CONFIG.water.floorCollider && inZone && p.y <= surfaceY + 0.1 ? wadeS + dt : 0

  lastX = p.x; lastY = p.y; lastZ = p.z
  havePrev = true
}

let built = false
/** Client only (no ~system imports, so it can be a static import). */
export function setupWater(): void {
  if (built || !CONFIG.water.enabled) return
  built = true
  surfaceY = CONFIG.water.y
  if (CONFIG.water.floorCollider) addSeaBed()
  if (!CONFIG.water.waves) addFlatPlane()
  else if (isMobile()) addWaveMesh(liteSrc(), true)
  else watchMobile(addWaveMesh(fullSrc(), true))
  initPool()
  if (CONFIG.water.ambience) {
    // Pixelwars startOceanAmbience: camera-parented, global, looping, volume 0.2.
    const amb = engine.addEntity()
    Transform.create(amb, { parent: engine.CameraEntity })
    AudioSource.create(amb, { audioClipUrl: AMBIENCE_SRC, playing: true, loop: true, volume: CONFIG.water.ambienceVolume, global: true })
  }
  soundEnt = engine.addEntity()
  Transform.create(soundEnt, { parent: engine.CameraEntity })
  AudioSource.create(soundEnt, { audioClipUrl: WADE_SOUND_SRC, playing: false, loop: true, volume: CONFIG.water.volume, global: true })
  engine.addSystem(effects, 6, 'water-fx')
  console.log('[Water] y=' + surfaceY + ' size=' + waterSize() + ' m shape=' + CONFIG.water.shape + ' waves=' + CONFIG.water.waves + ' floor=' + CONFIG.water.floorCollider)
}
