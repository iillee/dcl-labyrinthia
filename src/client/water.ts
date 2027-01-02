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
  TextureFilterMode, TextureWrapMode, GltfContainerLoadingState, LoadingState,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { getTheme, onThemeChange, Theme, themeWater } from './themeState'
import { isMobile } from '@dcl/sdk/platform'
import { CONFIG } from '../config'
import { TEMP_DEBUG_DRAIN_BUTTON, isDebugDrainActive, setDebugDrainActive, clearDebugDrainRun, isDebugDrainRun, restoreDebugDrainFlags } from '../shared/debugDrain' // TEMP debug drain
import { WATER_SURFACE } from './waterLook'
import { STEP } from '../level/generator'

const W = WATER_SURFACE
const WADE_SOUND_SRC = 'assets/sounds/water.mp3'
/** Pixelwars ocean bed (src/shared/waterLook.ts OCEAN_AMBIENCE_SRC there). */
const AMBIENCE_SRC = 'assets/sounds/ocean.mp3'
/** Flagtag's water rise/lower loop (flagtag assets/sounds/waterrise.mp3, 33.7 s, copied untouched). */
const DRAIN_SOUND_SRC = 'assets/sounds/waterrise.mp3'
/** Flagtag plays it global + looping at 0.075; the clip itself is quiet (mean ~-47 dB), so raise this if it is hard to hear. */
// Loudness measured with ffmpeg ebur128: waterrise.mp3 is -42.6 LUFS (peak -13.7 dBFS), the ocean ambience ocean.mp3 is
// -33.8 LUFS and plays at 0.2. At Flagtag's 0.075 the drain loop lands near -65 LUFS, ~17 LU under the ambience, so it was
// inaudible. At 1.0 it sits near -42.6 LUFS, ~5 LU above the ambience (peak stays ~-14 dBFS, no clipping).
const DRAIN_SOUND_VOLUME = 1.0
/** Cryocene's obelisk ignition grind (dcl-snowdrift assets/sounds/obelisk.mp3, 4.4 s, copied untouched). -12.0 LUFS, peak -0.6 dBFS. */
const GRIND_SOUND_SRC = 'assets/sounds/obelisk.mp3'
/** Cryocene plays it at 0.8 on mobile (global); 0.7 here lands near -15 LUFS, clearly above the ocean ambience (~-48 LUFS). */
const GRIND_SOUND_VOLUME = 0.7
/** Seconds the grind plays alone before the waterrise loop joins (capped at 35% of a short drain so the loop still plays). */
const GRIND_LEAD_S = 1.2
/** Feet this far under the surface still count as wading (deeper = sinking, no wade effects). */
const WADE_BAND = 2.0
const HEAD_HEIGHT = 1.7

// ─── Layered translucent water so koi read under the surface (Luke, Dec 27) ───
// The top surface becomes LAYERED_WATER.topAlpha opaque, and 3 more planes of the same water sit below it, all riding the
// live sea height. Koi swim between the top surface and plane 2 (see AMBIENT sea/cistern depths in ambientLife.ts).
// Stacked 0.8 planes pass only 0.2^4 = 0.16% of what is below, but large alpha-blended planes sort by their centre in the
// explorer, so the bottom plane is fully opaque by default: it writes depth and guarantees the submerged level stays hidden.
export const LAYERED_WATER = {
  enabled: true,
  /** Opacity of the top surface (plane 1). */
  topAlpha: 0.8,
  /** Opacity of planes 2 and 3. */
  midAlpha: 0.8,
  /** Opacity of the bottom plane (plane 4). 1 = opaque depth-writing backstop. */
  bottomAlpha: 1.0,
  /** Depth (m) of planes 2, 3 and 4 below the top surface. Plane 2 must stay below the lowest koi belly. */
  depths: [1.1, 2.1, 3.1] as readonly number[],
  /** Thickness (m) of each lower plane box. */
  thickness: 0.02,
}
/** Deep cistern basins: the invisible swim floor is SWIM_DEPTH (1.45 m) under the pool surface, so plane 2 at 1.1 m sits
 *  below the koi and above it; planes 3 and 4 sit under the invisible floor and back the pool against the level below.
 *  Shallow halls have a visible stone floor only 0.35 m under the water, which already backs them, so they get none. */
export const CISTERN_LAYER_DEPTHS: readonly number[] = [1.1, 2.1, 3.1]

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
  // Circle + Pixelwars sea: the disk ends where the Pixelwars rim ends (634 of the 1280 m build, scaled), so the swim
  // zone, swim floor, sea bed and lily pad bounds all stop at the visible rim (1585 m across on the 1600 m scene).
  if (isCircle() && CONFIG.water.pixelwarsSea && !(CONFIG.water.size > 0)) return 2 * 634 * (sceneSize() / 1280)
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

/** Current water colour: the look's own colour, or #00E5FF while the neon theme is on. */
function waterColor() {
  return themeWater(ownTheme ?? getTheme()) ?? W.color
}

function shade() {
  const c = waterColor()
  const hi = W.glossReflectivity
  return {
    albedoColor: Color4.create(c.r, c.g, c.b, LAYERED_WATER.enabled ? LAYERED_WATER.topAlpha : W.clear ? W.clearAlpha : W.color.a),
    metallic: W.metallic,
    roughness: W.gloss ? W.glossRoughness : W.roughness,
    specularIntensity: W.gloss ? W.glossSpecular : W.specular,
    reflectivityColor: W.gloss ? Color3.create(hi.r, hi.g, hi.b) : Color3.create(c.r, c.g, c.b),
    transparencyMode: LAYERED_WATER.enabled || W.clear ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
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

// Fixed pools share the sea's swim depth. The sea wins while a pool is submerged.
export const SWIM_DEPTH = 1.45
type Surface = { x: number; z: number; y: number; sx: number; sz: number }
let pools: Surface[] = []
export function setPoolSurfaces(next: Surface[]): void { pools = next }
export function waterAt(x: number, z: number): number {
  let y = getWaterLevel()
  for (const p of pools) {
    if (p.y > y && Math.abs(x - p.x) <= p.sx / 2 && Math.abs(z - p.z) <= p.sz / 2) y = p.y
  }
  return y
}

/** Same look as the sea surface, at a given opacity (lower water layers). */
function layerShade(alpha: number): SeaShade {
  const base = CONFIG.water.pixelwarsSea ? seaSwellShade() : shade()
  const c = waterColor()
  return {
    ...base,
    albedoColor: Color4.create(c.r, c.g, c.b, alpha),
    transparencyMode: alpha < 0.999 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
  }
}

let layersRoot: Entity = 0 as Entity
/** 3 planes of the same water under the sea surface, children of a root that follows the live sea height. */
function buildSeaLayers(): void {
  if (!LAYERED_WATER.enabled) return
  const S = sceneSize()
  layersRoot = engine.addEntity()
  Transform.create(layersRoot, { position: Vector3.create(S / 2, surfaceY, S / 2) })
  const s = waterSize()
  // Square: unchanged from before the edge work. With the Pixelwars sea the rim ends ~7.5 m inside the parcel edge, so the
  // layers stop there too instead of leaving a strip past the rim. Circle: same 3 layers as cylinders of the disk diameter.
  const rimOuter = 2 * 634 * (sceneSize() / 1280)
  const layerSize = isCircle() ? s : CONFIG.water.pixelwarsSea ? Math.min(s - 1, rimOuter) : s - 1
  LAYERED_WATER.depths.forEach((d, i) => {
    const bottom = i === LAYERED_WATER.depths.length - 1
    const kind: WaterKind = bottom ? 'layerBottom' : 'layerMid'
    const e = engine.addEntity()
    Transform.create(e, { parent: layersRoot, position: Vector3.create(0, -d, 0), scale: Vector3.create(layerSize, LAYERED_WATER.thickness, layerSize) })
    if (isCircle()) MeshRenderer.setCylinder(e, 0.5, 0.5)
    else MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, layerShade(bottom ? LAYERED_WATER.bottomAlpha : LAYERED_WATER.midAlpha))
    themedWater.push({ e, kind, gltf: false })
    scrollTexture(e)
  })
  console.log('[Water] layered sea: top alpha ' + LAYERED_WATER.topAlpha + ', lower planes at -' + LAYERED_WATER.depths.join(' / -') + ' m (bottom alpha ' + LAYERED_WATER.bottomAlpha + ')')
}

function moveLayersRoot(y: number): void {
  if (!layersRoot) return
  const t = Transform.getMutableOrNull(layersRoot)
  if (t) t.position.y = y
}

/** A still patch of the same water as the level sea. Not moved by the level drain. */
export function spawnStillWater(x: number, y: number, z: number, sizeX: number, sizeZ = sizeX): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(x, y, z), scale: Vector3.create(sizeX, 0.02, sizeZ) })
  MeshRenderer.setBox(e)
  const look = CONFIG.water.pixelwarsSea ? seaSwellShade() : shade()
  Material.setPbrMaterial(e, look)
  if (ownTheme === null) themedWater.push({ e, kind: 'still', gltf: false })
  scrollTexture(e)
  return e
}

/** Lower water planes under a deep cistern pool surface (not moved by the level drain). Returns the created entities. */
export function spawnPoolLayers(x: number, y: number, z: number, sizeX: number, sizeZ = sizeX): Entity[] {
  if (!LAYERED_WATER.enabled) return []
  const out: Entity[] = []
  CISTERN_LAYER_DEPTHS.forEach((d, i) => {
    const bottom = i === CISTERN_LAYER_DEPTHS.length - 1
    const e = engine.addEntity()
    // Inset a hair so the side faces never sit flush with the pool walls.
    Transform.create(e, { position: Vector3.create(x, y - d, z), scale: Vector3.create(Math.max(0.1, sizeX - 0.04), LAYERED_WATER.thickness, Math.max(0.1, sizeZ - 0.04)) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, layerShade(bottom ? LAYERED_WATER.bottomAlpha : LAYERED_WATER.midAlpha))
    if (ownTheme === null) themedWater.push({ e, kind: bottom ? 'layerBottom' : 'layerMid', gltf: false })
    scrollTexture(e)
    out.push(e)
  })
  return out
}


// ─── Pixelwars sea, static (CONFIG.water.pixelwarsSea) ─────────────────────────
// Pixelwars water without its waves: the same swell meshes (near / mid / far rings, 16 m radial step) shown at their flat
// base pose (no 'wave' clip, no Animator), the flat rim that fades from the water blue to the pale horizon colour, and
// Pixelwars' two haze rings just inside the parcel edge (the "fog"). Meshes and textures are copies of Pixelwars assets.
// Everything hangs under one root at the scene centre, so setWaterLevel() moves the sea and the haze together.
const SEA = {
  near: 'assets/models/water-swell-48-near.glb',
  mid: 'assets/models/water-swell-48-mid.glb',
  far: 'assets/models/water-swell-48-far.glb',
  lite: 'assets/models/water-swell-48-lite.glb',
  /** Calm copies: same vertices, normals, UVs and triangles, but no 'wave' clip and no morph targets at all, so they
   *  cannot animate. Used when CONFIG.water.seaMotion is 'calm'. */
  nearCalm: 'assets/models/water-swell-48-near-calm.glb',
  midCalm: 'assets/models/water-swell-48-mid-calm.glb',
  farCalm: 'assets/models/water-swell-48-far-calm.glb',
  liteCalm: 'assets/models/water-swell-48-lite-calm.glb',
  flat: 'assets/models/water-flat.glb',
  flatLite: 'assets/models/water-flat-lite.glb',
  /** Circle versions (config.water.shape 'circle'): the far swell clipped to a 576 m disk and circular rim rings whose
   *  horizon fade follows the radius. Near / mid / lite swells are already disks. Same scale and materials. */
  farCircle: 'assets/models/water-swell-48-far-circle.glb',
  farCalmCircle: 'assets/models/water-swell-48-far-calm-circle.glb',
  flatCircle: 'assets/models/water-flat-circle.glb',
  flatLiteCircle: 'assets/models/water-flat-lite-circle.glb',
  haze: 'assets/models/water-haze.glb',
  horizon: 'assets/textures/water-horizon.png',
  horizonGlow: 'assets/textures/water-horizon-glow.png',
  hazeMask: 'assets/textures/water-haze.png',
  /** Pixelwars RIM_COLOR / HAZE_COLOR (midday horizon tone). */
  rim: { r: 0.73, g: 0.83, b: 0.91 },
  hazeColor: { r: 0.73, g: 0.83, b: 0.91, a: 0.92 },
  /** Pixelwars haze band: metres under / above the water, and the second ring's gap and edge inset. */
  hazeBelowM: 24,
  hazeAboveM: 54,
  hazeOuterGapM: 4,
  hazeOuterInsetM: 2,
  /** Pixelwars WATER.edgeInsetM: the rim stops this far inside the parcel edge. */
  edgeInsetM: 6,
  /** The meshes are built for Pixelwars' 80 x 80 parcel scene (1280 m). */
  builtForM: 1280,
}
let seaRoot: Entity = 0 as Entity

type SeaShade = Parameters<typeof Material.setPbrMaterial>[1]
type WaterKind = 'swell' | 'rim' | 'haze' | 'wave' | 'flat' | 'still' | 'layerMid' | 'layerBottom'
const seaPending: { e: Entity; shade: SeaShade; scroll: boolean; kind: WaterKind }[] = []
/** Every water surface that takes the theme colour (haze rings excluded), for the d20 theme swap. */
const themedWater: { e: Entity; kind: WaterKind; gltf: boolean }[] = []
/** Set while water is made that keeps the colour of its own level. */
let ownTheme: Theme | null = null
/** Water made in here has this level's colour for good and is not repainted when the world changes (seed maze cisterns). */
export function withWaterOf<T>(t: Theme, make: () => T): T {
  ownTheme = t
  try { return make() } finally { ownTheme = null }
}
function kindShade(kind: WaterKind): SeaShade {
  if (kind === 'rim') return seaRimShade()
  if (kind === 'layerMid') return layerShade(LAYERED_WATER.midAlpha)
  if (kind === 'layerBottom') return layerShade(LAYERED_WATER.bottomAlpha)
  if (kind === 'haze') return seaHazeShade()
  if (kind === 'swell' || (kind === 'still' && CONFIG.water.pixelwarsSea)) return seaSwellShade()
  return shade()
}
onThemeChange(() => {
  for (const it of seaPending) it.shade = kindShade(it.kind)
  for (let i = themedWater.length - 1; i >= 0; i--) {
    const it = themedWater[i]
    if (!Transform.getOrNull(it.e)) { themedWater.splice(i, 1); continue }
    if (seaPending.some(p => p.e === it.e)) continue   // painted with the current theme once loaded
    const look = kindShade(it.kind)
    if (it.gltf) GltfNodeModifiers.createOrReplace(it.e, { modifiers: [{ path: '', castShadows: false, material: { material: { $case: 'pbr', pbr: look } } }] })
    else Material.setPbrMaterial(it.e, look)
  }
})
let seaWatch = false

/** Materials set before a GLB finishes loading may not stick (Pixelwars water.ts), so shade once it is in. */
function seaPump(): void {
  for (let i = seaPending.length - 1; i >= 0; i--) {
    const it = seaPending[i]
    if (!Transform.getOrNull(it.e)) { seaPending.splice(i, 1); continue }
    if (GltfContainerLoadingState.getOrNull(it.e)?.currentState !== LoadingState.FINISHED) continue
    GltfNodeModifiers.createOrReplace(it.e, {
      modifiers: [{ path: '', castShadows: false, material: { material: { $case: 'pbr', pbr: it.shade } } }],
    })
    if (it.scroll) scrollTexture(it.e)
    seaPending.splice(i, 1)
  }
  if (!seaPending.length) { engine.removeSystem(seaPump); seaWatch = false }
}

function seaMesh(src: string, shade: SeaShade, scroll: boolean, pos = Vector3.Zero(), scale = Vector3.One(), swell = false, kind: WaterKind = 'haze'): Entity {
  const e = engine.addEntity()
  Transform.create(e, { parent: seaRoot, position: pos, scale })
  GltfContainer.create(e, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  // Swell GLBs carry a 'wave' clip that the explorer auto-plays when the entity has no Animator, and the clip's first
  // frame is already a full swell (weights 1,0,1,0,1,0). So always add an Animator: calm = weight 0, which leaves the flat
  // base mesh (all morph weights 0); waves = Pixelwars' looping clip.
  if (swell && CONFIG.water.seaMotion === 'waves') {
    const waves = true
    Animator.create(e, { states: [{ clip: 'wave', playing: waves, loop: true, speed: 1, weight: waves ? 1 : 0 }] })
  }
  seaPending.push({ e, shade, scroll, kind })
  themedWater.push({ e, kind, gltf: true })
  if (!seaWatch) { seaWatch = true; engine.addSystem(seaPump) }
  surfaceEnts.push(e)
  return e
}

/** Pixelwars swellShade: glossy water blue, scrolling soft normal (bump UVs are baked in metres / 120). */
function seaSwellShade(): SeaShade {
  const c = waterColor()
  return {
    albedoColor: Color4.create(c.r, c.g, c.b, LAYERED_WATER.enabled ? LAYERED_WATER.topAlpha : 1),
    metallic: W.metallic,
    roughness: W.gloss ? W.glossRoughness : W.roughness,
    specularIntensity: W.gloss ? W.glossSpecular : W.specular,
    reflectivityColor: W.gloss && !themeWater(ownTheme ?? getTheme()) ? Color3.create(W.glossReflectivity.r, W.glossReflectivity.g, W.glossReflectivity.b) : Color3.create(c.r, c.g, c.b),
    transparencyMode: LAYERED_WATER.enabled ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
    castShadows: false,
    texture: repeatTex(W.albedoSrc),
    bumpTexture: Material.Texture.Common({ src: W.softNormalSrc, wrapMode: TextureWrapMode.TWM_REPEAT, filterMode: TextureFilterMode.TFM_TRILINEAR }),
  }
}

/** Pixelwars addFlat: the rim mask multiplies the water colour, the glow mask adds the horizon colour. */
function seaRimShade(): SeaShade {
  const c = waterColor()
  return {
    texture: Material.Texture.Common({ src: SEA.horizon }),
    albedoColor: Color4.create(c.r, c.g, c.b, LAYERED_WATER.enabled ? LAYERED_WATER.topAlpha : 1),
    emissiveTexture: Material.Texture.Common({ src: SEA.horizonGlow }),
    emissiveColor: Color3.create(SEA.rim.r, SEA.rim.g, SEA.rim.b),
    emissiveIntensity: 1,
    metallic: W.metallic,
    roughness: W.roughness,
    specularIntensity: W.specular,
    reflectivityColor: Color3.create(c.r, c.g, c.b),
    transparencyMode: LAYERED_WATER.enabled ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
    castShadows: false,
  }
}

function seaHazeShade(): SeaShade {
  const c = SEA.hazeColor
  return {
    texture: Material.Texture.Common({ src: SEA.hazeMask }),
    albedoColor: Color4.create(c.r, c.g, c.b, c.a),
    emissiveTexture: Material.Texture.Common({ src: SEA.hazeMask }),
    emissiveColor: Color3.create(c.r, c.g, c.b),
    emissiveIntensity: 0.65,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
  }
}

function buildPixelwarsSea(): void {
  const S = sceneSize()
  const k = S / SEA.builtForM
  seaRoot = engine.addEntity()
  Transform.create(seaRoot, { position: Vector3.create(S / 2, surfaceY, S / 2), scale: Vector3.create(k, 1, k) })
  surfaceEnts.push(seaRoot)
  const swell = seaSwellShade()
  const circle = isCircle()
  const waves = CONFIG.water.seaMotion === 'waves'
  const liteSwell = waves ? SEA.lite : SEA.liteCalm
  const liteRim = circle ? SEA.flatLiteCircle : SEA.flatLite
  const farSwell = circle ? (waves ? SEA.farCircle : SEA.farCalmCircle) : (waves ? SEA.far : SEA.farCalm)
  const rimSrc = circle ? SEA.flatCircle : SEA.flat
  const desktop: Entity[] = []
  if (isMobile()) {
    seaMesh(liteSwell, swell, true, Vector3.Zero(), Vector3.One(), true, 'swell')
    seaMesh(liteRim, seaRimShade(), false, Vector3.Zero(), Vector3.One(), false, 'rim')
  } else {
    desktop.push(seaMesh((waves ? SEA.near : SEA.nearCalm), swell, true, Vector3.Zero(), Vector3.One(), true, 'swell'))
    desktop.push(seaMesh((waves ? SEA.mid : SEA.midCalm), swell, true, Vector3.Zero(), Vector3.One(), true, 'swell'))
    desktop.push(seaMesh(farSwell, swell, true, Vector3.Zero(), Vector3.One(), true, 'swell'))
    desktop.push(seaMesh(rimSrc, seaRimShade(), false, Vector3.Zero(), Vector3.One(), false, 'rim'))
    // Swap to the mobile pair if the client turns out to be mobile a moment later (as the old wave mesh did).
    let age = 0
    const tick = (dt: number): void => {
      age += dt
      if (isMobile()) {
        for (const d of desktop) { engine.removeEntity(d); const i = surfaceEnts.indexOf(d); if (i >= 0) surfaceEnts.splice(i, 1) }
        seaMesh(liteSwell, swell, true, Vector3.Zero(), Vector3.One(), true, 'swell')
        seaMesh(liteRim, seaRimShade(), false, Vector3.Zero(), Vector3.One(), false, 'rim')
        engine.removeSystem(tick)
      } else if (age > 5) engine.removeSystem(tick)
    }
    engine.addSystem(tick)
  }
  // Haze rings (unit cylinder in the GLB; scale = radius, height). Local to the root, so they sit on the water.
  // Circle: no haze rings; the circular rim fades to the horizon colour by itself and the corners are open sky.
  if (circle) {
    console.log('[Water] Pixelwars sea, circle, motion ' + CONFIG.water.seaMotion + ', scene ' + S + ' m, scale ' + k.toFixed(3) + ', disk ' + waterSize().toFixed(1) + ' m')
    return
  }
  const half = SEA.builtForM / 2
  const innerR = Math.max(16, half - 8)
  const outerR = Math.max(innerR + 1, Math.min(innerR + SEA.hazeOuterGapM, half - SEA.hazeOuterInsetM))
  const h1 = SEA.hazeBelowM + SEA.hazeAboveM
  const h2 = h1 * 2
  const center = -SEA.hazeBelowM + h1 / 2
  const haze = seaHazeShade()
  seaMesh(SEA.haze, haze, false, Vector3.create(0, -(h2 / 2 - center), 0), Vector3.create(outerR, h2, outerR))
  seaMesh(SEA.haze, haze, false, Vector3.create(0, -SEA.hazeBelowM, 0), Vector3.create(innerR, h1, innerR))
  console.log('[Water] Pixelwars sea, motion ' + CONFIG.water.seaMotion + ', scene ' + S + ' m, scale ' + k.toFixed(3))
}


let surfaceY = 0
/** Normal (undrained) water height of the current level, set by setWaterLevel. */
let baseY = 0
/** The water surface entities (wave mesh or flat plane), moved by setWaterLevel. */
const surfaceEnts: Entity[] = []
let levelVersion = 0

/** Current water surface height (world Y). */
export function getWaterLevel(): number { return built ? surfaceY : CONFIG.water.y }
/** Alias: the live water surface height, including the core-loop drain animation. */
export const getWaterY = getWaterLevel
/** Normal water height of this level before any drain (lilypads ride relative to it). */
export function getBaseWaterLevel(): number { return built ? baseY : CONFIG.water.y }
/** Changes whenever the water height changes (lilypads rebuild themselves on it). */
export function getWaterLevelVersion(): number { return levelVersion }

/** Move the water surface to world height y (no-op if unchanged or water disabled). */
export function setWaterLevel(y: number): void {
  if (!CONFIG.water.enabled) return
  havePrev = false
  wakeDistance = idleTime = spawnTimer = 0
  for (const r of rings) { r.life = 0; hideRing(r) }
  clearDebugDrainRun() // TEMP debug drain: every new level starts unforced.
  // New level / seed: cancel any drain and snap back to the normal height.
  const wasDrained = drainOffset !== 0 || drainTo !== 0 || drainActive
  drainOffset = 0; drainFrom = 0; drainTo = 0; drainT = 0; drainDur = 0; drainActive = false; drainWanted = false; drainStage = 0
  setDrainSound(false) // instant snap (new level / seed), not a drain: make sure the drain loop is off
  loopDelayLeft = -1
  stopGrindSound()
  baseY = y
  if (Math.abs(y - surfaceY) < 1e-4 && !wasDrained) return
  surfaceY = y
  levelVersion++
  // Pixelwars sea: only the root moves; its children (meshes, haze) are placed relative to it.
  const move = seaRoot ? surfaceEnts.filter(e => e === seaRoot) : surfaceEnts
  for (const e of move) { const t = Transform.getMutableOrNull(e); if (t) t.position.y = y }
  moveLayersRoot(y)
  console.log('[Water] surface moved to y=' + y.toFixed(2))
}
function moveSurface(y: number): void {
  const move = seaRoot ? surfaceEnts.filter(e => e === seaRoot) : surfaceEnts
  for (const e of move) { const t = Transform.getMutableOrNull(e); if (t) t.position.y = y }
  moveLayersRoot(y)
}

// ─── Core-loop drain (Luke, Dec 17) ───────────────────────────────────────────
// The magenta orb resting in the magenta bowl drains the water by drainLevels levels; picking the orb up refills it.
// The offset eases in-out from where the water is now to the target, so putting the orb back mid-animation reverses
// smoothly from the current height. The live height is surfaceY, so everything reading getWaterLevel() follows it.
// Does NOT bump levelVersion (that would rebuild the lilypads every frame); the sea root and its haze move together.
let drainOffset = 0
let drainFrom = 0
let drainTo = 0
let drainT = 0
let drainDur = 0
let drainActive = false
let drainWanted = false

export function drainDistance(): number { return Math.max(0, CONFIG.water.drainLevels) * STEP }

let drainStage = 0
const drainStageListeners: Array<(stage: number) => void> = []
export function onWaterDrainStage(cb: (stage: number) => void): () => void {
  drainStageListeners.push(cb)
  return () => { const i = drainStageListeners.indexOf(cb); if (i >= 0) drainStageListeners.splice(i, 1) }
}
function notifyDrainStage(stage: number): void {
  for (const cb of [...drainStageListeners]) cb(stage)
}
/** Optional explicit water height per drain stage (used by vertical 4-stage prototype); null = normal 0..3 formula. */
let stageTargets: number[] | null = null
export function setWaterStageTargets(targets: number[] | null): void {
  stageTargets = targets && targets.length ? [...targets] : null
}
/** Ask for drain stage = number of orbs seated in their bowls (per-orb volume, Luke Dec 18): 0 (Layer 1 water), 1 (one orb
 *  seated: down drainLevels), 2 (two orbs seated: down 2 x drainLevels) or 3 (all three orbs seated: Layer 4 water). The water never goes below
 *  CONFIG.water.y (1.58 m) so swimmers still sink shoulder-deep above the y = 0 world ground. Safe to call every frame. */
let restoringWaterState = false

/** Orb cleanup/rebuild during a generation swap must not start a refill or drain animation. */
export function setRestoringWaterState(on: boolean): void {
  restoringWaterState = on
}

export function setWaterDrainStage(stage: number): void {
  if (restoringWaterState) return
  if (!CONFIG.water.enabled || !built) return
  const maxSt = stageTargets ? stageTargets.length - 1 : 3
  if (isDebugDrainActive()) return // TEMP debug drain: stay at the bottom; restore recomputes from the seated orbs.
  const st = Math.max(0, Math.min(maxSt, Math.round(stage)))
  // LAB-71: stage 3 (all three orbs seated) always drains all the way to CONFIG.water.y (1.58 m) to uncover the white finish bowl.
  const target = stageTargets ? Math.max(0, baseY - stageTargets[st]) : (st >= 3 ? Math.max(0, baseY - CONFIG.water.y) : Math.min(st * drainDistance(), Math.max(0, baseY - CONFIG.water.y)))
  if (st === drainStage && Math.abs(target - drainTo) < 1e-6) return
  const goingDown = target > drainOffset
  drainStage = st
  drainWanted = st > 0
  drainFrom = drainOffset
  drainTo = target
  const full = goingDown ? CONFIG.water.drainS : CONFIG.water.refillS
  const span = drainDistance() || 1
  drainDur = Math.max(0, full) * Math.abs(drainTo - drainFrom) / span
  drainT = 0
  drainActive = drainDur > 1e-3 && Math.abs(drainTo - drainFrom) > 1e-4
  if (!drainActive) drainOffset = drainTo
  if (drainActive && goingDown) {
    // Drain start (Luke, Dec 17): Cryocene obelisk grind first, then the waterrise loop joins after GRIND_LEAD_S.
    playGrindSound()
    setDrainSound(false)
    loopDelayLeft = Math.min(GRIND_LEAD_S, drainDur * 0.35)
  } else {
    // Refill (water rising), snap, or a reversal to rising: no grind; waterrise loop as before.
    loopDelayLeft = -1
    if (!goingDown) stopGrindSound()
    setDrainSound(drainActive) // loop while the water moves; off if it snapped straight to the target
  }
  applyDrain()
  notifyDrainStage(st)
  console.log('[Drain] stage ' + st + ': water from y ' + (baseY - drainFrom).toFixed(2) + ' to y ' + (baseY - drainTo).toFixed(2) + ' over ' + drainDur.toFixed(1) + ' s')
}
// TEMP debug drain begin ---------------------------------------------------------------------------
function debugSnapWater(stage: number): void {
  const maxSt = stageTargets ? stageTargets.length - 1 : 3
  const st = Math.max(0, Math.min(maxSt, Math.round(stage)))
  const target = stageTargets ? Math.max(0, baseY - stageTargets[st]) : (st >= 3 ? Math.max(0, baseY - CONFIG.water.y) : Math.min(st * drainDistance(), Math.max(0, baseY - CONFIG.water.y)))
  drainStage = st
  drainWanted = st > 0
  drainFrom = drainTo = drainOffset = target
  drainT = 0
  drainDur = 0
  drainActive = false
  loopDelayLeft = -1
  setDrainSound(false)
  stopGrindSound()
  for (const r of rings) { if (r.life) { r.life = 0; hideRing(r) } }
  applyDrain()
  notifyDrainStage(st)
  console.log('[Debug drain] stage ' + st + ': water y ' + (baseY - drainOffset).toFixed(2))
}

export function startDebugDrain(): boolean {
  if (!TEMP_DEBUG_DRAIN_BUTTON || !CONFIG.water.enabled || !built) return false
  setDebugDrainActive(true)
  debugSnapWater(stageTargets ? stageTargets.length - 1 : 3)
  return true
}

/** Restores instantly to the stage computed from the orbs currently seated. */
export function restoreFromDebugDrain(stage: number): void {
  if (!isDebugDrainActive()) return
  setDebugDrainActive(false)
  if (CONFIG.water.enabled && built) debugSnapWater(stage)
}

/** Reset / reseed: cancel the debug run and put the water back to full immediately. */
export function resetDebugDrain(): void {
  if (!isDebugDrainRun()) return
  const wasActive = isDebugDrainActive()
  clearDebugDrainRun()
  if (CONFIG.water.enabled && built && (wasActive || drainStage !== 0)) debugSnapWater(0)
}
// TEMP debug drain end -----------------------------------------------------------------------------

/** ToggleState swap: snap water targets, stage, surface height and debug-drain flags for the incoming generation. */
export function restoreWaterForState(
  targets: number[],
  stage: number,
  debugActive: boolean,
  debugRun: boolean,
): void {
  stageTargets = targets.length ? [...targets] : null
  baseY = targets[0] ?? CONFIG.water.y
  restoreDebugDrainFlags(debugActive, debugRun)
  if (!CONFIG.water.enabled || !built) return
  debugSnapWater(stage)
  // Force the surface and its layers to the restored height even if a previous write was skipped.
  moveSurface(surfaceY)
  levelVersion++
}

export function getWaterDrainStage(): number { return drainStage }
/** True while the surface is easing to a new drain or refill height. */
export function isWaterSurfaceMoving(): boolean { return drainActive }
/** True while the surface is easing downward (orb seated). */
export function isWaterDraining(): boolean { return drainActive && drainTo > drainFrom + 1e-4 }

/** Ask for the drained (true = stage 1) or normal (false = stage 0) water. Safe to call every frame. */
export function setWaterDrained(on: boolean): void { setWaterDrainStage(on ? 1 : 0) }
export function isWaterDrained(): boolean { return drainWanted }

function applyDrain(): void {
  const y = baseY - drainOffset
  if (Math.abs(y - surfaceY) < 1e-5) return
  surfaceY = y
  moveSurface(y)
}

// ─── Water drain / refill sound (Luke, Dec 17) ───────────────────────────────
// Flagtag's interior water cycle loops assets/sounds/waterrise.mp3 (global, looping, volume 0.075) while its water is
// rising or lowering and stops it once the water arrives. Same here: the loop runs only while drainActive is true.
let drainSoundEnt: Entity | null = null
let drainSoundOn = false
// Start/stop with a full AudioSource put (createOrReplace), the same restart pattern the working Labyrinthia sounds use
// (audio.ts, keyOrb.ts), instead of flipping playing on the mutable component.
function setDrainSound(on: boolean): void {
  if (!drainSoundEnt || on === drainSoundOn) return
  drainSoundOn = on
  AudioSource.createOrReplace(drainSoundEnt, {
    audioClipUrl: DRAIN_SOUND_SRC, playing: on, loop: true, volume: DRAIN_SOUND_VOLUME, global: true, currentTime: 0
  })
  console.log('[Water] drain sound ' + (on ? 'start (volume ' + DRAIN_SOUND_VOLUME + ')' : 'stop'))
}

// ─── Obelisk grind on drain start (Luke, Dec 17) ─────────────────────────────
let grindSoundEnt: Entity | null = null
/** >= 0 while the waterrise loop is waiting for the grind lead-in; counts down in drainSystem. */
let loopDelayLeft = -1
function playGrindSound(): void {
  if (!grindSoundEnt) return
  AudioSource.createOrReplace(grindSoundEnt, {
    audioClipUrl: GRIND_SOUND_SRC, playing: true, loop: false, volume: GRIND_SOUND_VOLUME, global: true, currentTime: 0
  })
  console.log('[Water] obelisk grind start (volume ' + GRIND_SOUND_VOLUME + ')')
}
function stopGrindSound(): void {
  if (!grindSoundEnt) return
  const a = AudioSource.getOrNull(grindSoundEnt)
  if (!a || !a.playing) return
  AudioSource.createOrReplace(grindSoundEnt, {
    audioClipUrl: GRIND_SOUND_SRC, playing: false, loop: false, volume: GRIND_SOUND_VOLUME, global: true, currentTime: 0
  })
  console.log('[Water] obelisk grind stop')
}

function drainSystem(dt: number): void {
  if (!drainActive) return
  if (loopDelayLeft >= 0) {
    loopDelayLeft -= dt
    if (loopDelayLeft <= 0) { loopDelayLeft = -1; setDrainSound(true) }
  }
  drainT += dt
  const u = Math.min(1, drainT / drainDur)
  const e = u * u * (3 - 2 * u)
  drainOffset = drainFrom + (drainTo - drainFrom) * e
  if (u >= 1) {
    drainOffset = drainTo
    drainActive = false
    loopDelayLeft = -1
    setDrainSound(false)
    console.log('[Drain] ' + (drainWanted ? 'drained' : 'refilled') + ': water y ' + (baseY - drainOffset).toFixed(2))
  }
  applyDrain()
}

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
  themedWater.push({ e, kind: 'wave', gltf: true })
  surfaceEnts.push(e)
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
  themedWater.push({ e, kind: 'flat', gltf: false })
  surfaceEnts.push(e)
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
      surfaceEnts.splice(surfaceEnts.indexOf(desktop), 1)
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

// Expanding rings share one transparent mask. Recycle the oldest ring at
// capacity so long swims and rapid impacts cannot accumulate entities.
type Ring = { e: Entity; x: number; z: number; start: number; life: number
  radius: number; travel: number; strength: number; alpha: number }
const rings: Ring[] = []
// Ring capacity, and the tiny scale a pooled ring waits at (parked at HIDDEN, y = -200).
const RING_POOL = 16
const RING_IDLE_SCALE = Vector3.create(0.05, 0.05, 0.05)
let wakeDistance = 0
let idleTime = 0

function ring(x: number, z: number, radius: number, travel: number, life: number, strength: number, delay = 0): void {
  if (!CONFIG.water.ripples || !CONFIG.water.enabled) return
  let r = rings.find(v => v.life === 0)
  if (!r && rings.length < RING_POOL) r = makeRing()
  if (!r) r = rings.reduce((a,b) => a.start < b.start ? a : b)
  hideRing(r)
  Object.assign(r, { x,z,start:clock+delay,life,radius,travel,strength,alpha:-1 })
}

// A pooled ring keeps the water-ring material from birth and never drops to scale 0, so Explorer has
// already loaded and decoded the texture before the first lily pad landing (Luke, Dec 22: a white
// box flashed on the first lily ripple). Idle rings sit at HIDDEN with alpha 0.
function makeRing(): Ring {
  const e = engine.addEntity()
  Transform.create(e, { position:HIDDEN, rotation:Quaternion.fromEulerDegrees(90,0,0), scale:RING_IDLE_SCALE })
  MeshRenderer.setPlane(e)
  paintRing(e, 0)
  const r: Ring = { e,x:0,z:0,start:0,life:0,radius:0,travel:0,strength:0,alpha:0 }
  rings.push(r)
  return r
}

function hideRing(r: Ring): void {
  const t = Transform.getMutable(r.e)
  t.position = HIDDEN
  t.scale = RING_IDLE_SCALE
  if (r.alpha !== 0) { r.alpha = 0; paintRing(r.e, 0) }
}

function paintRing(e: Entity, alpha: number): void {
  Material.setPbrMaterial(e, {
    texture: Material.Texture.Common({ src:'assets/images/water-ring.png', wrapMode:TextureWrapMode.TWM_CLAMP }),
    albedoColor:Color4.create(.87,.98,1,alpha), metallic:0, roughness:1, specularIntensity:0,
    transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND, castShadows:false,
  })
}

export function landingRipples(x: number, z: number, radius: number, power: number): void {
  ring(x,z,radius,1.15+power,1.12,.78)
  ring(x,z,radius,.9+power*.6,1.02,.44,.18)
}

function animateRings(): void {
  for (const r of rings) {
    if (!r.life || clock < r.start) continue
    const u = (clock-r.start)/r.life
    const t = Transform.getMutable(r.e)
    if (u >= 1) {
      r.life = 0
      hideRing(r)
      continue
    }
    const diameter = 2.1*(r.radius + r.travel*u*(1.6-.6*u))
    t.position = Vector3.create(r.x,waterAt(r.x,r.z)+.035,r.z)
    t.scale = Vector3.create(diameter,diameter,1)
    const alpha = Math.round(24*r.strength*(1-u*u)*Math.min(1,u*12))/24
    if (alpha === r.alpha) continue
    r.alpha = alpha
    paintRing(r.e, alpha)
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
  animateRings()
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  const p = t.position
  const half = waterSize() / 2, c = sceneSize() / 2
  const inZone = isCircle()
    ? Math.hypot(p.x - c, p.z - c) <= half
    : Math.abs(p.x - c) <= half && Math.abs(p.z - c) <= half

  const localY = waterAt(p.x, p.z)
  waterState.underwater = CONFIG.water.underwaterTint && inZone && p.y + HEAD_HEIGHT < localY - 0.05

  // A bobbing pad can dip a few centimetres below the surface.
  const wading = inZone && p.y <= localY - .09 && p.y > localY - WADE_BAND
  const planar = havePrev ? Math.hypot(p.x - lastX, p.z - lastZ) : 0
  const moving = dt > 0 && planar / dt > 0.4

  const plunge = havePrev && wading && lastY > localY-.09 && lastY-p.y > .025 && lastY-p.y < 5
  if (plunge) {
    landingRipples(p.x,p.z,.28,1)
    wakeDistance = idleTime = 0
  } else if (wading && moving) {
    idleTime = 0
    wakeDistance += Math.min(planar,1.2)
    if (wakeDistance >= .95) {
      wakeDistance = 0
      ring(p.x,p.z,.22,1.1,.97,.5)
    }
  } else {
    wakeDistance = 0
    idleTime = wading ? idleTime + dt : 0
    if (idleTime >= 1.65) {
      ring(p.x,p.z,.32,.85,1.3,.3)
      idleTime = 0
    }
  }
  if (CONFIG.water.splashes && inZone) {
    if (plunge) {
      for (let i = 0; i < 8; i++) spawnSplash(p.x, p.z, localY, 2)
    }
    if (wading && moving) {
      spawnTimer += dt
      if (spawnTimer >= SPLASH_INTERVAL) {
        spawnTimer = 0
        const n = 2 + Math.floor(Math.random() * 2)
        for (let i = 0; i < n; i++) spawnSplash(p.x, p.z, localY)
      }
    } else spawnTimer = wading ? SPLASH_INTERVAL * 0.8 : 0
  }
  setSound(CONFIG.water.sound && wading && moving)

  wadeS = CONFIG.water.floorCollider && inZone && p.y <= localY + 0.1 ? wadeS + dt : 0

  lastX = p.x; lastY = p.y; lastZ = p.z
  havePrev = true
}

// ── Orb splash (Luke, Dec 17: "play the splash sound when the ball falls in the water and also add the splash particles") ──
const ORB_SPLASH_POOL = 3
const orbSplashSnd: Entity[] = []
let orbSplashIdx = 0
/** One local impact for a thrown or dropped orb, including retained cistern water. */
export function orbWaterSplash(x: number, z: number, impactSpeed: number): void {
  if (!built || !CONFIG.water.enabled) return
  const y = waterAt(x, z)
  const impact = Math.min(1,Math.abs(impactSpeed)/20)
  ring(x,z,.23,1.45+1.7*impact,1.2,.9)
  ring(x,z,.19,1.1+1.4*impact,1.05,.56,.14)
  if (CONFIG.water.splashes && pool.length > 0) {
    // power 0.6 (gentle drop) .. 1.4 (fast throw); the player plunge is 8 particles at power 2, wading 2-3 at power 1.
    const power = Math.min(1.4, Math.max(0.6, 0.5 + Math.abs(impactSpeed) * 0.06))
    const n = Math.round(3 + 2 * power) // 4 .. 6 particles
    for (let i = 0; i < n; i++) spawnSplash(x, z, y, power)
  }
  if (!CONFIG.water.sound) return
  if (orbSplashSnd.length === 0) {
    for (let i = 0; i < ORB_SPLASH_POOL; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: { x, y, z } })
      orbSplashSnd.push(e)
    }
  }
  const e = orbSplashSnd[orbSplashIdx++ % ORB_SPLASH_POOL]
  Transform.getMutable(e).position = { x, y, z }
  AudioSource.createOrReplace(e, { audioClipUrl: CONFIG.water.orbSplashSrc, playing: true, loop: false, volume: CONFIG.water.orbSplashVolume * (.65+.35*impact), global: false, currentTime: 0 })
}

let built = false
/** Client only (no ~system imports, so it can be a static import). */
export function setupWater(): void {
  if (built || !CONFIG.water.enabled) return
  built = true
  surfaceY = CONFIG.water.y
  baseY = surfaceY
  if (CONFIG.water.floorCollider) addSeaBed()
  if (CONFIG.water.pixelwarsSea) buildPixelwarsSea()
  else if (!CONFIG.water.waves) addFlatPlane()
  else if (isMobile()) addWaveMesh(liteSrc(), true)
  else watchMobile(addWaveMesh(fullSrc(), true))
  buildSeaLayers()
  initPool()
  // Preload the lily pad / wade ripple texture (water-ring.png) with the full ring pool.
  if (CONFIG.water.ripples) while (rings.length < RING_POOL) makeRing()
  if (CONFIG.water.ambience) {
    // Pixelwars startOceanAmbience: camera-parented, global, looping, volume 0.2.
    const amb = engine.addEntity()
    Transform.create(amb, { parent: engine.CameraEntity })
    AudioSource.create(amb, { audioClipUrl: AMBIENCE_SRC, playing: true, loop: true, volume: CONFIG.water.ambienceVolume, global: true })
  }
  soundEnt = engine.addEntity()
  Transform.create(soundEnt, { parent: engine.CameraEntity })
  AudioSource.create(soundEnt, { audioClipUrl: WADE_SOUND_SRC, playing: false, loop: true, volume: CONFIG.water.volume, global: true })
  drainSoundEnt = engine.addEntity()
  Transform.create(drainSoundEnt, { parent: engine.CameraEntity })
  AudioSource.create(drainSoundEnt, { audioClipUrl: DRAIN_SOUND_SRC, playing: false, loop: true, volume: DRAIN_SOUND_VOLUME, global: true })
  grindSoundEnt = engine.addEntity()
  Transform.create(grindSoundEnt, { parent: engine.CameraEntity })
  AudioSource.create(grindSoundEnt, { audioClipUrl: GRIND_SOUND_SRC, playing: false, loop: false, volume: GRIND_SOUND_VOLUME, global: true })
  engine.addSystem(effects, 6, 'water-fx')
  engine.addSystem(drainSystem, 4, 'water-drain')
  console.log('[Water] y=' + surfaceY + ' size=' + waterSize() + ' m shape=' + CONFIG.water.shape + ' waves=' + CONFIG.water.waves + ' floor=' + CONFIG.water.floorCollider)
}
