import { Court } from './expedition'
import { isAwaitingSpawnTeleport } from './state'
/**
 * keyOrb.ts — the key, first step (Luke, Dec 17): one blue glowing orb that spawns on a random tile above the water line.
 *
 * Placement follows the Pixelwars anvil approach (Pixelwars shared/anvilSim.ts pickSpots): build the list of valid tile centres,
 * shuffle it, take one. Valid here = a flat walkway tile (no ramps, no transition tiles) whose deck top is above the current
 * water level (src/level/waterLevel.ts), not inside / next to a pink zone, and not the Layer 1 spawn tile or its neighbours.
 * Unlike Pixelwars (server picks with Math.random and broadcasts), the shuffle is seeded from the level seed, so every player
 * sees the same spot. Rests on the deck (bottom flush: centre = deck top + radius) with a physics sphere collider. Pure pick (pickKeySpot) + scene drawing (placeKeyOrb / clearKeyOrb).
 *
 * Pickup (Luke, Dec 17, "like Link holding a bomb"): CONFIG.key.pickup. E / primary action on the orb within maxDistance:
 *   1. collider off, movement locked (same lock as roll.ts), movePlayerTo a spot standDist behind the orb, facing it;
 *   2. full-body key_pickup_emote.glb (crouch, two-hand grab, lift, overhead) while the orb follows PICKUP_PATH (the hands);
 *   3. at pickupS the orb is parented under an AvatarAttach AAPT_POSITION anchor -> static offset (holdY), Flagtag's carry
 *      pattern (flagSystem.ts), and key_hold_emote.glb loops with the upper-body mask (Flagtag avatarEmotes.ts), so the legs
 *      walk / run normally under the raised arms. Local player only, no sync. Emotes built by scripts/emotes/make_key_emotes.py.
 *
 * F key (Dec 17): F = InputAction.IA_SECONDARY picks the orb up when in range and drops it again while held (put-down clip =
 * pickup reversed, scripts/emotes/make_putdown_emote.py). No pointer / hover tooltip. The on-screen F prompt is
 * src/client/keyPrompt.tsx (Pixelwars hotbar chip style), shown through getKeyPrompt().
 *
 * Proximity pickup (Luke, Dec 17, "i dont like hold F to pick up ball"): walking within CONFIG.key.pickup.proximity.radius of a
 * resting orb starts the pickup automatically. F only drops. After a drop the orb stays disarmed until the player steps
 * rearmDistance away from it (no instant re-grab).
 */
import { engine, Entity, Transform, MeshRenderer, MeshCollider, ColliderLayer, Material, MaterialTransparencyMode, Billboard, BillboardMode, AudioSource,
  InputAction, InputModifier, AvatarAttach, AvatarAnchorPointType, AvatarMask, inputSystem, PointerEventType,
  raycastSystem, RaycastQueryType, GltfContainer, AvatarLocomotionSettings } from '@dcl/sdk/ecs'
import { stopEmote, triggerEmote, triggerSceneEmote } from '~system/RestrictedActions'
import { dashState, rollState } from '../client/abilityState'
import { offerInteract } from '../client/interact'
import { isOverviewActive } from '../client/overviewCamera'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { mazeState } from '../seedMaze/state'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { Placed, CELL, MAZE_ORIGIN, TILE_SCALE, STEP, MIN_Y, STACK_DROP, SCENE_SIZE } from './generator'
import { highDirAt, openingsAt, rotDir, S, OPP, Dir } from './tiles'
import { findLevelVoids, topDeckLevel, LevelVoid } from './levelVoids'
import { findVoids } from './voids'
import { isFeaturedPinkZone, featuredPinkZone, setLayer2Yellow, setLayer3Green } from './voidMarkers'
import { walkAdjacency } from './peak'
import { getBaseWaterLevel } from '../client/water'
import { swimState } from '../client/swim'
import { pickLayer1Spawn } from './spawn'
import { layerWaterLevel, drainStageWaters } from './waterLevel'
import { startFall, stepFall, FallState } from '../systems/gravity'
import { buildSolidMeshes, buildInfillMeshes, OrbInfillPieces, sphereContact, bowlContact, meshTopAt, meshFloorBelow, BowlShape, SolidMesh } from './orbSolids'
import { waterAt, getWaterLevel, setWaterDrained, setWaterDrainStage, getWaterDrainStage, orbWaterSplash } from '../client/water'
import { startDebugDrain, restoreFromDebugDrain } from '../client/water' // TEMP debug drain
import { TEMP_DEBUG_DRAIN_BUTTON, isDebugDrainActive } from '../shared/debugDrain' // TEMP debug drain

export type KeyCfg = typeof CONFIG.key

export interface KeySpot {
  tile: Placed
  /** Tile index in the level tile list. */
  index: number
  /** Orb centre (world m). */
  x: number; y: number; z: number
  /** Deck top surface of the tile (world m). */
  deck: number
  water: number
  candidates: number
}

const HALF = CELL / 2
const DECK_TOP = 0.25 * TILE_SCALE
/** The visible deck ('body') top relative to the collider / outline top (DECK_TOP).
 *  Was 0.192 native for the older tiles32_tall body (Luke, Dec 17: rest on the visible surface so it does not float). The
 *  tiles rendered now (tiles32_shortcol, masonry 'plain') and the bowl tiles (magenta / yellow / green / flat / white) have
 *  their body top at 0.25 native = the collider top, so 0.192 sank the orb ~0.116 m into the floor (Luke, Dec 22: "balls sit
 *  a little low"). Keep this equal to the rendered body top. */
const VISIBLE_TOP = 0.25 * TILE_SCALE
/** Radius of the visible orb including its black outline shell (outline width in metres), so the outline also rests on the
 *  surface instead of sinking into it. */
function orbOuterRadius(): number {
  const o = CONFIG.key.outline
  return CONFIG.key.diameter / 2 + (o.enabled ? o.width : 0)
}
const centreOf = (p: Placed) => ({
  x: (p.x + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
  z: (p.z + 0.5) * CELL + MAZE_ORIGIN + (p.lat ? HALF : 0),
})
const isFlat = (p: Placed) => !(p.type === 'ramp' && !p.kind) && !p.kind

/** Small seeded RNG (mulberry32), local so the generator's own RNG state is never touched. */
function rng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6D2B79F5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** All pink-zone footprints (every pink-zone level), as boxes. */
function pinkBoxes(tiles: Placed[], seed: number): Array<{ x: number; z: number; sx: number; sz: number }> {
  if (!CONFIG.voids.enabled) return []
  try {
    return CONFIG.voids.perLevel ? findLevelVoids(tiles, seed).picks.map(v => ({ x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z })) : []
  } catch { return [] }
}

// --- Pink-zone bowls (Luke, Dec 17: "the ball sink to the bottom of this tile") ---------------------------
// The pink-zone tile (assets/models/pinkzone/pinkzone-tile-*.glb) is a closed bowl: collider flat at 0.25 native from radius 6
// to the edge (11 native). The visible 'bowl' mesh sits ~0.05 native (0.10 m) BELOW the invisible tile_collider inside the
// hollow (visible -0.55 vs collider -0.50 at the centre), so the orb rests on the visible bowl surface (Luke, Dec 23:
// "it doesnt complely touch down"). Placed centred on the void, origin at the
// deck origin, scale TILE_SCALE * pinkTileScale (voidMarkers.ts). The drop ray accepts the bowl floor only over these tiles.
type PinkBowl = { x: number; z: number; top: number; orbId?: OrbId }
let pinkBowls: PinkBowl[] = []
/** The one magenta-bowl tile (the featured pink zone). Core loop: the orb resting in it drains the water. */
let magentaBowl: PinkBowl | null = null
/** The Layer 2 yellow bowl while Layer 2 is active (null = inactive: that pink zone is a flat tile). */
let blueBowl: PinkBowl | null = null
let yellowBowl: PinkBowl | null = null
/** The Layer 3 green bowl while Layer 3 is active (null = inactive: that pink zone is a flat tile). */
let greenBowl: PinkBowl | null = null
let extraBowls: PinkBowl[] = []

/** Visible bowl ('bowl' mesh) surface height relative to the tile top (native), by radius from the centre (native, 0..6 step
 *  0.5), ray-measured from pinkzone-tile-magenta/yellow/green/white.glb (all identical). The old values followed the invisible
 *  tile_collider ([-0.75, -0.74, -0.73, -0.7, -0.67, -0.621, -0.569, -0.5, -0.426, -0.334, -0.238, -0.12, 0.0]), which is
 *  ~0.05 native above the visible bowl floor, so the orb floated ~0.10 m over it. */
const BOWL_PROFILE = [-0.8, -0.7898, -0.7795, -0.7507, -0.7199, -0.6719, -0.6201, -0.5516, -0.4782, -0.3875, -0.2912, -0.1537, -0.0057]
const BOWL_HALF_NATIVE = 11
function pinkScale(): number { return TILE_SCALE * CONFIG.voids.pinkTileScale }

function loadPinkBowls(tiles: Placed[], seed: number): void {
  pinkBowls = []
  magentaBowl = null
  blueBowl = null
  yellowBowl = null
  greenBowl = null
  extraBowls = []
  const cfg = CONFIG.voids
  if (!cfg.enabled || !cfg.useTile) return
  try {
    const picks = cfg.perLevel ? findLevelVoids(tiles, seed).picks : findVoids(tiles, seed)
    // Only the pink zones that actually get the pink-zone tile are bowls; with CONFIG.pinkzone.onlyFirst the others are
    // filled flat (pinkzone-tile-flat.glb) and count as flat deck.
    pinkBowls = picks.filter(v => isFeaturedPinkZone(picks, v)).map(v => ({ x: v.center.x, z: v.center.z, top: v.walkTopY }))
    // With onlyFirst off every pink zone is a bowl; then the trigger is the highest one.
    const f = featuredPinkZone(picks)
    magentaBowl = f ? { x: f.center.x, z: f.center.z, top: f.walkTopY }
      : pinkBowls.length ? pinkBowls.reduce((a, b) => (b.top > a.top ? b : a), pinkBowls[0]) : null
  } catch (err) { console.log('[Key] pink zones unavailable:', err) }
}

/** The pink-zone tile under (x, z), or null. */
function pinkBowlAt(x: number, z: number): PinkBowl | null {
  const half = BOWL_HALF_NATIVE * pinkScale()
  if (blueBowl !== null && Math.abs(x - blueBowl.x) <= half && Math.abs(z - blueBowl.z) <= half) return blueBowl
  if (yellowBowl !== null && Math.abs(x - yellowBowl.x) <= half && Math.abs(z - yellowBowl.z) <= half) return yellowBowl
  if (greenBowl !== null && Math.abs(x - greenBowl.x) <= half && Math.abs(z - greenBowl.z) <= half) return greenBowl
  for (const b of extraBowls) if (Math.abs(x - b.x) <= half && Math.abs(z - b.z) <= half) return b
  for (const b of pinkBowls) if (Math.abs(x - b.x) <= half && Math.abs(z - b.z) <= half) {
    // The magenta tile is registered as a copy; return the canonical bowl so rolling orbs are recognised as seated.
    if (magentaBowl !== null && b.x === magentaBowl.x && b.z === magentaBowl.z && b.top === magentaBowl.top) return magentaBowl
    return b
  }
  return null
}

/** Collider-surface height of the pink-zone tile at (x, z). */
function bowlSurfaceY(b: PinkBowl, x: number, z: number): number {
  const sc = pinkScale()
  const r = Math.hypot(x - b.x, z - b.z) / sc
  if (r >= 6) return b.top
  const f = r / 0.5, i = Math.floor(f), u = f - i
  const rel = BOWL_PROFILE[i] + (BOWL_PROFILE[Math.min(i + 1, BOWL_PROFILE.length - 1)] - BOWL_PROFILE[i]) * u
  return b.top + rel * sc
}

/** Unit upward surface normal of a concave pink/yellow/green bowl at (x, z) via finite differences. */
function bowlNormal(b: PinkBowl, x: number, z: number): { nx: number; ny: number; nz: number } {
  const eps = 0.25
  const dydx = (bowlSurfaceY(b, x + eps, z) - bowlSurfaceY(b, x - eps, z)) / (2 * eps)
  const dydz = (bowlSurfaceY(b, x, z + eps) - bowlSurfaceY(b, x, z - eps)) / (2 * eps)
  const len = Math.hypot(-dydx, 1, -dydz) || 1
  return { nx: -dydx / len, ny: 1 / len, nz: -dydz / len }
}

export function pickKeySpot(tiles: Placed[], seed: number, cfg: KeyCfg = CONFIG.key, waterY = layerWaterLevel(tiles).y): KeySpot | null {
  const spawn = (() => { try { return pickLayer1Spawn(tiles, seed)?.tile } catch { return undefined } })()
  const sc = spawn ? centreOf(spawn) : null
  const pinks = pinkBoxes(tiles, seed)
  const ok = (p: Placed) => {
    if (!isFlat(p)) return false
    const deck = p.y + DECK_TOP
    if (deck <= waterY + Math.max(cfg.minAboveWater, ORB_WAVE_CREST)) return false
    const c = centreOf(p)
    // Pink zone: the tile centre within half the pink tile plus a tile's half-cell is "in or next to" it.
    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + HALF && Math.abs(c.z - b.z) < b.sz / 2 + HALF)) return false
    if (sc && Math.hypot(c.x - sc.x, c.z - sc.z) < cfg.spawnClear) return false
    return true
  }
  let cands = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p))
  // Fallback if the spawn clearance removed everything: drop it.
  if (!cands.length) cands = tiles.map((p, i) => ({ p, i })).filter(c => isFlat(c.p) && c.p.y + DECK_TOP > waterY + Math.max(cfg.minAboveWater, ORB_WAVE_CREST))
  if (!cands.length) return null
  const rand = rng((seed * 2654435761) ^ 0x4b455931)
  const k = Math.floor(rand() * cands.length)
  const { p, i } = cands[k]
  const c = centreOf(p), deck = p.y + DECK_TOP
  return { tile: p, index: i, x: c.x, y: deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover, z: c.z, deck, water: waterY, candidates: cands.length }
}

// --- Scene -----------------------------------------------------------
/** Per-orb state (Layer 1 magenta orb, Layer 2 yellow orb, Layer 3 green orb). The pickup / carry / drop code works on the current unit U:
 *  the orb being picked up, carried or dropped, otherwise the magenta orb. */
interface OrbUnit {
  id: OrbId
  orb: Entity | null
  outlineEnt: Entity | null
  beaconRoot: Entity | null
  beaconInner: Entity | null
  beaconOuter: Entity | null
  clock: number
  beaconShown: boolean
  beaconH: number
  spot: KeySpot | null
  homeSpot: KeySpot | null
  restPos: { x: number; y: number; z: number } | null
  lastValidSpot: KeySpot | null
  /** Last position where this orb was above a solid level tile / bowl above the water (respawn point after falling in water). */
  lastAbove: AboveTile | null
  /** The lastAbove recorded before lastAbove (used to step the respawn back from a ledge edge). */
  prevAbove: AboveTile | null
  /** Resting in its own bowl (beacon hidden). */
  seated: boolean
  color: () => number[]
  beaconColor: () => number[]
  /** Dropped and not yet re-armed for proximity pickup (player has not stepped rearmDistance away since the drop). */
  pickupDisarmed?: boolean
}
type OrbId = 'magenta' | 'blue' | 'yellow' | 'green' | 'cyan' | 'orange' | 'violet'
function makeUnit(id: OrbId): OrbUnit {
  const l2 = () => CONFIG.key.layer2
  const l3 = () => CONFIG.key.layer3
  return {
    id, orb: null, outlineEnt: null, beaconRoot: null, beaconInner: null, beaconOuter: null, clock: 0, beaconShown: false, beaconH: 1,
    spot: null, homeSpot: null, restPos: null, lastValidSpot: null, lastAbove: null, prevAbove: null, seated: false,
    color: id === 'green' ? () => l3().color : id === 'yellow' ? () => l2().color : id === 'blue' ? () => l2().color : () => CONFIG.key.color,
    beaconColor: id === 'green' ? () => l3().beaconColor : id === 'yellow' ? () => l2().beaconColor : id === 'blue' ? () => l2().beaconColor : () => CONFIG.key.beacon.color,
  }
}
const magentaU = makeUnit('magenta')
const blueU = makeUnit('blue')
const yellowU = makeUnit('yellow')
const greenU = makeUnit('green')
let extraUnits: OrbUnit[] = []
/** Every orb, Layer 1 first. */
const ALL_UNITS = () => (prototypeAlwaysActive ? [magentaU, blueU, yellowU, greenU, ...extraUnits].filter(u => u.orb !== null) : [magentaU, yellowU, greenU])
let U: OrbUnit = magentaU
let systemOn = false

const GRADIENT_TEX = 'assets/images/key-beacon-gradient.png'
const ALPHA_TEX = 'assets/images/key-beacon-alpha.png'

function beaconMat(inner: boolean, fade = 1, u: OrbUnit = U) {
  const b = CONFIG.key.beacon
  const c = u.beaconColor()
  const a = (inner ? b.innerAlpha : b.outerAlpha) * fade
  return {
    texture: Material.Texture.Common({ src: GRADIENT_TEX }),
    alphaTexture: Material.Texture.Common({ src: ALPHA_TEX }),
    albedoColor: Color4.create(c[0], c[1], c[2], a),
    emissiveColor: Color3.create(c[0], c[1], c[2]),
    emissiveIntensity: (inner ? b.innerEmissive : b.outerEmissive) * fade,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_AUTO, // as Flagtag's beacon (beaconSystem.ts): not forced alpha blend
    castShadows: false,
  }
}

/** Same as the Pixelwars star beacon (starOrb.ts makeBeacon): a Y-billboard plane, no collider. Parented to a root at the
 *  deck so the sizes are in metres (the orb entity is scaled by its diameter). */
function makeBeacon(inner: boolean, u: OrbUnit = U): Entity {
  const b = CONFIG.key.beacon
  const ent = engine.addEntity()
  Transform.create(ent, {
    parent: u.beaconRoot!,
    position: { x: 0, y: b.baseY + u.beaconH / 2, z: 0 },
    scale: { x: inner ? b.innerWidth : b.outerWidth, y: u.beaconH, z: 1 },
  })
  MeshRenderer.setPlane(ent)
  Billboard.create(ent, { billboardMode: BillboardMode.BM_Y })
  Material.setPbrMaterial(ent, beaconMat(inner, 0, u))
  return ent
}

function beaconFade(t: number): number {
  const d = CONFIG.key.beacon.fadeIn
  if (t >= d) return 1
  if (t <= 0 || d <= 0) return d <= 0 ? 1 : 0
  const u = 1 - t / d
  return 1 - u * u * u
}

/** Beacon pulse + fade-in (Pixelwars starOrb.ts), optional subtle orb spin. */
function keySystem(dt: number): void {
  const cfg = CONFIG.key
  updateWaterSplashHolds(dt) // respawn orbs whose water splash delay is over
  updateCarryJump() // before the early return, so the halved jumps are always restored
  const feet = Transform.getOrNull(engine.PlayerEntity)?.position.y
  if (feet !== undefined && dt > 0) {
    if (prevFeetY !== undefined) playerVyNow = (feet - prevFeetY) / dt
    prevFeetY = feet
  }
  updateCarryGlideLock()
  updateKeyCharge()
  // Idle: the current unit goes back to the magenta orb, so U is only the yellow / green orb while it is picked / carried / dropped / thrown.
  if (!picking && !held && !dropping && !throwing && U !== magentaU) U = magentaU
  updateBowlDrain()
  updateLayer2(dt)
  updateLayer3(dt)
  if (magentaU.orb === null || !cfg.enabled) return
  keyInput()
  if (picking) pickupStep(dt)
  if (dropping) dropStep(dt)
  if (throwing) throwStep(dt)
  // Track the last position above a solid level tile (respawn point if the orb ends up in the water).
  if ((held || picking) && U.orb !== null) {
    const pl = Transform.getOrNull(engine.PlayerEntity)
    if (pl) noteAboveTile(U, pl.position.x, pl.position.z, pl.position.y + 0.6)
  } else if (throwing && thrown !== null && !waterHolds.some(h => h.unit === U)) {
    if (thrown.mode === 'rolling') noteAboveTile(U, thrown.x, thrown.z, thrown.y + 0.3)
    else noteAboveTile(U, thrown.x, thrown.z, thrown.y + 1.0)
  }
  const busy = held || picking || dropping || throwing
  if (busy && U.beaconShown && U.beaconRoot !== null) {
    const pl = Transform.getOrNull(engine.PlayerEntity)
    if (pl) { const r = Transform.getMutable(U.beaconRoot).position; r.x = pl.position.x; r.z = pl.position.z }
  }
  for (const u of ALL_UNITS()) animateBeacon(u, dt, busy && u === U)
  if (prototypeAlwaysActive) updateSubmergedBeacons()
}

/** LAB-75 (Luke, Dec 18): in the prototype, an orb whose centre is below the live waterline has its beacon hidden; the beacon
 *  comes back once the orb (or the water) moves so the orb is above the surface again. Runs after the per-orb beacon updates,
 *  so it wins over showBeacon; when the orb is out of the water the beacon is only restored if it should be shown. */
const beaconSubmerged = new Map<OrbUnit, boolean>()
function updateSubmergedBeacons(): void {
  const w = getWaterLevel()
  const pk = CONFIG.key.pickup
  for (const u of ALL_UNITS()) {
    if (u.orb === null || u.beaconInner === null) continue
    const t = Transform.getOrNull(u.orb)
    const under = !!t && orbVisible(u) && t.position.y < w
    if (under) {
      for (const e of [u.beaconInner, u.beaconOuter]) if (e !== null) Transform.getMutable(e).scale = { x: 0, y: 0, z: 0 }
      beaconSubmerged.set(u, true)
    } else if (beaconSubmerged.get(u)) {
      beaconSubmerged.set(u, false)
      const busyHeld = u === U && (held || picking || dropping) && !pk.beaconWhileHeld
      if (u.beaconShown && !u.seated && !busyHeld && orbVisible(u)) showBeacon(u)
    } else if (!under && u.beaconShown && !u.seated && orbVisible(u)) {
      // LAB-84: a beacon that should be shown but was left at scale 0 (e.g. hidden while the orb was carried and the
      // orb later came to rest without a showBeacon) is restored once the orb is above the water.
      const busyHeld = u === U && (held || picking || dropping) && !pk.beaconWhileHeld
      const bi = u.beaconInner !== null ? Transform.getOrNull(u.beaconInner) : null
      if (!busyHeld && bi !== null && bi.scale.x === 0) showBeacon(u)
    }
  }
}

/** Beacon pulse + fade-in (Pixelwars starOrb.ts), optional subtle orb spin, for one orb. */
function animateBeacon(u: OrbUnit, dt: number, busy: boolean): void {
  const cfg = CONFIG.key
  if (u.orb === null || !orbVisible(u)) return
  u.clock += dt
  if (cfg.spinDegPerSec !== 0 && !busy) Transform.getMutable(u.orb).rotation = Quaternion.fromEulerDegrees(0, (u.clock * cfg.spinDegPerSec) % 360, 0)
  if (!u.beaconShown || u.beaconInner === null || u.beaconOuter === null) return
  const b = cfg.beacon
  const pulse = 1 + b.pulseRange * Math.sin(u.clock * b.pulseSpeed)
  Transform.getMutable(u.beaconInner).scale = { x: b.innerWidth * pulse, y: u.beaconH, z: 1 }
  Transform.getMutable(u.beaconOuter).scale = { x: b.outerWidth * (2 - pulse), y: u.beaconH, z: 1 }
  if (u.clock <= b.fadeIn + dt) {
    const fade = beaconFade(u.clock)
    Material.setPbrMaterial(u.beaconInner, beaconMat(true, fade, u))
    Material.setPbrMaterial(u.beaconOuter, beaconMat(false, fade, u))
  }
}

/** An orb entity exists and is not hidden (scale 0). */
function orbVisible(u: OrbUnit): boolean {
  if (u.orb === null) return false
  const t = Transform.getOrNull(u.orb)
  return !!t && t.scale.x !== 0
}

const b0Top = (cfg: KeyCfg) => cfg.beacon.topY

/** Show a resting orb's beacon again at its spot (after it leaves its bowl). */
function showBeacon(u: OrbUnit): void {
  const cfg = CONFIG.key
  if (!cfg.beacon.enabled || u.beaconRoot === null || u.spot === null || !orbVisible(u)) return
  const s = u.spot
  u.beaconH = Math.max(1, b0Top(cfg) - s.deck - cfg.beacon.baseY)
  Transform.getMutable(u.beaconRoot).position = { x: s.x, y: s.deck, z: s.z }
  for (const e of [u.beaconInner, u.beaconOuter]) if (e !== null) {
    const bt = Transform.getMutable(e)
    bt.position.y = cfg.beacon.baseY + u.beaconH / 2
    bt.scale = { x: e === u.beaconInner ? cfg.beacon.innerWidth : cfg.beacon.outerWidth, y: u.beaconH, z: 1 }
  }
  u.beaconShown = true
  u.clock = 0
}

function hideBeacon(u: OrbUnit = U): void {
  if (u.beaconInner !== null) Transform.getMutable(u.beaconInner).scale = { x: 0, y: 0, z: 0 }
  if (u.beaconOuter !== null) Transform.getMutable(u.beaconOuter).scale = { x: 0, y: 0, z: 0 }
  u.beaconShown = false
}

// --- Pickup ------------------------------------------------------------
/** Orb centre per frame of key_pickup_emote.glb (30 fps): [forward of the feet, up from the feet], metres. Sampled from the
 *  rig by scripts/emotes/sample_ball_path.py (midpoint of the hands after the grip at frame 15), so the orb rides the hands. */
const PICKUP_PATH: number[][] = [[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.3],[0.68,0.307],[0.68,0.313],[0.68,0.32],[0.678,0.347],[0.67,0.391],[0.638,0.467],[0.59,0.573],[0.536,0.69],[0.485,0.808],[0.434,0.939],[0.36,1.12],[0.292,1.356],[0.23,1.594],[0.157,1.818],[0.076,2.026],[0.019,2.194],[0,2.28],[0,2.277],[0,2.268],[0,2.254],[0,2.245],[0,2.245],[0,2.245],[0,2.245],[0,2.245]]
const PATH_FPS = 30
/** Pickup clip time when the hands reach the orb (grip at frame 15). */
const GRIP_S = 15 / 30
/** PICKUP_PATH was sampled for the 0.6 m ball (resting centre 0.3 above the deck). Shift it up by the radius change so the
 *  BOTTOM stays where it was: on the deck at rest and in the palms while carried. */
const PATH_RADIUS = 0.3
function radiusLift(): number { return CONFIG.key.diameter / 2 - PATH_RADIUS }

let spot: KeySpot | null = null
let picking = false
let held = false
let pickT = 0
let emoteSent = false
let standX = 0, standZ = 0, fwdX = 0, fwdZ = 1
/** Jump-to-hands pickup: world position the orb starts the jump from. */
let jumpFrom = { x: 0, y: 0, z: 0 }
let anchor: Entity | null = null
let offset: Entity | null = null
let lockOwned = false
let dropping = false
let dropT = 0
let dropFrom = { x: 0, y: 0, z: 0 }
let dropTo = { x: 0, y: 0, z: 0 }
let dropDeck = 0
let levelTiles: Placed[] = []
/** City-infill pieces (blank caps, sunken courts, pavilion caps, city tiles) the orb collides with, like the maze tiles. */
let infillPieces: OrbInfillPieces = { roofs: [], tiles: [] }
let infillMeshes: SolidMesh[] = []
/**
 * Registers the city-infill pieces for orb collision. The orb's tile meshes only ever held the maze tiles (plan.tiles),
 * so thrown / dropped orbs fell through the blank infill caps and the city tiles, which the synchronous mesh lookup
 * never saw. Call before placePrototypeKeyOrbs (both the prebuilt and the live path do). Built once per level.
 */
export function setOrbInfillPieces(pieces: OrbInfillPieces | null): void {
  infillPieces = pieces ?? { roofs: [], tiles: [] }
  infillMeshes = pieces ? buildInfillMeshes(infillPieces, TILE_SCALE * CONFIG.voids.pinkTileScale, CONFIG.voids.pinkTileRotation) : []
}
function withInfillMeshes(tiles: Placed[]): SolidMesh[] {
  const base = buildSolidMeshes(tiles)
  return infillMeshes.length ? base.concat(infillMeshes) : base
}
/** LAB-84: tiles whose real collider meshes stop thrown / dropped orbs (set for every level, prototype included). */
let solidMeshes: SolidMesh[] = []
let nearOrb = false

function setLock(on: boolean): void {
  try {
    if (on) {
      // Same lock as roll.ts (not disableAll, which could also block the emote).
      InputModifier.createOrReplace(engine.PlayerEntity, {
        mode: InputModifier.Mode.Standard({ disableWalk: true, disableJog: true, disableRun: true, disableJump: true, disableDoubleJump: true, disableGliding: true })
      })
      lockOwned = true
    } else if (lockOwned) {
      lockOwned = false
      if (!dashState.recovering && InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
    }
  } catch (err) { console.log('[Key] input modifier failed:', err) }
}

const stamp = () => (Date.now() / 1000 % 1000).toFixed(3)

function playEmote(src: string, loop: boolean, upper: boolean): void {
  console.log('[Key] t=' + stamp() + ' trigger emote ' + src + (loop ? ' (loop' : ' (once') + (upper ? ', upper body)' : ', full body)'))
  try {
    triggerSceneEmote(upper ? { src, loop, mask: AvatarMask.AM_UPPER_BODY } : { src, loop })
      .then(res => console.log('[Key] t=' + stamp() + ' emote ' + src + ' -> ' + JSON.stringify(res)))
      .catch(err => console.log('[Key] emote failed ' + src, err))
  } catch (err) { console.log('[Key] emote threw ' + src, err) }
}

function pathAt(t: number): number[] {
  const f = Math.max(0, t) * PATH_FPS
  const i = Math.min(PICKUP_PATH.length - 1, Math.floor(f))
  const j = Math.min(PICKUP_PATH.length - 1, i + 1)
  const u = Math.min(1, f - i), a = PICKUP_PATH[i], b = PICKUP_PATH[j]
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + radiusLift()]
}

/** LAB-84: the orb never gets a physics collider. A resting / dropped orb with a CL_PHYSICS sphere spawned inside the
 *  player's capsule (tap-drop at the feet, especially down in a bowl) and the physics engine pushed the avatar up.
 *  Pickup is by proximity, so no collider is needed. Kept as a function so every call site also clears old colliders. */
function setSolid(_on: boolean): void {
  if (U.orb === null) return
  if (MeshCollider.getOrNull(U.orb)) MeshCollider.deleteFrom(U.orb)
}

function startPickup(): void {
  const pk = CONFIG.key.pickup
  if (U.orb === null || U.spot === null || held || picking || dropping) return
  const pl = Transform.getOrNull(engine.PlayerEntity)
  if (!pl) return
  // Picking up a rolling orb cleanly stops its roll simulation.
  if (throwing) {
    throwing = false
    thrown = null
    throwFloor = null
    throwId++
  }
  // Fast jump-to-hands pickup (Luke, Dec 17, "what if it jumps to your hands up?"): no step to the orb (movePlayerTo), no
  // movement lock, no bend-down clip. The player keeps walking / running; the hold loop (hands overhead) starts at once and
  // the orb arcs up from where it rests into the raised hands over jumpS, following the moving player.
  setSolid(false) // collider off: the player walks through where the sphere was
  if (!pk.beaconWhileHeld) hideBeacon()
  const t = Transform.getMutable(U.orb)
  t.parent = engine.RootEntity
  jumpFrom = { x: t.position.x, y: t.position.y, z: t.position.z }
  picking = true; emoteSent = false; pickupSndPlayed = false
  pickT = 0
  console.log('[Key] pickup (jump to hands): ' + U.id + ' orb from (' + jumpFrom.x.toFixed(2) + ', ' + jumpFrom.y.toFixed(2) + ', ' + jumpFrom.z.toFixed(2) + ')')
}

/**
 * World position of the held orb centre above the feet: feet + heldCenterY, plus the anchor's horizontal offset turned by
 * the avatar facing. The head / hand bone world transform is not readable, so this is the carry offset estimate (the same
 * one the drop uses for its release point); attachHeld() then snaps the orb onto the real anchor.
 */
function carryTarget(pl: { position: { x: number; y: number; z: number }; rotation: Quaternion }): { x: number; y: number; z: number } {
  const pk = CONFIG.key.pickup
  let lx = 0, lz = 0
  if (pk.holdAnchor === 'hand') { lx = pk.holdOffset[0]; lz = pk.holdOffset[2] }
  else if (pk.holdAnchor === 'position') { lz = pk.holdFwd }
  const fw = Vector3.rotate(Vector3.Forward(), pl.rotation)
  const fl = Math.hypot(fw.x, fw.z) || 1
  const fx = fw.x / fl, fz = fw.z / fl
  const rx = fz, rz = -fx // avatar right = forward rotated -90 deg about Y
  return { x: pl.position.x + rx * lx + fx * lz, y: pl.position.y + heldHeight(), z: pl.position.z + rz * lx + fz * lz }
}

function pickupStep(dt: number): void {
  const pk = CONFIG.key.pickup
  if (U.orb === null || U.spot === null) return
  const pl = Transform.getOrNull(engine.PlayerEntity)
  if (!pl) return
  pickT += dt
  if (!emoteSent) { emoteSent = true; playEmote(pk.holdSrc, true, true) } // hands straight up, legs free
  if (!pickupSndPlayed) { pickupSndPlayed = true; playKeySound('pickup') } // achievement chime as the orb jumps
  const dur = Math.max(0.05, pk.jumpS)
  const u = Math.min(1, pickT / dur)
  const tgt = carryTarget(pl)
  // Horizontal: ease-out towards the moving target, so the orb catches up with a running player and lands in the hands.
  const eh = 1 - Math.pow(1 - u, 3)
  const x = jumpFrom.x + (tgt.x - jumpFrom.x) * eh
  const z = jumpFrom.z + (tgt.z - jumpFrom.z) * eh
  // Vertical: ease-out rise to the hands plus a parabolic arc (0 at both ends), peaking a little above the hands ("pop").
  const ev = 1 - Math.pow(1 - u, 2)
  const y = jumpFrom.y + (tgt.y - jumpFrom.y) * ev + 4 * pk.jumpArc * u * (1 - u)
  Transform.getMutable(U.orb).position = { x, y, z }
  if (u >= 1) attachHeld()
}

function attachHeld(): void {
  const pk = CONFIG.key.pickup
  if (U.orb === null) return
  if (anchor === null) {
    anchor = engine.addEntity()
    offset = engine.addEntity()
  }
  // Flagtag carry pattern: Anchor (AvatarAttach) -> static Offset (set once, never written again) -> visual (the orb).
  Transform.createOrReplace(anchor, {})
  if (AvatarAttach.has(anchor)) AvatarAttach.deleteFrom(anchor)
  applyHold(true)
  picking = false; held = true
  if (!emoteSent) playEmote(pk.holdSrc, true, true) // already looping since the jump started
  emoteSent = false
  setLock(false)
  console.log('[Key] holding the key overhead (anchor ' + pk.holdAnchor + ', held centre ' + heldHeight().toFixed(2) + ' above feet)')
}

/**
 * While carrying, glide is disabled and jump and double jump
 * are half height. AvatarLocomotionSettings on the player (SDK 7.35.3: jumpHeight, runJumpHeight, doubleJumpHeight; defaults
 * 1 / 1.5 / 2 m). swim.ts owns the same component while swimming (it sets its own jump and deletes the component on leaving
 * the water), so in water nothing is changed here, and the halved values are re-applied whenever the component is missing
 * or was replaced. On release only the jump fields are restored / removed.
 */
const JUMP_DEFAULTS = { jumpHeight: 1, runJumpHeight: 1.5, doubleJumpHeight: 2 }
const CARRY_JUMP_FACTOR = 0.5
let carryJumpOn = false
function updateCarryJump(): void {
  const want = (picking || held) && !swimState.swimming
  const pe = engine.PlayerEntity
  try {
    const cur = AvatarLocomotionSettings.getOrNull(pe)
    if (want) {
      const half = {
        jumpHeight: JUMP_DEFAULTS.jumpHeight * CARRY_JUMP_FACTOR,
        runJumpHeight: JUMP_DEFAULTS.runJumpHeight * CARRY_JUMP_FACTOR,
        doubleJumpHeight: JUMP_DEFAULTS.doubleJumpHeight * CARRY_JUMP_FACTOR,
      }
      if (cur && cur.jumpHeight === half.jumpHeight && cur.doubleJumpHeight === half.doubleJumpHeight) { carryJumpOn = true; return }
      AvatarLocomotionSettings.createOrReplace(pe, { ...(cur ?? {}), ...half })
      if (!carryJumpOn) console.log('[Key] carrying: jump / double jump halved')
      carryJumpOn = true
    } else if (carryJumpOn) {
      carryJumpOn = false
      if (!cur || swimState.swimming) return // swim.ts manages it in water
      const rest = { ...cur, ...JUMP_DEFAULTS }
      const others = Object.entries(rest).some(([k, v]) => v !== undefined && !(k in JUMP_DEFAULTS))
      if (others) AvatarLocomotionSettings.createOrReplace(pe, rest)
      else AvatarLocomotionSettings.deleteFrom(pe)
      console.log('[Key] carry ended: jump heights back to default')
    }
  } catch (err) { console.log('[Key] carry jump settings failed:', err) }
}

// Stronger movement locks already disable glide. Only remove our own modifier.
let carryGlideLock: ReturnType<typeof InputModifier.createOrReplace> | undefined
function updateCarryGlideLock(): void {
  const player = engine.PlayerEntity
  if (held || picking) {
    if (!InputModifier.has(player)) {
      carryGlideLock = InputModifier.createOrReplace(player, {
        mode: InputModifier.Mode.Standard({ disableGliding: true })
      })
    }
  } else if (carryGlideLock) {
    // getOrNull returns a read-only wrapper. Compare the underlying component.
    if (InputModifier.getMutableOrNull(player) === carryGlideLock) InputModifier.deleteFrom(player)
    carryGlideLock = undefined
  }
}

/** Forget every per-level memory of the reusable orbs. releaseKey() only clears an orb that is busy right now, so a
 *  reset while an orb was resting kept the previous level's respawn positions and disabled pickups. */
function clearOrbLevelMemory(): void {
  cancelWaterSplashHolds()
  fall = null; thrown = null; throwFloor = null; throwFwdWall = null
  throwId++
  probeId++
  lastValidSpot = null
  nearOrb = false
  beaconSubmerged.clear()
  if (anchor !== null && AvatarAttach.has(anchor)) AvatarAttach.deleteFrom(anchor)
  for (const u of [magentaU, blueU, yellowU, greenU, ...extraUnits]) {
    u.lastValidSpot = null
    u.lastAbove = null
    u.prevAbove = null
    u.pickupDisarmed = false
    u.restPos = null
    u.seated = false
    if (u.orb !== null) {
      const t = Transform.getMutableOrNull(u.orb)
      if (t && t.parent !== engine.RootEntity) t.parent = engine.RootEntity
    }
  }
}

/** Drop any pickup / hold state (new level, orb cleared). */
function releaseKey(): void {
  cancelKeyCharge()
  clearBurnoutStagger()
  if (!picking && !held && !dropping && !throwing) return
  const wasBusy = held || dropping || throwing
  picking = false; held = false; dropping = false; throwing = false
  cancelWaterSplashHolds()
  fall = null; thrown = null; throwFloor = null; throwId++
  for (const u of ALL_UNITS()) u.pickupDisarmed = false // new level / cleared orb: nothing dropped to step away from
  if (anchor !== null && AvatarAttach.has(anchor)) AvatarAttach.deleteFrom(anchor)
  // Never leave the orb where it was carried / mid-fall: put it back on its spot in world space.
  if (U.orb !== null && wasBusy && U.spot !== null) placeAtSpot(U.spot)
  else if (U.orb !== null) Transform.getMutable(U.orb).parent = engine.RootEntity
  stopKeyEmote('release')
  setLock(false)
}


function stopKeyEmote(why: string): void {
  console.log('[Key] t=' + stamp() + ' stopEmote (' + why + ')')
  try { stopEmote({}).then(res => console.log('[Key] t=' + stamp() + ' stopEmote done -> ' + JSON.stringify(res))).catch(err => console.log('[Key] stopEmote failed', err)) } catch (err) { console.log('[Key] stopEmote threw', err) }
}

// --- Sounds (Flagtag flag pickup2.wav / drop.mp3, same AudioSource restart pattern) ---
let pickupSnd: Entity | null = null
let dropSnd: Entity | null = null
let pickupSndPlayed = false
function playKeySound(which: 'pickup' | 'drop'): void {
  const snd = CONFIG.key.pickup.sounds
  if (!snd.enabled) return
  const src = which === 'pickup' ? snd.pickupSrc : snd.dropSrc
  const vol = which === 'pickup' ? snd.pickupVolume : snd.dropVolume
  let e = which === 'pickup' ? pickupSnd : dropSnd
  if (e === null) {
    e = engine.addEntity()
    Transform.create(e, { parent: engine.CameraEntity })
    if (which === 'pickup') pickupSnd = e; else dropSnd = e
  }
  AudioSource.createOrReplace(e, { audioClipUrl: src, playing: true, loop: false, volume: vol, global: true, currentTime: 0 })
}

// --- Flagtag charge / release sounds for the hold-F throw (Luke, Dec 17) ---
let chargeSnd: Entity | null = null
let releaseSnd: Entity | null = null
/** Flagtag playChargeSound(): charge.mp3 once from the start of the charge (no loop, volume 0.25, pitch 0.6). */
function playChargeSound(): void {
  const snd = CONFIG.key.throw.sounds
  if (!snd.enabled) return
  if (chargeSnd === null) { chargeSnd = engine.addEntity(); Transform.create(chargeSnd, { parent: engine.CameraEntity }) }
  AudioSource.createOrReplace(chargeSnd, { audioClipUrl: snd.chargeSrc, playing: true, loop: false, volume: snd.chargeVolume, global: true, pitch: snd.chargePitch, currentTime: 0 })
}
/** Flagtag stopChargeSound(): on release, tap, cancel (glide / drown / overview / reset) or burnout. */
function stopChargeSound(): void {
  const snd = CONFIG.key.throw.sounds
  if (chargeSnd === null || !AudioSource.has(chargeSnd)) return
  AudioSource.createOrReplace(chargeSnd, { audioClipUrl: snd.chargeSrc, playing: false, loop: false, volume: 0, global: true, pitch: snd.chargePitch })
}
/** Throw "clogck" (Luke, Dec 17, replaces Flagtag release.mp3): orb-throw-clogck.wav on every charged throw release,
 *  volume 0.5, pitch releasePitchMin (light) -> releasePitchMax (full charge). */
function playReleaseSound(chargeFrac: number): void {
  const snd = CONFIG.key.throw.sounds
  if (!snd.enabled) return
  const f = Math.max(0, Math.min(1, chargeFrac))
  const pitch = snd.releasePitchMin + f * (snd.releasePitchMax - snd.releasePitchMin)
  if (releaseSnd === null) { releaseSnd = engine.addEntity(); Transform.create(releaseSnd, { parent: engine.CameraEntity }) }
  AudioSource.createOrReplace(releaseSnd, { audioClipUrl: snd.releaseSrc, playing: true, loop: false, volume: snd.releaseVolume, global: true, pitch, currentTime: 0 })
}

// --- F key: pick up / drop -------------------------------------------------
/** Tile under (x, z) whose surface is nearest to refY, or null if there is no tile there. */
function tileUnder(x: number, z: number, refY: number): Placed | null {
  let best: Placed | null = null
  let bestD: number | null = null
  for (const p of levelTiles) {
    const c = centreOf(p)
    if (Math.abs(x - c.x) > HALF || Math.abs(z - c.z) > HALF) continue
    const d = surfaceTop(p, x, z)
    if (bestD === null || Math.abs(d - refY) < Math.abs(bestD - refY)) { bestD = d; best = p }
  }
  return best
}

/**
 * Collider-surface height of tile p at (x, z). Flat: deck top. Ramp: like the Pixelwars anvil (anvilSim.ts tileSurfaceY ->
 * mazeGraph rampSurfaceY), the continuous slope: tiles32_tall ramp collider is flat for the first 2/32 of the tile, rises
 * linearly over the next 28/32 by STEP, flat again at the top (measured from the GLB). Transition tiles: deck top.
 */
function surfaceTop(p: Placed, x: number, z: number): number {
  const base = p.y + DECK_TOP
  if (p.type !== 'ramp' || p.kind) return base
  const hi = highDirAt(p.type, p.r)
  if (hi === null) return base
  const c = centreOf(p)
  // distance from the LOW edge along the slope, 0..CELL
  const d = hi === 0 ? z - (c.z - HALF) : hi === 2 ? (c.z + HALF) - z : hi === 1 ? x - (c.x - HALF) : (c.x + HALF) - x
  const t = Math.max(0, Math.min(1, (d - CELL * 2 / 32) / (CELL * 28 / 32)))
  return base + t * STEP
}

function keyInput(): void {
  const pk = CONFIG.key.pickup
  const cfg = CONFIG.key
  nearOrb = false
  if (!pk.enabled || !cfg.enabled || magentaU.orb === null) return
  const pl = Transform.getOrNull(engine.PlayerEntity)
  if (!pl) return
  // Proximity pickup (Luke, Dec 17): no F / prompt to pick up any more; walking over a resting orb starts the pickup.
  updateDropRearm(pl)
  // Until the spawn teleport completes, the avatar is still where it was in the previous level.
  if (isAwaitingSpawnTeleport() && !held && !picking) return
  if (!held && !picking && !dropping && (!throwing || thrown?.mode === 'rolling')) updateProximityPickup(pl)
  // F is handled by the general interaction button (src/client/interact.ts). Tap F = drop, hold F = charge & throw.
  if (held) offerInteract(CONFIG.key.pickup.prompt.dropText, beginKeyCharge, 0, releaseKeyCharge)
  debugCycleInput()
}

/** Player vertical speed from the last frame, m/s. Used to skip proximity pickup in the air. */
let prevFeetY: number | undefined
let playerVyNow = 0
/** Airborne heuristic: feet moving vertically faster than this (walking / running up the steepest ramp is ~3 m/s). */
const PROX_AIRBORNE_VY = 3.5

/**
 * Proximity pickup for all three orbs. Re-arms a dropped orb once the player is rearmDistance away (checked every frame,
 * even while carrying / busy). Starts startPickup(nearest) when the player is within radius + vertical tolerance of a
 * visible, armed resting orb, on foot: not swimming, not dashing, not rolling, not airborne. Allowed in the overview camera (it used to be blocked there).
 */
/** Re-arm a dropped orb once the player is rearmDistance away from it (every frame, also while carrying / busy). */
/** Owner colour of a key bowl: the orb that drains the water when it rests there. */
function bowlOwnerId(b: PinkBowl): OrbId | undefined {
  if (b === magentaBowl) return 'magenta'
  if (b === blueBowl) return 'blue' // The current Layer 2 yellow pair retains the internal id 'blue'.
  if (b === yellowBowl) return 'yellow'
  if (b === greenBowl) return 'green'
  return b.orbId
}
/** u rests (or is trapped rolling) inside a key bowl that belongs to a different orb. Such an orb never drains the
 *  water, and it must stay pick-up-able right away: the player who just dropped it there is usually still standing
 *  next to it, so the post-drop disarm (re-arm only after stepping rearmDistance away) made it look stuck. */
function restingInWrongBowl(u: OrbUnit): boolean {
  const b = bowlHolding(u)
  if (b === null) return false
  const owner = bowlOwnerId(b)
  return owner !== undefined && owner !== u.id
}

function updateDropRearm(pl: { position: { x: number; y: number; z: number } }): void {
  if (dropping) return // wait until a non-roll drop has landed
  const px = CONFIG.key.pickup.proximity
  for (const u of ALL_UNITS()) {
    if (!u.pickupDisarmed || u.spot === null) continue
    if (restingInWrongBowl(u)) {
      u.pickupDisarmed = false
      console.log('[Key] ' + u.id + ' orb: in another orb\'s bowl, proximity pickup re-armed')
      continue
    }
    const isMovingU = u === U && throwing && thrown !== null
    const ux = isMovingU ? thrown!.x : u.spot.x
    const uz = isMovingU ? thrown!.z : u.spot.z
    if (Math.hypot(pl.position.x - ux, pl.position.z - uz) >= px.rearmDistance) {
      u.pickupDisarmed = false
      console.log('[Key] ' + u.id + ' orb: proximity pickup re-armed (player stepped away)')
    }
  }
}

function updateProximityPickup(pl: { position: { x: number; y: number; z: number } }): void {
  const px = CONFIG.key.pickup.proximity
  if (swimState.swimming || dashState.recovering || rollState.active) return // overview allowed: proximity uses the avatar position (Luke, Dec 17)
  if (Math.abs(playerVyNow) > PROX_AIRBORNE_VY) return
  let best: OrbUnit | null = null, bestD = Infinity
  for (const u of ALL_UNITS()) {
    if (u.spot === null || !orbVisible(u) || u.pickupDisarmed) continue
    const isMovingU = u === U && throwing && thrown !== null
    if (isMovingU && thrown!.mode !== 'rolling') continue // never snatch a fast airborne throw out of the air
    const ux = isMovingU ? thrown!.x : u.spot.x
    const uz = isMovingU ? thrown!.z : u.spot.z
    const uDeck = isMovingU ? thrown!.deckY : u.spot.deck
    const dh = Math.hypot(pl.position.x - ux, pl.position.z - uz)
    const dv = Math.abs(pl.position.y - uDeck)
    if (dh <= px.radius && dv <= px.verticalTolerance && dh < bestD) { best = u; bestD = dh }
  }
  if (best === null) return
  U = best
  nearOrb = true
  console.log('[Key] proximity pickup: ' + best.id + ' orb at ' + bestD.toFixed(2) + ' m')
  startPickup()
}

/** Prompt for the UI: 'drop' while holding, null otherwise (pickup is automatic by proximity, so never 'pickup'). */
export function getKeyPrompt(): 'pickup' | 'drop' | null {
  if (held) return 'drop'
  return null
}

/** Click on the F button: same as pressing F (drop only). */
export function pressKeyAction(): void {
  if (held) startDrop(false, false, true) // tap drop: at the feet (Luke, Dec 17)
}

/** Detach from the avatar and put the orb in world space (parent = scene root, so its Transform is world coordinates). */
function detachToWorld(pos: { x: number; y: number; z: number }): void {
  if (U.orb === null) return
  if (anchor !== null && AvatarAttach.has(anchor)) AvatarAttach.deleteFrom(anchor)
  const t = Transform.getMutable(U.orb)
  t.parent = engine.RootEntity
  t.position = { x: pos.x, y: pos.y, z: pos.z }
}

// --- Splash when an orb enters the water (Luke, Dec 17) ---------------------------------------------------------
/** Seconds the water respawn waits after the splash so the splash reads before the orb pops back to its last spot. */
const WATER_SPLASH_DELAY_S = 0.4
type WaterHold = { unit: OrbUnit; kind: 'throw' | 'drop'; left: number }
let waterHolds: WaterHold[] = []

function orbDiameterScale(): { x: number; y: number; z: number } {
  const d = CONFIG.key.diameter
  return { x: d, y: d, z: d }
}

/** Orb reached the water: splash (sound + particles) once, hide the orb, and respawn it WATER_SPLASH_DELAY_S later. */
function beginWaterSplash(kind: 'throw' | 'drop', x: number, z: number, speed: number): void {
  if (waterHolds.some(h => h.unit === U)) return
  const water = waterAt(x, z)
  orbWaterSplash(x, z, speed)
  if (U.orb !== null) {
    // Sink it out of sight under the surface while the splash plays (scale 0 = hidden, see orbVisible).
    const t = Transform.getMutable(U.orb)
    t.position = { x, y: water - 2, z }
    t.scale = { x: 0, y: 0, z: 0 }
  }
  setSolid(false)
  // throwing / dropping stays true, so this orb cannot be picked up, carried or dropped again meanwhile.
  waterHolds.push({ unit: U, kind, left: WATER_SPLASH_DELAY_S })
  console.log('[Key] ' + U.id + ' orb splashed into water at (' + x.toFixed(2) + ', ' + z.toFixed(2) + ') speed ' + speed.toFixed(1) + ' m/s')
}

/** Count down pending splash respawns (runs every frame from keySystem, whichever orb is current). */
function updateWaterSplashHolds(dt: number): void {
  if (waterHolds.length === 0) return
  const due: WaterHold[] = []
  for (const h of waterHolds) {
    h.left -= dt
    if (h.left <= 0) due.push(h)
  }
  if (due.length === 0) return
  waterHolds = waterHolds.filter(h => h.left > 0)
  for (const h of due) {
    const prev = U
    U = h.unit
    if (U.orb !== null) Transform.getMutable(U.orb).scale = orbDiameterScale()
    if (h.kind === 'throw') {
      if (throwing) finishThrowWater()
    } else if (dropping) {
      finishDrop()
    }
    U = prev
  }
}

/** Level reset / clear during the splash delay: forget the pending respawn and show the orb again. */
function cancelWaterSplashHolds(): void {
  for (const h of waterHolds) if (h.unit.orb !== null) Transform.getMutable(h.unit.orb).scale = orbDiameterScale()
  waterHolds = []
}

type AboveTile = { x: number; z: number; deck: number }
/** Inset from the last above-tile position back along the path, metres, so a respawned orb does not sit on the ledge edge. */
const RESPAWN_INSET_M = 0.6

/** Solid level surface (tile collider mesh, bowl or court floor) under (x, z) at or below maxY and above the water, or null. */
function levelDeckBelow(x: number, z: number, maxY: number): number | null {
  let best: number | null = null
  for (const m of solidMeshes) {
    const h = meshFloorBelow(m, x, z, maxY)
    if (h !== null && (best === null || h.y > best)) best = h.y
  }
  for (const b of orbBowlShapes()) {
    if (Math.abs(x - b.x) > b.half || Math.abs(z - b.z) > b.half) continue
    const s = bowlSurfaceY(b, x, z)
    if (s <= maxY && (best === null || s > best)) best = s
  }
  if (best === null || best <= waterAt(x, z) + 0.05) return null
  return best
}

/** Remember (x, z) for unit u if there is a solid level surface above the water under it. */
function noteAboveTile(u: OrbUnit, x: number, z: number, maxY: number): void {
  const deck = levelDeckBelow(x, z, maxY)
  if (deck === null) return
  const last = u.lastAbove
  if (last !== null && Math.hypot(last.x - x, last.z - z) < 0.05 && Math.abs(last.deck - deck) < 0.05) return
  if (last !== null && Math.hypot(last.x - x, last.z - z) >= 0.3) u.prevAbove = last
  u.lastAbove = { x, z, deck }
}

/** Respawn spot after falling in water: the last position above a level tile, stepped back from the edge; null if none. */
function waterRespawnSpot(u: OrbUnit): KeySpot | null {
  const last = u.lastAbove
  if (last === null || u.spot === null) return null
  let x = last.x, z = last.z
  const prev = u.prevAbove
  if (prev !== null) {
    const d = Math.hypot(prev.x - x, prev.z - z)
    if (d > 1e-3) {
      const k = Math.min(RESPAWN_INSET_M, d) / d
      const bx = x + (prev.x - x) * k, bz = z + (prev.z - z) * k
      if (levelDeckBelow(bx, bz, Math.max(last.deck, prev.deck) + 0.5) !== null) { x = bx; z = bz }
    }
  }
  const deck = levelDeckBelow(x, z, last.deck + 0.5) ?? last.deck
  if (deck <= getWaterLevel() + 0.05) return null
  const y = deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + CONFIG.key.hover
  return { ...u.spot, x, y, z, deck, restY: y } as KeySpot
}

let fall: FallState | null = null
/** Where the orb goes if the drop lands in water / off the walkways: its last valid resting spot. */
let lastValidSpot: KeySpot | null = null
let fallToWater = false
let dropRestY = 0
let groundProbe: Entity | null = null
let probeId = 0
/** Drop from well above the floor (glide auto-drop): land on the floor under the orb, however far below. */
let highDrop = false
/** Floor expected from tile / bowl data (collider height), or null if none. */
let expectedFloorY: number | null = null
/** High drop: the ground probe of this drop has answered (floor found or not). */
let probeAnswered = false
/** High drop waiting at the water surface for a late probe answer (s). */
let probeWait = 0
const PROBE_WAIT_MAX_S = 0.5

/**
 * Downward physics ray from the release point (same call as roll.ts ground probe). Corrects the landing height to the real
 * surface (ramps, transitions) and gives the slope normal so the sphere rests on it. Tile data stays as the fallback.
 */
function probeGround(x: number, y: number, z: number, feet: number): void {
  const id = ++probeId
  if (groundProbe === null) {
    groundProbe = engine.addEntity()
    Transform.create(groundProbe, {})
  }
  Transform.getMutable(groundProbe).position = { x, y: y + 0.5, z }
  try {
    raycastSystem.registerGlobalDirectionRaycast(
      { entity: groundProbe, opts: { direction: Vector3.Down(), maxDistance: 330, queryType: RaycastQueryType.RQT_QUERY_ALL, collisionMask: ColliderLayer.CL_PHYSICS } },
      (res) => {
        if (id !== probeId || !dropping || fall === null) return
        probeAnswered = true
        // Floor hits (normal pointing up) below the orb. The highest one is the real floor under the orb, from any height.
        // A hit on the player's own body (feet - 0.3 .. feet + 2.0) is ignored when the player is in the air, i.e. more than
        // 0.6 m above the expected floor (or above the water if there is no floor). From a glide, landing on the player's
        // feet left the orb hanging in the air. Standing on the floor, the feet are on it, so nothing changes.
        const exp = expectedFloorY ?? (U.spot !== null ? waterAt(x, z) : -1e9)
        const playerInAir = feet - exp > 0.6
        let bestY: number | null = null
        let ny = 1
        for (const h of res.hits) {
          if (!h.position) continue
          const n = h.normalHit ? h.normalHit.y : 1
          if (n < 0.5) continue
          const hy = h.position.y
          if (hy > y - 0.3) continue
          if (playerInAir && hy >= feet - 0.3 && hy <= feet + 2.0) continue
          if (bestY === null || hy > bestY) { bestY = hy; ny = Math.min(1, n) }
        }
        if (bestY === null) {
          // High drop (glide) over the open part of a tile cell / water / void: no real floor under the orb. The tile data
          // treats the whole cell as deck, so trusting it left the orb hanging at deck height in the air. Fall to the water.
          if (highDrop && pinkBowlAt(x, z) === null) toWaterHighDrop('no floor hit')
          else console.log('[Key] ground probe: no floor hit, using tile data')
          return
        }
        if (bestY <= (U.spot !== null ? waterAt(x, z) : -1e9)) {
          if (highDrop && pinkBowlAt(x, z) === null) toWaterHighDrop('only floor under water')
          else console.log('[Key] ground probe: floor under water, keeping ' + (fallToWater ? 'water respawn' : 'tile data'))
          return
        }
        // Normal drops: keep the old reach check (floor near the feet). High drops (glide auto-drop): any floor below the orb.
        const bowl = pinkBowlAt(x, z)
        if (!highDrop) {
          const reach = bowl !== null ? Math.max(CONFIG.key.pickup.dropDeckReach, feet - (bowl.top - 0.75 * pinkScale()) + 0.4) : CONFIG.key.pickup.dropDeckReach
          if (Math.abs(bestY - feet) > reach || (bowl !== null && bestY < bowl.top - 0.75 * pinkScale() - 0.3)) {
            console.log('[Key] ground probe: floor y ' + bestY.toFixed(2) + ' far from feet ' + feet.toFixed(2) + ', ignored')
            return
          }
        } else if (bowl !== null && bestY < bowl.top - 0.75 * pinkScale() - 0.3) {
          return
        }
        if (fallToWater) {
          fallToWater = false
          console.log('[Key] ground probe: floor found under a drop tile data called water')
        }
        const rest = bestY - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + CONFIG.key.hover) / ny
        dropDeck = bestY
        dropRestY = rest
        fall.targetY = rest
        if (fall.y < rest) { fall.y = rest; fall.landed = true }
        console.log('[Key] ground probe: surface y ' + bestY.toFixed(2) + ' normal.y ' + ny.toFixed(3) + ' -> rest centre ' + rest.toFixed(2))
      }
    )
  } catch (err) { console.log('[Key] ground probe failed:', err) }
}

/** High drop with no real floor under the orb: fall on to the water surface, then respawn at the last valid spot. */
function toWaterHighDrop(why: string): void {
  if (fall === null) return
  fallToWater = true
  dropDeck = waterAt(dropFrom.x, dropFrom.z)
  fall.targetY = Math.min(dropFrom.y, waterAt(dropFrom.x, dropFrom.z))
  fall.landed = fall.y <= fall.targetY
  console.log('[Key] ground probe: ' + why + ' under a high drop, falls to water then respawns')
}

function startDrop(silent = false, fromGlide = false, atFeet = false): void {
  const pk = CONFIG.key.pickup
  const cfg = CONFIG.key
  if (U.orb === null || U.spot === null || !held) return
  const pl = Transform.getOrNull(engine.PlayerEntity)
  if (!pl) return
  probeAnswered = false; probeWait = 0
  const fw = Vector3.rotate(Vector3.Forward(), pl.rotation) // as roll.ts
  fwdX = fw.x; fwdZ = fw.z
  const fl = Math.hypot(fwdX, fwdZ) || 1
  fwdX /= fl; fwdZ /= fl
  standX = pl.position.x; standZ = pl.position.z
  const feet = pl.position.y
  // Release point from the player transform + held height (the head-anchor world position is not readable), a little forward
  // so it does not hit the head.
  const fwd = pk.dropForward
  dropFrom = { x: standX + fwdX * fwd, y: feet + heldHeight(), z: standZ + fwdZ * fwd }
  U.lastValidSpot = { ...U.spot }
  // Landing: the walkway deck under the release point, if it is near the player's feet and above water.
  const tile = tileUnder(dropFrom.x, dropFrom.z, feet)
  const deck = tile === null ? null : surfaceTop(tile, dropFrom.x, dropFrom.z)
  // On a ramp slope the sphere touches the slope below its centre line: centre sits radius / cos(slope) above the surface.
  const slopeCos = tile !== null && tile.type === 'ramp' && !tile.kind && deck !== null && deck > tile.y + DECK_TOP + 1e-3 && deck < tile.y + DECK_TOP + STEP - 1e-3
    ? (CELL * 28 / 32) / Math.hypot(CELL * 28 / 32, STEP) : 1
  fallToWater = deck === null || Math.abs(deck - feet) > pk.dropDeckReach || deck <= waterAt(dropFrom.x, dropFrom.z)
  // Glide auto-drop, or any drop from well above the floor: the floor under the orb can be far below the feet. Land on it
  // (tile data now, corrected by the probe) instead of treating it as water / void.
  highDrop = fromGlide || (deck !== null && feet - deck > pk.dropDeckReach)
  // LAB-75 prototype: no tile data (levelTiles is empty), so let a drop fall onto whatever real floor is below (a lower layer).
  if (prototypeAlwaysActive) highDrop = true
  expectedFloorY = deck
  if (highDrop && deck !== null && deck > waterAt(dropFrom.x, dropFrom.z)) fallToWater = false
  dropRestY = 0
  // Pink-zone bowl: the tile data sees the flat deck of the surrounding cell, so land on the bowl shape instead.
  const bowl = pinkBowlAt(dropFrom.x, dropFrom.z)
  const bowlY = bowl !== null ? bowlSurfaceY(bowl, dropFrom.x, dropFrom.z) : null
  if (bowl !== null && bowlY !== null) expectedFloorY = bowlY
  if (bowl !== null && bowlY !== null && bowlY > waterAt(dropFrom.x, dropFrom.z) && (highDrop ? bowlY < dropFrom.y : Math.abs(bowlY - feet) <= pk.dropDeckReach + 0.75 * pinkScale() + 0.4)) {
    fallToWater = false
    dropDeck = bowlY
    dropRestY = bowlY - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover
    dropTo = { x: dropFrom.x, y: dropRestY, z: dropFrom.z }
    fall = startFall(dropFrom.x, dropFrom.y, dropFrom.z, dropRestY)
    probeGround(dropFrom.x, dropFrom.y, dropFrom.z, feet)
    console.log('[Key] drop over a pink-zone tile: bowl surface y ' + bowlY.toFixed(2) + ' (top ' + bowl.top.toFixed(2) + ')')
  } else if (!fallToWater && deck !== null && highDrop) {
    // High drop (glide): the tile data sees the whole cell as deck, but the walkway covers only part of it, and the probe
    // answers a frame or more later. Start towards the water; the probe raises the target to the real floor if it hits one.
    dropDeck = waterAt(dropFrom.x, dropFrom.z)
    fallToWater = true
    fall = startFall(dropFrom.x, dropFrom.y, dropFrom.z, Math.min(dropFrom.y, waterAt(dropFrom.x, dropFrom.z)))
    probeGround(dropFrom.x, dropFrom.y, dropFrom.z, feet)
  } else if (!fallToWater && deck !== null) {
    dropDeck = deck
    dropRestY = deck - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / slopeCos
    dropTo = { x: dropFrom.x, y: dropRestY, z: dropFrom.z }
    fall = startFall(dropFrom.x, dropFrom.y, dropFrom.z, dropRestY)
    probeGround(dropFrom.x, dropFrom.y, dropFrom.z, feet)
  } else {
    // No walkable deck below (water / void): fall to the water surface, then respawn at the last valid spot.
    dropDeck = waterAt(dropFrom.x, dropFrom.z)
    fall = startFall(dropFrom.x, dropFrom.y, dropFrom.z, Math.min(dropFrom.y, waterAt(dropFrom.x, dropFrom.z)))
    probeGround(dropFrom.x, dropFrom.y, dropFrom.z, feet)
  }
  detachToWorld(dropFrom)
  held = false; dropping = true
  U.pickupDisarmed = true // proximity pickup waits until the player steps away from this orb
  // Tap-drop on the ground (Luke, Dec 17, "the ball just dropping at your feet immedietly"): the orb is already resting on
  // the deck / ramp / bowl right under the player's feet, with no forward offset and no fall. If the player is well above
  // the floor (jumping) or over water / void, the normal falling drop above is kept.
  if (atFeet && !fromGlide) {
    // LAB-84: put the tap-dropped orb just in front of the feet instead of exactly under them, so it does not appear
    // inside the avatar (in a bowl the orb still lands on the bowl surface and rolls down into it). Stay at the feet only
    // when the spot in front has no floor near the feet (edge / ledge).
    let fx = standX, fz = standZ
    {
      const ahead = Math.max(pk.dropForward, cfg.diameter / 2 + 0.45)
      const ax = standX + fwdX * ahead, az = standZ + fwdZ * ahead
      const aBowl = pinkBowlAt(ax, az)
      let floor: number | null = null
      if (aBowl !== null) floor = bowlSurfaceY(aBowl, ax, az)
      else {
        const aTile = tileUnder(ax, az, feet)
        if (aTile !== null) floor = surfaceTop(aTile, ax, az)
        else for (const m of solidMeshes) {
          if (ax < m.minx || ax > m.maxx || az < m.minz || az > m.maxz) continue
          const top = meshTopAt(m, ax, az)
          if (top !== null && Math.abs(top - feet) <= pk.dropDeckReach && (floor === null || Math.abs(top - feet) < Math.abs(floor - feet))) floor = top
        }
      }
      if (floor !== null && floor > waterAt(ax, az) && Math.abs(floor - feet) <= pk.dropDeckReach + 0.75 * pinkScale() + 0.4) { fx = ax; fz = az }
    }
    const fTile = tileUnder(fx, fz, feet)
    const fDeck = fTile === null ? null : surfaceTop(fTile, fx, fz)
    const fBowl = pinkBowlAt(fx, fz)
    const fBowlY = fBowl !== null ? bowlSurfaceY(fBowl, fx, fz) : null
    let restY: number | null = null
    let restDeck = 0
    if (fBowl !== null && fBowlY !== null && fBowlY > waterAt(fx, fz) && Math.abs(fBowlY - feet) <= pk.dropDeckReach + 0.75 * pinkScale() + 0.4) {
      restY = fBowlY - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover
      restDeck = fBowlY
    } else if (fDeck !== null && fDeck > waterAt(fx, fz) && Math.abs(fDeck - feet) <= pk.dropDeckReach) {
      const fSlope = fTile !== null && fTile.type === 'ramp' && !fTile.kind && fDeck > fTile.y + DECK_TOP + 1e-3 && fDeck < fTile.y + DECK_TOP + STEP - 1e-3
        ? (CELL * 28 / 32) / Math.hypot(CELL * 28 / 32, STEP) : 1
      restY = fDeck - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / fSlope
      restDeck = fDeck
    }
    if (restY !== null) {
      // Check if the spot under the player's feet is sloped (ramp or bowl slope) -> roll downhill immediately.
      let slopeN: { nx: number; ny: number; nz: number } | null = null
      if (CONFIG.key.roll.enabled) {
        if (fBowl !== null && fBowlY !== null && Math.hypot(fx - fBowl.x, fz - fBowl.z) > 0.5 * pinkScale()) {
          const bn = bowlNormal(fBowl, fx, fz)
          if (bn.ny <= CONFIG.key.roll.flatNormalY) slopeN = bn
        } else if (fTile !== null && fTile.type === 'ramp' && !fTile.kind && fDeck !== null && fDeck > fTile.y + DECK_TOP + 1e-3 && fDeck < fTile.y + DECK_TOP + STEP - 1e-3) {
          const hi = highDirAt(fTile.type, fTile.r)
          if (hi !== null) {
            const run = CELL * 28 / 32
            const slopeLen = Math.hypot(run, STEP)
            const downX = hi === 1 ? -1 : hi === 3 ? 1 : 0
            const downZ = hi === 0 ? -1 : hi === 2 ? 1 : 0
            slopeN = { nx: downX * (STEP / slopeLen), ny: run / slopeLen, nz: downZ * (STEP / slopeLen) }
          }
        }
      }
      if (slopeN !== null) {
        dropping = false
        fall = null
        probeId++
        startRollFromGround(fx, restY, fz, restDeck, slopeN, feet, silent)
        return
      }
      detachToWorld({ x: fx, y: restY, z: fz })
      dropping = false
      fall = null
      probeId++ // ignore any probe from this drop
      U.restPos = { x: fx, y: restY, z: fz }
      placeAtSpot({ ...U.spot, x: fx, y: restY, z: fz, deck: restDeck, restY } as KeySpot)
      if (!silent) playKeySound('drop')
      // placeAtSpot already shows the beacon unless the orb is seated in a bowl; hiding it here left an orb taken out of a
      // bowl and tap-dropped outside without its beacon (Luke, Dec 22).
      stopKeyEmote('drop: end hold loop')
      setLock(false)
      console.log('[Key] tap drop: placed at the feet (' + fx.toFixed(2) + ', ' + restY.toFixed(2) + ', ' + fz.toFixed(2) + ')' + (U.seated ? ' [SEATED IN BOWL]' : ''))
      return
    }
  }
  // Midair / glide / burnout fumble drop: hand off to unified ball bounce & roll physics when enabled.
  if (CONFIG.key.roll.enabled && !silent) {
    dropping = false
    fall = null
    probeId++
    const nudge = (!fromGlide && !atFeet) ? 1.8 : 0.4 // burnout fumble gets a small forward nudge; glide/jump drops fall cleanly
    startBallAirborne(dropFrom, fwdX * nudge, 0, fwdZ * nudge, feet, false)
    return
  }
  if (!silent) playKeySound('drop') // on F, not on landing (Luke, Dec 17); no sound for the drown auto-drop
  if (!pk.beaconWhileHeld) hideBeacon()
  stopKeyEmote('drop: end hold loop') // arms come down, no put-down clip
  setLock(false)
  console.log('[Key] drop: released at (' + dropFrom.x.toFixed(2) + ', ' + dropFrom.y.toFixed(2) + ', ' + dropFrom.z.toFixed(2) + ') feet '
    + feet.toFixed(2) + (highDrop && fallToWater ? ' -> high drop, falls until the ground probe finds a floor or the water'
      : fallToWater ? ' -> no deck below, falls to water then respawns' : ' -> deck ' + dropDeck.toFixed(2)))
}

const ease = (u: number) => u * u * (3 - 2 * u)

function dropStep(dt: number): void {
  if (waterHolds.some(h => h.unit === U)) return // splashed: waiting for the delayed water respawn
  if (U.orb === null || U.spot === null || fall === null) return
  // No 6 s cap for a long fall from a glide: it keeps falling until it reaches the floor / water target.
  const fallSpeed = fall.velocity // stepFall zeroes it on landing, so keep the impact speed for the splash
  const landed = stepFall(fall, dt, CONFIG.key.pickup.gravity, highDrop ? 120 : 6)
  Transform.getMutable(U.orb).position = { x: fall.x, y: fall.y, z: fall.z }
  if (landed && highDrop && fallToWater && !probeAnswered && probeWait < PROBE_WAIT_MAX_S) {
    // Reached the water before the probe answered: wait a moment for it (it may still find a floor) instead of respawning.
    probeWait += dt
    return
  }
  if (landed && fallToWater && fall.y <= waterAt(fall.x, fall.z) + 0.05) {
    beginWaterSplash('drop', fall.x, fall.z, fallSpeed)
    return
  }
  if (landed) finishDrop()
}

function placeAtSpot(s: KeySpot): void {
  const cfg = CONFIG.key
  if (U.orb === null) return
  U.spot = { ...s }
  const t = Transform.getMutable(U.orb)
  t.parent = engine.RootEntity
  t.position = { x: s.x, y: (s as KeySpot & { restY?: number }).restY ?? (s.deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover), z: s.z }
  setSolid(true)
  if (cfg.beacon.enabled && U.beaconRoot !== null) {
    U.beaconH = Math.max(1, b0Top(cfg) - s.deck - cfg.beacon.baseY)
    Transform.getMutable(U.beaconRoot).position = { x: s.x, y: s.deck, z: s.z }
    for (const e of [U.beaconInner, U.beaconOuter]) if (e !== null) {
      const bt = Transform.getMutable(e)
      bt.position.y = cfg.beacon.baseY + U.beaconH / 2
      bt.scale = { x: e === U.beaconInner ? cfg.beacon.innerWidth : cfg.beacon.outerWidth, y: U.beaconH, z: 1 }
    }
    U.beaconShown = true
    U.clock = 0
  }
  // Seated in its own bowl: no beacon (Luke, Dec 17).
  U.seated = prototypeAlwaysActive ? bowlHolding(U) !== null : restingInOwnBowl(U)
  if (U.seated) hideBeacon(U)
}

function finishDrop(): void {
  const cfg = CONFIG.key
  if (U.orb === null || U.spot === null || fall === null) return
  dropping = false
  if (fallToWater) {
    // Flagtag: an item that ends up in the water respawns. Here it goes back to its last valid deck spot.
    let back = waterRespawnSpot(U) ?? U.lastValidSpot ?? U.spot
    // The last valid spot may be a lower deck that the rising water has covered since: use the spawn spot instead.
    if (back.deck <= getWaterLevel() + 0.05 && U.homeSpot !== null) back = U.homeSpot
    fall = null
    placeAtSpot(back)
    U.restPos = null
    console.log('[Key] dropped into water / off the walkway: respawned at last valid spot (' + back.x.toFixed(2) + ', ' + back.z.toFixed(2) + ')')
    return
  }
  dropTo = { x: fall.x, y: dropRestY, z: fall.z }
  fall = null
  U.restPos = { x: dropTo.x, y: dropTo.y, z: dropTo.z }
  probeId++ // ignore a late probe
  placeAtSpot({ ...spot, x: dropTo.x, y: dropTo.y, z: dropTo.z, deck: dropDeck, restY: dropRestY } as KeySpot)
  console.log('[Key] dropped: landed at (' + dropTo.x.toFixed(2) + ', ' + dropTo.y.toFixed(2) + ', ' + dropTo.z.toFixed(2) + ')')
}

// --- Hold-F charge-to-throw with burnout + unified ball bounce & roll physics (Luke, Dec 17) ---
interface ThrowState {
  mode: 'airborne' | 'rolling'
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  nx: number; ny: number; nz: number
  deckY: number
  elapsed: number
  playerFeetY: number
  sleepFor: number
  missFrames: number
}
interface ThrowFloorHit {
  x: number; y: number; z: number
  nx: number; ny: number; nz: number
}

let charging = false
let chargeStartMs = 0
let chargeSlowOwned = false
let burnoutFlashUntil = 0
let burnoutStaggerUntil = 0
let burnoutLockOwned = false

let throwing = false
let thrown: ThrowState | null = null
let throwFloor: ThrowFloorHit | null = null
let throwId = 0
let throwDownProbe: Entity | null = null
let throwFwdProbe: Entity | null = null
/** Wall hit recorded by the async forward probe, applied by applyThrowFwdWall() in throwStep. */
let throwFwdWall: { id: number; x: number; z: number; hx: number; hz: number; nx: number; nz: number } | null = null
/** throwFloor came from the synchronous tile-mesh lookup (not the raycast fallback). */
let throwFloorFromMesh = false

/** Current throw charge fraction 0..1 (0 if not charging). */
export function getKeyChargeFraction(): number {
  const start = charging ? chargeStartMs : mazeState.chargeStart
  if (!start) return 0
  const elapsed = (Date.now() - start) / 1000
  return Math.max(0, Math.min(1, elapsed / CONFIG.key.throw.chargeTimeSec))
}

/** True while holding F to charge an orb throw. */
export function isKeyCharging(): boolean { return charging || mazeState.chargeStart > 0 }

/** True during the Flagtag-style red burnout flash after holding past max charge. */
export function isKeyBurnoutFlash(): boolean { return Date.now() < Math.max(burnoutFlashUntil, mazeState.burntUntil) }

/** Current charge/burnout phase for UI rendering. */
export function getKeyChargePhase(): 'none' | 'charging' | 'peak' | 'burnout' {
  if (isKeyBurnoutFlash()) return 'burnout'
  if (!isKeyCharging()) return 'none'
  return getKeyChargeFraction() >= CONFIG.key.throw.peakFraction ? 'peak' : 'charging'
}

function setChargeSlow(on: boolean): void {
  try {
    if (on) {
      if (burnoutLockOwned || dashState.recovering) return
      InputModifier.createOrReplace(engine.PlayerEntity, {
        mode: InputModifier.Mode.Standard({ disableRun: true, disableJump: true, disableGliding: true }),
      })
      chargeSlowOwned = true
    } else if (chargeSlowOwned) {
      chargeSlowOwned = false
      if (!lockOwned && !burnoutLockOwned && !dashState.recovering && InputModifier.has(engine.PlayerEntity)) {
        InputModifier.deleteFrom(engine.PlayerEntity)
      }
    }
  } catch (err) { console.log('[Key] charge slow modifier failed:', err) }
}

function clearBurnoutStagger(): void {
  burnoutStaggerUntil = 0
  if (!burnoutLockOwned) return
  burnoutLockOwned = false
  try {
    if (!lockOwned && !chargeSlowOwned && !dashState.recovering && InputModifier.has(engine.PlayerEntity)) {
      InputModifier.deleteFrom(engine.PlayerEntity)
    }
  } catch (err) { console.log('[Key] clear burnout stagger failed:', err) }
}

function cancelKeyCharge(): void {
  if (!charging) return
  stopChargeSound()
  charging = false
  chargeStartMs = 0
  setChargeSlow(false)
}

function beginKeyCharge(): void {
  const tc = CONFIG.key.throw
  if (!tc.enabled) { startDrop(); return }
  if (!held || charging || Date.now() < burnoutStaggerUntil) return
  if (swimState.swimming || isOverviewActive()) { startDrop(); return }
  charging = true
  chargeStartMs = Date.now()
  setChargeSlow(true)
  playChargeSound()
}

function releaseKeyCharge(): void {
  if (!charging) return
  const tc = CONFIG.key.throw
  const elapsedSec = (Date.now() - chargeStartMs) / 1000
  charging = false
  chargeStartMs = 0
  setChargeSlow(false)
  stopChargeSound()
  if (!held) return
  if (elapsedSec < tc.tapThresholdSec) {
    startDrop(false, false, true) // tap drop: at the feet (Luke, Dec 17)
    return
  }
  const span = Math.max(0.01, tc.chargeTimeSec - tc.tapThresholdSec)
  const frac = Math.max(0, Math.min(1, (elapsedSec - tc.tapThresholdSec) / span))
  startThrow(frac)
}

function updateKeyCharge(): void {
  const now = Date.now()
  if (burnoutLockOwned && now >= burnoutStaggerUntil) clearBurnoutStagger()
  if (!charging) return
  if (!held || swimState.swimming || isOverviewActive()) {
    cancelKeyCharge()
    return
  }
  const tc = CONFIG.key.throw
  const elapsed = (now - chargeStartMs) / 1000
  if (elapsed >= tc.chargeTimeSec) {
    // Burnout (Flagtag blue boomerang): held past max charge -> red flash, fumble drop, getHit emote, brief stagger.
    stopChargeSound() // Flagtag: no burnout sound, the charge sound just stops
    charging = false
    chargeStartMs = 0
    setChargeSlow(false)
    burnoutFlashUntil = now + tc.burnoutFlashMs
    burnoutStaggerUntil = now + tc.burnoutStaggerSec * 1000
    console.log('[Key] BURNOUT — held F past ' + tc.chargeTimeSec.toFixed(2) + ' s, fumbling orb + brief stagger')
    startDrop(false, false)
    try { triggerEmote({ predefinedEmote: 'getHit' }).catch(() => {}) } catch {}
    try {
      InputModifier.createOrReplace(engine.PlayerEntity, {
        mode: InputModifier.Mode.Standard({ disableWalk: true, disableJog: true, disableRun: true, disableJump: true, disableDoubleJump: true, disableGliding: true }),
      })
      burnoutLockOwned = true
    } catch (err) { console.log('[Key] burnout stagger modifier failed:', err) }
  }
}

/** Visually roll the orb quaternion according to horizontal displacement (dx, dz). */
function applyRollSpin(dx: number, dz: number): void {
  if (U.orb === null) return
  const dist = Math.hypot(dx, dz)
  if (dist < 1e-5) return
  const r = Math.max(0.05, orbOuterRadius())
  // Axis = normalize(cross((0,1,0), (dx, 0, dz))) = (dz/dist, 0, -dx/dist).
  const ax = dz / dist
  const az = -dx / dist
  const half = (dist / r) * 0.5
  const s = Math.sin(half)
  const c = Math.cos(half)
  const qDelta = Quaternion.create(ax * s, 0, az * s, c)
  const t = Transform.getMutable(U.orb)
  t.rotation = Quaternion.multiply(qDelta, t.rotation)
}

/** Enter unified airborne bounce/roll physics from any release point (midair drop, glide drop, burnout fumble). */
function startBallAirborne(from: { x: number; y: number; z: number }, vx: number, vy: number, vz: number, feet: number, silent: boolean): void {
  const pk = CONFIG.key.pickup
  if (U.orb === null || U.spot === null) return
  thrown = {
    mode: 'airborne',
    x: from.x, y: from.y, z: from.z,
    vx, vy, vz,
    nx: 0, ny: 1, nz: 0,
    deckY: feet,
    elapsed: 0, playerFeetY: feet,
    sleepFor: 0, missFrames: 0,
  }
  throwFloor = null
  const id = ++throwId
  detachToWorld(from)
  held = false
  throwing = true
  U.pickupDisarmed = true
  if (!silent) playKeySound('drop')
  if (!pk.beaconWhileHeld) hideBeacon()
  stopKeyEmote('drop: end hold loop')
  setLock(false)
  probeThrowDown(id, from.x, from.y, from.z, feet, 0)
  console.log('[Key] ball drop into physics (' + U.id + ') from (' + from.x.toFixed(2) + ', ' + from.y.toFixed(2) + ', ' + from.z.toFixed(2) + ')')
}

/** Enter rolling physics immediately on a sloped ramp or bowl (e.g. tap-drop at feet on a slope). */
function startRollFromGround(x: number, restY: number, z: number, deckY: number, n: { nx: number; ny: number; nz: number }, feet: number, silent: boolean): void {
  const pk = CONFIG.key.pickup
  if (U.orb === null || U.spot === null) return
  thrown = {
    mode: 'rolling',
    x, y: restY, z,
    vx: 0, vy: 0, vz: 0,
    nx: n.nx, ny: n.ny, nz: n.nz,
    deckY,
    elapsed: 0.1, playerFeetY: feet,
    sleepFor: 0, missFrames: 0,
  }
  throwFloor = { x, y: deckY, z, nx: n.nx, ny: n.ny, nz: n.nz }
  const id = ++throwId
  detachToWorld({ x, y: restY, z })
  held = false
  throwing = true
  U.pickupDisarmed = true
  U.spot = { ...U.spot, x, y: restY, z, deck: deckY }
  U.restPos = { x, y: restY, z }
  if (!silent) playKeySound('drop')
  if (!pk.beaconWhileHeld) hideBeacon()
  stopKeyEmote('drop: end hold loop')
  setLock(false)
  probeThrowDown(id, x, restY, z, feet, 0.1)
  console.log('[Key] tap drop on slope: rolling from feet (' + x.toFixed(2) + ', ' + restY.toFixed(2) + ', ' + z.toFixed(2) + ') normal.y ' + n.ny.toFixed(3))
}

function startThrow(chargeFrac: number): void {
  const pk = CONFIG.key.pickup
  const tc = CONFIG.key.throw
  if (U.orb === null || U.spot === null || !held) return
  const pl = Transform.getOrNull(engine.PlayerEntity)
  if (!pl) return
  const fw = Vector3.rotate(Vector3.Forward(), pl.rotation)
  let dx = fw.x, dz = fw.z
  const dl = Math.hypot(dx, dz) || 1
  dx /= dl; dz /= dl
  const feet = pl.position.y
  const from = { x: pl.position.x + dx * pk.dropForward, y: feet + heldHeight(), z: pl.position.z + dz * pk.dropForward }
  U.lastValidSpot = { ...U.spot }
  const speed = tc.minSpeed + chargeFrac * (tc.maxSpeed - tc.minSpeed)
  const upSpeed = tc.minUpSpeed + chargeFrac * (tc.maxUpSpeed - tc.minUpSpeed)
  thrown = {
    mode: 'airborne',
    x: from.x, y: from.y, z: from.z,
    vx: dx * speed, vy: upSpeed, vz: dz * speed,
    nx: 0, ny: 1, nz: 0,
    deckY: feet,
    elapsed: 0, playerFeetY: feet,
    sleepFor: 0, missFrames: 0,
  }
  throwFloor = null
  const id = ++throwId
  detachToWorld(from)
  held = false
  throwing = true
  U.pickupDisarmed = true // re-arms once player is rearmDistance away
  playReleaseSound(chargeFrac) // "clogck" on every charged throw (Luke, Dec 17)
  if (!pk.beaconWhileHeld) hideBeacon()
  stopKeyEmote('throw: end hold loop')
  setLock(false)
  probeThrowDown(id, from.x, from.y, from.z, feet, 0)
  console.log('[Key] throw (' + U.id + '): charge ' + Math.round(chargeFrac * 100) + '% -> speed ' + speed.toFixed(1) + ' m/s, loft ' + upSpeed.toFixed(1) + ' m/s')
}

function probeThrowDown(id: number, x: number, y: number, z: number, playerFeetY: number, elapsed: number): void {
  if (throwDownProbe === null) {
    throwDownProbe = engine.addEntity()
    Transform.create(throwDownProbe, {})
  }
  Transform.getMutable(throwDownProbe).position = { x, y: y + 0.5, z }
  try {
    raycastSystem.registerGlobalDirectionRaycast(
      { entity: throwDownProbe, opts: { direction: Vector3.Down(), maxDistance: Math.max(4, y + 0.5 - (waterAt(x, z) - 3)), queryType: RaycastQueryType.RQT_QUERY_ALL, collisionMask: ColliderLayer.CL_PHYSICS } },
      (res) => {
        if (id !== throwId || !throwing || thrown === null) return
        let bestY: number | null = null
        let bnx = 0, bny = 1, bnz = 0
        for (const h of res.hits) {
          if (!h.position) continue
          const nx = h.normalHit ? h.normalHit.x : 0
          const ny = h.normalHit ? h.normalHit.y : 1
          const nz = h.normalHit ? h.normalHit.z : 0
          if (ny < 0.5) continue
          const hy = h.position.y
          if (hy > y + 0.25) continue
          // Ignore the player's own collider right after launch.
          if (elapsed < 0.25 && hy >= playerFeetY - 0.3 && hy <= playerFeetY + 2.2) continue
          if (bestY === null || hy > bestY) {
            bestY = hy
            const nl = Math.hypot(nx, ny, nz) || 1
            bnx = nx / nl; bny = Math.min(1, ny / nl); bnz = nz / nl
          }
        }
        throwFloor = bestY !== null ? { x, y: bestY, z, nx: bnx, ny: bny, nz: bnz } : null
        throwFloorFromMesh = false
      }
    )
  } catch (err) { console.log('[Key] throw down probe failed:', err) }
}

function probeThrowForward(id: number, t: ThrowState): void {
  const isRolling = t.mode === 'rolling'
  const vx = t.vx, vy = isRolling ? 0 : t.vy, vz = t.vz
  const speed = Math.hypot(vx, vy, vz)
  if (speed < 0.35) return
  if (throwFwdProbe === null) {
    throwFwdProbe = engine.addEntity()
    Transform.create(throwFwdProbe, {})
  }
  const r = CONFIG.key.diameter / 2
  const dir = Vector3.create(vx / speed, vy / speed, vz / speed)
  const dist = Math.max(r + 0.35, speed * 0.09 + r + 0.1)
  Transform.getMutable(throwFwdProbe).position = { x: t.x, y: t.y, z: t.z }
  try {
    raycastSystem.registerGlobalDirectionRaycast(
      { entity: throwFwdProbe, opts: { direction: dir, maxDistance: dist, queryType: RaycastQueryType.RQT_HIT_FIRST, collisionMask: ColliderLayer.CL_PHYSICS } },
      (res) => {
        if (id !== throwId || !throwing || thrown === null || res.hits.length === 0) return
        const h = res.hits[0]
        if (!h.position) return
        const ny = h.normalHit ? h.normalHit.y : 0
        if (ny >= 0.55) return
        // Steep wall / pier / parapet curb hit. Only record it here: this callback runs a frame (or more) late, so writing
        // the orb Transform from here teleported the orb back to a stale spot. throwStep applies it (applyThrowFwdWall).
        const nxRaw = h.normalHit ? h.normalHit.x : -dir.x
        const nzRaw = h.normalHit ? h.normalHit.z : -dir.z
        const nl = Math.hypot(nxRaw, nzRaw) || 1
        throwFwdWall = { id, x: t.x, z: t.z, hx: h.position.x, hz: h.position.z, nx: nxRaw / nl, nz: nzRaw / nl }
      }
    )
  } catch (err) { console.log('[Key] throw forward probe failed:', err) }
}
/**
 * Apply a recorded forward-probe wall hit at the start of the next throwStep (never from the async callback).
 * Skipped when the synchronous tile-mesh collision (moveOrbWithSolids) already turned the orb away from that wall.
 */
function applyThrowFwdWall(): void {
  const w = throwFwdWall
  throwFwdWall = null
  if (w === null || thrown === null || w.id !== throwId) return
  const rc = CONFIG.key.roll
  const r = CONFIG.key.diameter / 2
  const vDotN = thrown.vx * w.nx + thrown.vz * w.nz
  if (vDotN >= 0) return // already bounced / moving away
  if (rc.enabled) {
    thrown.vx = (thrown.vx - 2 * vDotN * w.nx) * rc.wallRestitution
    thrown.vz = (thrown.vz - 2 * vDotN * w.nz) * rc.wallRestitution
  } else {
    thrown.vx = 0; thrown.vz = 0; thrown.vy = Math.min(thrown.vy, 0)
  }
  // Push out only if the orb is still on the wall side of the recorded contact (it may have bounced off the mesh since).
  const px = w.hx + w.nx * (r + 0.06), pz = w.hz + w.nz * (r + 0.06)
  if ((thrown.x - px) * w.nx + (thrown.z - pz) * w.nz < 0) { thrown.x = px; thrown.z = pz }
  thrown.sleepFor = 0
}

/**
 * Floor under the thrown orb. Tile collider meshes are looked up synchronously (no latency, no raycast). Only when no tile
 * mesh is under the orb (transition-a tiles, lily pads, other colliders) fall back to the async downward raycast.
 */
function updateThrowFloor(id: number): void {
  if (thrown === null) return
  const x = thrown.x, y = thrown.y, z = thrown.z
  let best: { y: number; nx: number; ny: number; nz: number } | null = null
  for (const m of solidMeshes) {
    const h = meshFloorBelow(m, x, z, y + 0.25)
    if (h !== null && (best === null || h.y > best.y)) best = h
  }
  // A tile surface under the water does not count: the orb may be on a lily pad there, which only the raycast sees.
  if (best !== null && best.y > waterAt(x, z)) {
    throwFloor = { x, y: best.y, z, nx: best.nx, ny: best.ny, nz: best.nz }
    throwFloorFromMesh = true
    return
  }
  if (throwFloorFromMesh) { throwFloor = null; throwFloorFromMesh = false }
  probeThrowDown(id, x, y, z, thrown.playerFeetY, thrown.elapsed)
}
/** Handle airborne impact on a walkable surface (deck, ramp, or bowl): bounce or transition smoothly into rolling. */
function handleSurfaceImpact(hitY: number, nx: number, ny: number, nz: number): void {
  if (thrown === null) return
  const cfg = CONFIG.key
  const rc = cfg.roll
  const restY = hitY - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / Math.max(0.5, ny)
  if (!rc.enabled) {
    finishThrowLand(thrown.x, restY, thrown.z, hitY)
    return
  }
  const vDotN = thrown.vx * nx + thrown.vy * ny + thrown.vz * nz
  thrown.y = restY
  thrown.deckY = hitY
  thrown.nx = nx; thrown.ny = ny; thrown.nz = nz
  if (-vDotN >= rc.minBounceSpeed) {
    // Bounce: reflect normal component with restitution and retain tangential momentum with slight damping.
    const vtx = thrown.vx - vDotN * nx
    const vty = thrown.vy - vDotN * ny
    const vtz = thrown.vz - vDotN * nz
    thrown.vx = vtx * rc.bounceHorizDamp - (vDotN * rc.bounceRestitution) * nx
    thrown.vy = vty * rc.bounceHorizDamp - (vDotN * rc.bounceRestitution) * ny
    thrown.vz = vtz * rc.bounceHorizDamp - (vDotN * rc.bounceRestitution) * nz
    thrown.y = restY + 0.02
    thrown.mode = 'airborne'
  } else {
    // Low vertical speed: project velocity onto surface tangent and transition cleanly into rolling.
    thrown.vx -= vDotN * nx
    thrown.vy = 0
    thrown.vz -= vDotN * nz
    thrown.mode = 'rolling'
    thrown.sleepFor = 0
    thrown.missFrames = 0
  }
  Transform.getMutable(U.orb!).position = { x: thrown.x, y: thrown.y, z: thrown.z }
}

/** LAB-84: bowl shapes for orb collision (same profile as bowlSurfaceY). */
let courtFloors: BowlShape[] = []
function orbBowlShapes(): BowlShape[] {
  const list: BowlShape[] = courtFloors.slice()
  const half = BOWL_HALF_NATIVE * pinkScale()
  for (const b of [magentaBowl, blueBowl, yellowBowl, greenBowl, ...extraBowls]) if (b !== null && !list.some(q => q.x === b.x && q.z === b.z)) list.push({ x: b.x, z: b.z, top: b.top, half, scale: pinkScale(), profile: BOWL_PROFILE })
  for (const b of pinkBowls) if (!list.some(q => q.x === b.x && q.z === b.z)) list.push({ x: b.x, z: b.z, top: b.top, half, scale: pinkScale(), profile: BOWL_PROFILE })
  return list
}

type SolidHit = { nx: number; ny: number; nz: number; depth: number; bowlY: number | null }
function orbSolidContact(x: number, y: number, z: number, r: number, bowls: BowlShape[]): SolidHit | null {
  const c = solidMeshes.length ? sphereContact(solidMeshes, x, y, z, r) : null
  const bc = bowls.length ? bowlContact(bowls, x, y, z, r) : null
  if (c === null && bc === null) return null
  if (bc !== null && (c === null || bc.depth > c.depth)) return { nx: bc.nx, ny: bc.ny, nz: bc.nz, depth: bc.depth, bowlY: bc.surfaceY }
  return { nx: c!.nx, ny: c!.ny, nz: c!.nz, depth: c!.depth, bowlY: null }
}

/**
 * LAB-84: sub-stepped collision of the moving orb against the real tile collider meshes + bowl surfaces.
 * Moves the orb from (px,py,pz) to its current position in pieces of at most ORB_SUBSTEP_M, pushing the sphere out of any
 * solid it touches. Returns the most floor-like contact seen (null = no blocking contact).
 */
const ORB_SUBSTEP_M = 0.15
function moveOrbWithSolids(px: number, py: number, pz: number, rolling: boolean): SolidHit | null {
  if (thrown === null) return null
  const r = orbOuterRadius() // collide with the outline shell, so the black outline does not sink into walls / floors
  const tx = thrown.x, ty = thrown.y, tz = thrown.z
  const dist = Math.hypot(tx - px, ty - py, tz - pz)
  const n = Math.max(1, Math.ceil(dist / ORB_SUBSTEP_M))
  const bowls = orbBowlShapes()
  let hit: SolidHit | null = null
  let cx = px, cy = py, cz = pz
  for (let i = 1; i <= n; i++) {
    // Advance the corrected position by one sub-step of the intended motion (keeps earlier push-outs).
    cx += (tx - px) / n; cy += (ty - py) / n; cz += (tz - pz) / n
    for (let iter = 0; iter < 4; iter++) {
      const c = orbSolidContact(cx, cy, cz, r, bowls)
      if (c === null || c.depth <= 0.002) break
      // A centre sitting (almost) on a face has no reliable side: orient the normal against the motion, i.e. back
      // towards where the orb came from (the GLB collider winding is not consistently outward).
      if (c.nx * (cx - px) + c.ny * (cy - py) + c.nz * (cz - pz) > 1e-6 && iter === 0) { c.nx = -c.nx; c.ny = -c.ny; c.nz = -c.nz }
      // Rolling: resting contact with the floor it rolls on is not a collision (allow a small skin).
      if (rolling && c.ny >= 0.5 && c.depth < 0.08) break
      cx += c.nx * (c.depth + 0.002); cy += c.ny * (c.depth + 0.002); cz += c.nz * (c.depth + 0.002)
      if (hit === null || c.ny > hit.ny) hit = c
      if (c.ny < 0.5) {
        // Wall / steep face / underside: reflect the velocity component into the surface.
        const vn = thrown.vx * c.nx + thrown.vy * c.ny + thrown.vz * c.nz
        if (vn < 0) {
          const e = c.ny > -0.5 ? CONFIG.key.roll.wallRestitution : 0.2
          thrown.vx -= (1 + e) * vn * c.nx
          thrown.vy -= (1 + e) * vn * c.ny
          thrown.vz -= (1 + e) * vn * c.nz
        }
      }
    }
    if (hit !== null && hit.ny >= 0.5 && !rolling) break // floor hit: caller resolves bounce / roll from here
  }
  thrown.x = cx; thrown.y = cy; thrown.z = cz
  return hit
}

function throwStep(dt: number): void {
  if (waterHolds.some(h => h.unit === U)) return // splashed: waiting for the delayed water respawn
  if (U.orb === null || U.spot === null || thrown === null) { throwing = false; thrown = null; return }
  const cfg = CONFIG.key
  const tc = cfg.throw
  const rc = cfg.roll
  const r = cfg.diameter / 2
  // Real-time on slow frames: instead of clamping dt to 0.05 s (which threw time away below 20 fps, so the orb moved in
  // slow motion and stuttered in the deployed World), simulate the whole frame in sub-steps of at most 0.02 s.
  // Only extreme hitches (> 0.25 s) are capped.
  applyThrowFwdWall()
  updateThrowFloor(throwId)
  let remaining = Math.min(dt, 0.25)
  let firstStep = true
  while (remaining > 1e-6 && throwing && thrown !== null) {
    const stepDt = Math.min(remaining, 0.02)
    remaining -= stepDt
    if (!throwSubStep(stepDt, firstStep)) break
    firstStep = false
  }
  if (!throwing || thrown === null || U.orb === null) return

  // Refresh the forward physics probe for the next frame (the floor is looked up synchronously above).
  if (thrown.elapsed >= 0.08 && Math.hypot(thrown.vx, thrown.vz) > 0.35) {
    probeThrowForward(throwId, thrown)
  }
}

/** One physics sub-step. Returns false when the throw ended (landed, splashed, out of bounds, timed out). */
function throwSubStep(stepDt: number, firstStep: boolean): boolean {
  if (U.orb === null || U.spot === null || thrown === null) { throwing = false; thrown = null; return false }
  const cfg = CONFIG.key
  const tc = cfg.throw
  const rc = cfg.roll
  const r = cfg.diameter / 2
  let water = waterAt(thrown.x, thrown.z)
  thrown.elapsed += stepDt

  if (thrown.mode === 'airborne') {
    const prevX = thrown.x, prevY = thrown.y, prevZ = thrown.z
    thrown.vy -= tc.gravity * stepDt
    thrown.x += thrown.vx * stepDt
    thrown.y += thrown.vy * stepDt
    thrown.z += thrown.vz * stepDt
    // LAB-84: swept, sub-stepped collision with the tile collider meshes (ramp slopes, side walls, decks).
    const solidHit = moveOrbWithSolids(prevX, prevY, prevZ, false)
    if (solidHit !== null && solidHit.ny >= 0.5) {
      const surfY = solidHit.bowlY ?? (thrown.y - (r + 0.002) * solidHit.ny)
      handleSurfaceImpact(surfY, solidHit.nx, solidHit.ny, solidHit.nz)
      Transform.getMutable(U.orb).position = { x: thrown.x, y: thrown.y, z: thrown.z }
      return throwing && thrown !== null
    }
    Transform.getMutable(U.orb).position = { x: thrown.x, y: thrown.y, z: thrown.z }
    applyRollSpin(thrown.x - prevX, thrown.z - prevZ)

    // 1. Pink-zone bowl analytical surface (instant & exact).
    const bowl = pinkBowlAt(thrown.x, thrown.z)
    if (bowl !== null) {
      const bowlY = bowlSurfaceY(bowl, thrown.x, thrown.z)
      if (bowlY > water) {
        const bn = bowlNormal(bowl, thrown.x, thrown.z)
        const bowlRestY = bowlY - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / Math.max(0.5, bn.ny)
        if (thrown.vy <= 0 && thrown.y <= bowlRestY + 0.15 && prevY >= bowlRestY - 1.5) {
          handleSurfaceImpact(bowlY, bn.nx, bn.ny, bn.nz)
          return throwing && thrown !== null
        }
      }
    }

    // 2. Real physics floor from the continuous downward probe (decks, ramps, bridges).
    if (throwFloor !== null && throwFloor.y > water && Math.hypot(thrown.x - throwFloor.x, thrown.z - throwFloor.z) <= 2.5) {
      const restY = throwFloor.y - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / Math.max(0.5, throwFloor.ny)
      if (thrown.vy <= 0 && thrown.y <= restY + 0.05 && prevY >= restY - 2.0) {
        handleSurfaceImpact(throwFloor.y, throwFloor.nx, throwFloor.ny, throwFloor.nz)
        return throwing && thrown !== null
      }
    }
  } else {
    // --- Rolling on deck, ramp, or concave bowl ---
    const prevX = thrown.x, prevZ = thrown.z
    const bowl = pinkBowlAt(thrown.x, thrown.z)
    let onBowl = false
    if (bowl !== null) {
      const bowlY = bowlSurfaceY(bowl, thrown.x, thrown.z)
      if (bowlY > water && Math.abs(bowlY - thrown.deckY) <= rc.stepDownTol + 0.6) {
        const bn = bowlNormal(bowl, thrown.x, thrown.z)
        thrown.deckY = bowlY
        thrown.nx = bn.nx; thrown.ny = bn.ny; thrown.nz = bn.nz
        thrown.missFrames = 0
        onBowl = true
      }
    }
    if (!onBowl) {
      if (throwFloor !== null && throwFloor.y > water && Math.hypot(thrown.x - throwFloor.x, thrown.z - throwFloor.z) <= 2.5) {
        // The downward probe answers a frame (or more) late, so its hit was sampled where the orb was, not where it is now.
        // Rolling downhill, that older sample is uphill and higher; copying it straight into deckY pulled the orb back up
        // every frame (the hopping Luke saw on ramps). Carry the hit forward along its own surface plane to the current
        // (x, z) before comparing it with the orb's deck height.
        const floorAtOrb = throwFloor.y - (throwFloor.nx * (thrown.x - throwFloor.x) + throwFloor.nz * (thrown.z - throwFloor.z)) / Math.max(0.5, throwFloor.ny)
        // A continuous slope drops by speed * tan(slope) * dt per frame, so scale the ledge tolerance with the distance moved.
        const movedH = Math.hypot(thrown.vx, thrown.vz) * stepDt
        const ledgeTol = rc.stepDownTol + movedH * 1.6
        if (thrown.deckY - floorAtOrb > ledgeTol) {
          // Rolled off a ledge: detach smoothly into airborne fall keeping horizontal velocity.
          thrown.mode = 'airborne'
          thrown.vy = Math.min(thrown.vy, 0)
        } else if (floorAtOrb - thrown.deckY <= 1.0) {
          thrown.deckY = floorAtOrb
          thrown.nx = throwFloor.nx; thrown.ny = throwFloor.ny; thrown.nz = throwFloor.nz
          thrown.missFrames = 0
        }
      } else if (firstStep) {
        // Count missed floors once per frame (not per sub-step), so "2 misses" keeps its old meaning.
        thrown.missFrames++
        if (thrown.missFrames >= 2) {
          // No walkable floor under the orb: rolled off a ledge into open air / water.
          thrown.mode = 'airborne'
          thrown.vy = Math.min(thrown.vy, 0)
        }
      }
    }

    if (thrown.mode === 'rolling') {
      // Project gravity along the surface tangent: g_tangent = (g*ny*nx, 0, g*ny*nz).
      const gSlope = tc.gravity * rc.slopeGravityMult
      thrown.vx += gSlope * thrown.ny * thrown.nx * stepDt
      thrown.vz += gSlope * thrown.ny * thrown.nz * stepDt

      // Rolling friction (stronger on flat decks, lighter on slopes so ramps roll briskly) + linear drag.
      const isFlat = thrown.ny > rc.flatNormalY
      const hSpeed = Math.hypot(thrown.vx, thrown.vz)
      const fric = isFlat ? rc.flatFriction : rc.flatFriction * 0.35
      if (hSpeed > 1e-5) {
        const nextSpeed = Math.max(0, hSpeed - fric * stepDt)
        const scale = (nextSpeed / hSpeed) * Math.max(0, 1 - rc.rollDrag * stepDt)
        thrown.vx *= scale
        thrown.vz *= scale
      }

      // Extra damping inside a bowl interior so the orb funnels smoothly into the center without endless orbiting.
      const inBowlInterior = onBowl && bowl !== null && Math.hypot(thrown.x - bowl.x, thrown.z - bowl.z) <= BOWL_RIM_NATIVE * pinkScale()
      if (inBowlInterior) {
        const bDamp = Math.max(0, 1 - rc.bowlDamp * stepDt)
        thrown.vx *= bDamp
        thrown.vz *= bDamp
      }

      thrown.x += thrown.vx * stepDt
      thrown.z += thrown.vz * stepDt
      // LAB-84: rolling orb vs ramp side walls / steep faces / walls (sub-stepped).
      thrown.y = thrown.deckY - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / Math.max(0.5, thrown.ny)
      moveOrbWithSolids(prevX, thrown.y, prevZ, true)
      if (onBowl && bowl !== null) {
        thrown.deckY = bowlSurfaceY(bowl, thrown.x, thrown.z)
      } else if (thrown.ny < 0.999) {
        thrown.deckY += -(thrown.nx * (thrown.x - prevX) + thrown.nz * (thrown.z - prevZ)) / Math.max(0.5, thrown.ny)
      }
      thrown.y = thrown.deckY - (DECK_TOP - VISIBLE_TOP) + (orbOuterRadius() + cfg.hover) / Math.max(0.5, thrown.ny)
      thrown.vy = 0

      Transform.getMutable(U.orb).position = { x: thrown.x, y: thrown.y, z: thrown.z }
      applyRollSpin(thrown.x - prevX, thrown.z - prevZ)

      // Keep live spot updated while rolling so proximity pickup & re-arm follow the moving orb.
      U.spot = { ...U.spot, x: thrown.x, y: thrown.y, z: thrown.z, deck: thrown.deckY }
      U.restPos = { x: thrown.x, y: thrown.y, z: thrown.z }

      // Sleep / settle threshold (zero per-frame raycasts once resting).
      const speedAfter = Math.hypot(thrown.vx, thrown.vz)
      const nearBowlBottom = onBowl && bowl !== null && Math.hypot(thrown.x - bowl.x, thrown.z - bowl.z) <= 1.2 * pinkScale()
      if ((isFlat || nearBowlBottom) && speedAfter < rc.sleepSpeed) {
        thrown.sleepFor += stepDt
        if (thrown.sleepFor >= 0.15) {
          finishThrowLand(thrown.x, thrown.y, thrown.z, thrown.deckY)
          return false
        }
      } else {
        thrown.sleepFor = 0
      }
    }
  }

  // Water / out-of-bounds / safety timeout check.
  const outOfBounds = thrown.x < -4 || thrown.x > SCENE_SIZE + 4 || thrown.z < -4 || thrown.z > SCENE_SIZE + 4 || thrown.y < -2 + BEVY_TEST_Y_OFFSET
  water = waterAt(thrown.x, thrown.z)
  if (thrown.y <= water + r * 0.5 || outOfBounds) {
    // Splash only when it actually reached the water (not when it flew out of the scene bounds).
    if (thrown.y <= water + r * 0.5) {
      beginWaterSplash('throw', thrown.x, thrown.z, Math.hypot(thrown.vx, thrown.vy, thrown.vz))
      return false
    }
    finishThrowWater()
    return false
  }
  if (thrown.elapsed >= rc.maxSimSec) {
    if (thrown.mode === 'rolling' && thrown.deckY > water) finishThrowLand(thrown.x, thrown.y, thrown.z, thrown.deckY)
    else if (thrown.y <= water + r * 0.5) beginWaterSplash('throw', thrown.x, thrown.z, Math.hypot(thrown.vx, thrown.vy, thrown.vz))
    else finishThrowWater()
    return false
  }

  return true
}

function finishThrowLand(x: number, restY: number, z: number, deck: number): void {
  if (U.orb === null || U.spot === null) return
  throwing = false
  thrown = null
  throwFloor = null
  throwId++
  U.restPos = { x, y: restY, z }
  placeAtSpot({ ...U.spot, x, y: restY, z, deck, restY } as KeySpot)
  console.log('[Key] ' + U.id + ' orb settled at (' + x.toFixed(2) + ', ' + restY.toFixed(2) + ', ' + z.toFixed(2) + ')' + (U.seated ? ' [SEATED IN BOWL]' : ''))
}

function finishThrowWater(): void {
  if (U.orb === null || U.spot === null) return
  throwing = false
  thrown = null
  throwFloor = null
  throwId++
  let back = waterRespawnSpot(U) ?? U.lastValidSpot ?? U.spot
  if (back.deck <= getWaterLevel() + 0.05 && U.homeSpot !== null) back = U.homeSpot
  placeAtSpot(back)
  U.restPos = null
  console.log('[Key] ' + U.id + ' orb entered water / void: respawned at last valid spot (' + back.x.toFixed(2) + ', ' + back.z.toFixed(2) + ')')
}

// --- Held orb placement (Luke, Dec 17) ------------------------------------------------------------
/** heldCenterY: orb centre height above the feet while held, drives the lift end and the drop start for every anchor. */
const HEAD_AXES: { name: string; v: [number, number, number] }[] = [
  { name: '+Y', v: [0, 1, 0] }, { name: '-Y', v: [0, -1, 0] }, { name: '+Z', v: [0, 0, 1] },
  { name: '-Z', v: [0, 0, -1] }, { name: '+X', v: [1, 0, 0] }, { name: '-X', v: [-1, 0, 0] },
]
let nameY: number | null = null
let headAxis = -1
let headD: number | null = null
function holdOffsetY(): number {
  if (nameY === null) nameY = CONFIG.key.pickup.nametagOffsetY
  return nameY
}
function axisIndex(): number {
  if (headAxis < 0) headAxis = Math.max(0, Math.min(5, Math.round(CONFIG.key.pickup.headUpAxis) - 1))
  return headAxis
}
function headDist(): number {
  if (headD === null) headD = CONFIG.key.pickup.headDist
  return headD
}
/** Height of the held orb centre above the feet, used for the end of the lift and the start of the drop. */
function heldHeight(): number {
  return CONFIG.key.pickup.heldCenterY
}

function applyHold(forceAnchor: boolean): void {
  const pk = CONFIG.key.pickup
  if (anchor === null || offset === null || U.orb === null) return
  if (forceAnchor) {
    Transform.createOrReplace(anchor, {})
    if (AvatarAttach.has(anchor)) AvatarAttach.deleteFrom(anchor)
    const ap = pk.holdAnchor === 'nametag' ? AvatarAnchorPointType.AAPT_NAME_TAG
      : pk.holdAnchor === 'hand' ? AvatarAnchorPointType.AAPT_RIGHT_HAND
      : pk.holdAnchor === 'head' ? AvatarAnchorPointType.AAPT_HEAD : AvatarAnchorPointType.AAPT_POSITION
    AvatarAttach.create(anchor, { anchorPointId: ap })
    // Offset entity stays at zero and is never written again (Flagtag rule); the orb (grandchild) carries the offset.
    Transform.createOrReplace(offset, { parent: anchor, position: { x: 0, y: 0, z: 0 } })
  }
  const t = Transform.getMutable(U.orb)
  t.parent = offset
  if (pk.holdAnchor === 'nametag') t.position = { x: 0, y: holdOffsetY(), z: 0 }
  else if (pk.holdAnchor === 'hand') t.position = { x: pk.holdOffset[0], y: pk.holdOffset[1], z: pk.holdOffset[2] }
  else if (pk.holdAnchor === 'head') {
    const a = HEAD_AXES[axisIndex()].v, d = headDist()
    t.position = { x: a[0] * d, y: a[1] * d, z: a[2] * d }
  } else t.position = { x: 0, y: pk.heldCenterY, z: pk.holdFwd }
}

function debugCycleInput(): void {
  const pk = CONFIG.key.pickup
  if (!pk.debugCycle || !held || isOverviewActive()) return
  // Head anchor: 2 (IA_ACTION_4) = next up-axis, Shift+2 = distance +5 cm, 3 (IA_ACTION_5) = distance -5 cm.
  // Nametag anchor: 2 = +5 cm, Shift+2 = -5 cm. Keys 2 / 3 are free while the overview is closed.
  const two = inputSystem.isTriggered(InputAction.IA_ACTION_4, PointerEventType.PET_DOWN)
  const three = inputSystem.isTriggered(InputAction.IA_ACTION_5, PointerEventType.PET_DOWN)
  const shift = inputSystem.isPressed(InputAction.IA_MODIFIER)
  if (pk.holdAnchor === 'head') {
    if (two && !shift) headAxis = (axisIndex() + 1) % 6
    else if (two && shift) headD = Math.round((headDist() + 0.05) * 100) / 100
    else if (three) headD = Math.round((headDist() - 0.05) * 100) / 100
    else return
    applyHold(false)
    console.log('[Key] head axis ' + (axisIndex() + 1) + '/6 (' + HEAD_AXES[axisIndex()].name + '), dist ' + headDist().toFixed(2))
  } else if (pk.holdAnchor === 'nametag' && two) {
    nameY = Math.round((holdOffsetY() + (shift ? -0.05 : 0.05)) * 100) / 100
    applyHold(false)
    console.log('[Key] nametag hold Y offset ' + holdOffsetY().toFixed(2))
  }
}

/** Debug text for the UI (empty when debug is off or the orb is not held). */
export function getHoldDebugText(): string {
  const pk = CONFIG.key.pickup
  if (!pk.debugCycle || !held) return ''
  if (pk.holdAnchor === 'head') {
    return 'Head axis ' + (axisIndex() + 1) + '/6 (' + HEAD_AXES[axisIndex()].name + '), dist ' + headDist().toFixed(2)
      + ' m   (2 = next axis, Shift+2 = +5 cm, 3 = -5 cm)'
  }
  if (pk.holdAnchor !== 'nametag') return ''
  const v = holdOffsetY()
  return 'Hold Y offset: ' + (v >= 0 ? '+' : '') + v.toFixed(2) + ' m   (2 up, Shift+2 down)'
}

/**
 * Dark outline like the level tiles (Luke, Dec 17): the tiles' 'outline' mesh is an inverted hull (black 'Outline' material,
 * faces flipped) around the body. Same here: key-orb-outline.glb is a sphere with inward normals, back faces culled, black,
 * a child of the orb so it follows it held and dropped. outlineWidth is the outline thickness in metres.
 */
let outlineEnt: Entity | null = null
function addOrbOutline(): void {
  const o = CONFIG.key.outline
  if (!o.enabled || U.orb === null || U.outlineEnt !== null) return
  U.outlineEnt = engine.addEntity()
  const k = (CONFIG.key.diameter + 2 * o.width) / CONFIG.key.diameter // outline sphere GLB has diameter 1, orb local units
  Transform.create(U.outlineEnt, { parent: U.orb, scale: { x: k, y: k, z: k } })
  GltfContainer.create(U.outlineEnt, { src: o.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
}

// --- Core loop: orb in the magenta bowl drains the water (Luke, Dec 17) ---------------------------
/** World position where the orb came to rest after its last drop (null = on its spawn spot / respawned). */
let bowlHasOrb = false
/** Bowl rim radius: the bowl slopes down inside radius 6 native (~12 m); the flat rim outside it is not 'in the bowl'. */
const BOWL_RIM_NATIVE = 6
/** u is resting (not picked / carried / dropped) and visible. */
function unitResting(u: OrbUnit): boolean {
  if (u.spot === null || u.orb === null) return false
  if (u === U && (held || picking || dropping || throwing)) return false
  return orbVisible(u)
}
/**
 * Bowl drain delay (Luke, Dec 23): a dropped / thrown orb rolling inside a bowl only counted as seated once the throw physics
 * put it to sleep (speed < sleepSpeed for 0.15 s within 1.2 native of the centre, or on a flat-enough patch). The heavy orb
 * swings back and forth across the bowl for seconds before that, so the drain started late. Now an orb that is rolling on the
 * bowl surface inside the rim counts as seated as soon as it is trapped: its speed is below what it would need to climb back
 * out over the rim (energy check, with margin). A fast orb skimming across the bowl is not trapped and does not count; an
 * airborne orb (still flying / bouncing) never counts until it is rolling on the surface.
 */
function rollingTrappedInBowl(u: OrbUnit, b: PinkBowl): boolean {
  if (u !== U || !throwing || thrown === null || thrown.mode !== 'rolling') return false
  if (waterHolds.some(h => h.unit === u)) return false
  const sc = pinkScale()
  const d = Math.hypot(thrown.x - b.x, thrown.z - b.z)
  if (d > BOWL_RIM_NATIVE * sc) return false
  if (pinkBowlAt(thrown.x, thrown.z) !== b) return false
  // Must be riding this bowl's surface (not rolling on a deck above / beside it).
  if (Math.abs(bowlSurfaceY(b, thrown.x, thrown.z) - thrown.deckY) > 0.3) return false
  const rise = Math.max(0, b.top - bowlSurfaceY(b, thrown.x, thrown.z)) * BOWL_CAPTURE_MARGIN
  const gEff = CONFIG.key.throw.gravity * CONFIG.key.roll.slopeGravityMult
  const escapeSpeed = Math.sqrt(2 * gEff * rise)
  return Math.hypot(thrown.vx, thrown.vz) < Math.max(BOWL_CAPTURE_MIN_SPEED, escapeSpeed)
}
/** Extra climb (fraction of the height to the rim) required before an orb counts as able to leave the bowl. */
const BOWL_CAPTURE_MARGIN = 1.15
/** Floor for the capture speed (m/s) near the rim, where the height to the rim is ~0. */
const BOWL_CAPTURE_MIN_SPEED = 0.6
function inBowl(u: OrbUnit, b: PinkBowl | null): boolean {
  if (b === null) return false
  if (!unitResting(u)) return rollingTrappedInBowl(u, b)
  const p = u.restPos ?? u.spot!
  return Math.hypot(p.x - b.x, p.z - b.z) <= BOWL_RIM_NATIVE * pinkScale()
}
/** The magenta orb resting in the magenta bowl. */
function orbRestingInBowl(): boolean {
  return magentaBowl !== null && inBowl(magentaU, magentaBowl)
}
/** An orb resting inside its own bowl: magenta orb in the magenta bowl, yellow orb in the active yellow bowl, green orb in the
 *  active green bowl. */
function restingInOwnBowl(u: OrbUnit): boolean {
  return u.id === 'green' ? inBowl(u, greenBowl) : u.id === 'yellow' ? inBowl(u, yellowBowl) : inBowl(u, magentaBowl)
}
/** LAB-75 prototype: any orb can sit in any key bowl (top / yellow / green). The key bowl an orb rests in, or null. */
function bowlHolding(u: OrbUnit): PinkBowl | null {
  for (const b of [magentaBowl, blueBowl, yellowBowl, greenBowl, ...extraBowls]) if (b !== null && inBowl(u, b)) return b
  return null
}
/** This key bowl holds its matching orb. A wrong orb can still sit here, but it does not drain the water. */
function bowlOccupied(b: PinkBowl | null): boolean {
  if (b === null) return false
  let owner: OrbId | undefined = b.orbId
  if (b === magentaBowl) owner = 'magenta'
  else if (b === blueBowl) owner = 'blue' // The current Layer 2 yellow pair retains the internal id 'blue'.
  else if (b === yellowBowl) owner = 'yellow'
  else if (b === greenBowl) owner = 'green'
  return owner !== undefined && ALL_UNITS().some(u => u.id === owner && inBowl(u, b))
}
/** Drain stage = per-orb volume (Luke, Dec 18): the number of orbs seated in their own bowls, 0..3, in any combination.
 *  Each seated orb drains its own share: magenta (bowlHasOrb) 1, yellow in the yellow bowl 1 (CONFIG.key.layer2.drainOnSeat),
 *  green in the green bowl 1 (CONFIG.key.layer3.drainOnSeat). 1 seated = down drainLevels (Layer 2 water), 2 seated = down
 *  2 x drainLevels (Layer 3 water), 3 seated = Layer 4 water (CONFIG.water.y). Lifting one orb always refills exactly one
 *  share, even an upper orb while lower ones stay seated (e.g. 3 -> 2 when magenta is lifted with yellow + green seated). */
function applyDrainStage(): void {
  if (prototypeAlwaysActive) { applyPrototypeDrainStage(); return }
  const magentaSeated = bowlHasOrb
  const yellowSeated = CONFIG.key.layer2.drainOnSeat && l2Active && yellowBowl !== null && restingInOwnBowl(yellowU)
  const greenSeated = CONFIG.key.layer3.drainOnSeat && l3Active && greenBowl !== null && restingInOwnBowl(greenU)
  const stage = (magentaSeated ? 1 : 0) + (yellowSeated ? 1 : 0) + (greenSeated ? 1 : 0)
  if (stage !== drainStageLogged) {
    drainStageLogged = stage
    const names = [magentaSeated ? 'magenta' : '', yellowSeated ? 'yellow' : '', greenSeated ? 'green' : ''].filter(n => n !== '')
    console.log('[Drain] stage -> ' + stage + ' (' + stage + ' orb' + (stage === 1 ? '' : 's') + ' seated'
      + (names.length ? ': ' + names.join(' + ') : '') + '; ' + (stage >= 3 ? 'Layer 4' : 'Layer ' + (stage + 1)) + ' water)')
  }
  setWaterDrainStage(stage)
}
let drainStageLogged = 0

/** Drain stage = number of key bowls holding their matching orb. Shared by the prebuilt and live paths. */
let protoStageLogged = -1
// TEMP debug drain: toggle between the bottom and the stage for the orbs currently seated.
export function toggleDebugDrain(): void {
  if (!TEMP_DEBUG_DRAIN_BUTTON) return
  if (!isDebugDrainActive()) {
    startDebugDrain()
    return
  }
  let stage: number
  if (prototypeAlwaysActive) {
    stage = [magentaBowl, blueBowl, yellowBowl, greenBowl, ...extraBowls].filter(b => bowlOccupied(b)).length
  } else {
    stage = (bowlHasOrb ? 1 : 0)
      + (CONFIG.key.layer2.drainOnSeat && l2Active && yellowBowl !== null && restingInOwnBowl(yellowU) ? 1 : 0)
      + (CONFIG.key.layer3.drainOnSeat && l3Active && greenBowl !== null && restingInOwnBowl(greenU) ? 1 : 0)
  }
  restoreFromDebugDrain(stage)
}

function applyPrototypeDrainStage(): void {
  const occ = [magentaBowl, blueBowl, yellowBowl, greenBowl, ...extraBowls].filter(b => bowlOccupied(b))
  const stage = occ.length
  if (stage !== protoStageLogged) {
    protoStageLogged = stage
    console.log('[Drain] prototype stage -> ' + stage + ' (' + stage + ' bowl' + (stage === 1 ? '' : 's') + ' occupied)')
  }
  setWaterDrainStage(stage)
}

/** Every frame: drained while the orb rests in the magenta bowl; refilling as soon as it is picked up or leaves. */
function updateBowlDrain(): void {
  const inside = orbRestingInBowl()
  if (inside !== bowlHasOrb) {
    bowlHasOrb = inside
    console.log('[Drain] orb ' + (inside ? 'resting in' : 'no longer in') + ' the magenta bowl')
  }
  applyDrainStage()
  // Beacon off while an orb sits in a bowl, back on once it is out (and not carried).
  const unitsForSeated = prototypeAlwaysActive ? ALL_UNITS() : [magentaU]
  for (const u of unitsForSeated) {
    const sNow = prototypeAlwaysActive ? bowlHolding(u) !== null : restingInOwnBowl(u)
    if (sNow !== u.seated) {
      u.seated = sNow
      if (sNow) hideBeacon(u)
      else if (!(u === U && (held || picking || dropping) && !CONFIG.key.pickup.beaconWhileHeld)) showBeacon(u)
    }
  }
  // A resting orb on a deck that the rising water covers goes back to a spot above the water.
  const m = magentaU
  const rp = m.restPos ?? m.spot
  const mBusy = m === U && (held || picking || dropping)
  // Safety net: a resting orb outside any bowl (not carried / dropped / thrown) always has its beacon, even if some path
  // hid it without changing its seated state (e.g. taken out of a bowl and dropped outside).
  for (const u of ALL_UNITS()) {
    if (u.orb === null || u.spot === null || u.seated || u.beaconShown || !orbVisible(u)) continue
    if (u === U && (held || picking || dropping || throwing)) continue
    showBeacon(u)
  }
  if (!prototypeAlwaysActive && !inside && m.orb !== null && m.spot !== null && rp !== null && !mBusy && rp.y < getWaterLevel() + 0.05    && orbVisible(m) && m.homeSpot !== null && (m.spot.x !== m.homeSpot.x || m.spot.z !== m.homeSpot.z)) {
    const back = m.homeSpot
    m.restPos = null
    const prev = U
    U = m
    placeAtSpot(back)
    U = prev
    console.log('[Key] rising water covered the resting orb: back at (' + back.x.toFixed(2) + ', ' + back.z.toFixed(2) + ')')
  }
}

export interface OrbUnitSnapshot {
  id: OrbId
  spot: KeySpot | null
  restPos: { x: number; y: number; z: number } | null
  lastValidSpot: KeySpot | null
  seated: boolean
}

export interface KeyOrbSnapshot {
  units: OrbUnitSnapshot[]
  bowlHasOrb: boolean
}

/** Snapshot every active orb's position and seated state for ToggleState swapping (releases any carried orb first). */
export function snapshotKeyOrbs(): KeyOrbSnapshot {
  releaseKey()
  const units: OrbUnitSnapshot[] = ALL_UNITS().map(u => ({
    id: u.id,
    spot: u.spot ? { ...u.spot } : null,
    restPos: u.restPos ? { ...u.restPos } : null,
    lastValidSpot: u.lastValidSpot ? { ...u.lastValidSpot } : null,
    seated: u.seated,
  }))
  return { units, bowlHasOrb }
}

/** Fallback when C loops back to A and A has no saved state: seat every orb in its own bowl. */
export function seatAllPrototypeOrbs(): void {
  const pairs: [OrbUnit, PinkBowl | null][] = [
    [magentaU, magentaBowl],
    [blueU, blueBowl],
    [yellowU, yellowBowl],
    [greenU, greenBowl],
  ]
  for (const b of extraBowls) {
    const u = extraUnits.find(x => x.id === b.orbId)
    if (u) pairs.push([u, b])
  }
  for (const [u, b] of pairs) {
    if (!b || u.orb === null || !u.spot) continue
    const y = bowlSurfaceY(b, b.x, b.z) + orbOuterRadius()
    const prev = U
    U = u
    placeAtSpot({ ...u.spot, x: b.x, y, z: b.z, deck: b.top })
    U = prev
    u.restPos = { x: b.x, y, z: b.z }
    const t = Transform.getMutableOrNull(u.orb)
    if (t) t.position = { x: b.x, y, z: b.z }
    u.seated = true
    hideBeacon(u)
  }
  bowlHasOrb = orbRestingInBowl()
  protoStageLogged = -1
  U = magentaU
}

export function isHoldingKey(): boolean { return held || mazeState.carrying }
/** Picking up or holding the orb (carry emotes active). Used by swim.ts so the carry emote wins over the swim emotes. */
export function isCarryingKey(): boolean { return picking || held || mazeState.carrying }

/**
 * Drowning (drown.tsx, Luke Dec 17): drop the orb where the player is before the respawn teleport, so it is not carried
 * back to spawn. Held: normal drop without sound; over water it falls to the water and respawns at its last valid deck spot.
 * Mid-pickup: cancel and put it back on its spot. Clears hold state, emote and the carry input lock like a normal drop.
 */
export function dropKeyOnDrown(): void {
  cancelKeyCharge()
  if (U.orb === null || U.spot === null) return
  if (held) { console.log('[Key] drowned while carrying: auto drop'); startDrop(true); return }
  if (picking) {
    picking = false; held = true // mid jump-to-hands pickup: finish into the carry state, then drop like a carried orb
    console.log('[Key] drowned during jump-to-hands pickup: auto drop')
    startDrop(true)
  }
}

export function clearKeyOrb(): void {
  courtFloors = []
  prototypeAlwaysActive = false
  releaseKey()
  U = magentaU
  bowlHasOrb = false
  magentaU.restPos = null
  magentaU.seated = false
  magentaBowl = null
  resetLayer3()
  resetLayer2()
  blueBowl = null
  hideUnit(blueU)
  blueU.spot = null; blueU.homeSpot = null; blueU.restPos = null
  if (U === blueU) U = magentaU
  extraBowls = []
  for (const eu of extraUnits) {
    hideUnit(eu)
    eu.spot = null; eu.homeSpot = null; eu.restPos = null
    if (U === eu) U = magentaU
  }
  clearOrbLevelMemory()
  setWaterDrained(false)
  if (magentaU.orb !== null) { U = magentaU; setSolid(false) }
  if (magentaU.orb !== null) Transform.getMutable(magentaU.orb).scale = { x: 0, y: 0, z: 0 }
  hideBeacon(magentaU)
}

/** Pick and draw the key orb for this level. Logs "[Key] seed N at (x,y,z) tile ... deck ...". */
export function placeKeyOrb(tiles: Placed[], seed: number): KeySpot | null {
  prototypeAlwaysActive = false
  const cfg = CONFIG.key
  if (!cfg.enabled) { clearKeyOrb(); return null }
  try {
    const t0 = Date.now()
    const s = pickKeySpot(tiles, seed, cfg)
    if (!s) { clearKeyOrb(); console.log('[Key] seed ' + seed + ': no flat tile above the water'); return null }
    releaseKey()
    U = magentaU
    resetLayer3()
    resetLayer2()
    if (U.orb === null) {
      U.orb = engine.addEntity()
      Transform.create(U.orb, {})
      MeshRenderer.setSphere(U.orb)
      addOrbOutline()
    }
    U.spot = s
    U.homeSpot = { ...s }
    U.restPos = null
    U.seated = false
    levelTiles = tiles
  solidMeshes = withInfillMeshes(tiles)
    loadPinkBowls(tiles, seed)
    setupLayer2(tiles, seed)
    setupLayer3(tiles, seed)
    setSolid(true)
    const c = cfg.color
    Material.setPbrMaterial(U.orb, {
      albedoColor: Color4.create(c[0], c[1], c[2], 1),
      emissiveColor: Color3.create(c[0], c[1], c[2]),
      emissiveIntensity: cfg.glow,
      roughness: 1,
      metallic: 0,
      specularIntensity: 0,
      reflectivityColor: Color3.Black(),
    })
    const tr = Transform.getMutable(U.orb)
    tr.position = { x: s.x, y: s.y, z: s.z }
    tr.scale = { x: cfg.diameter, y: cfg.diameter, z: cfg.diameter }

    // Beacon (bluish copy of the Pixelwars star beacon), standing on the deck at the orb.
    U.clock = 0
    if (cfg.beacon.enabled) {
      if (U.beaconRoot === null) {
        U.beaconRoot = engine.addEntity()
        Transform.create(U.beaconRoot, {})
      }
      // Tall beacon: its top reaches CONFIG.key.beacon.topY whatever the deck height.
      U.beaconH = Math.max(1, b0Top(cfg) - s.deck - cfg.beacon.baseY)
      Transform.getMutable(U.beaconRoot).position = { x: s.x, y: s.deck, z: s.z }
      for (const e of [U.beaconInner, U.beaconOuter]) if (e !== null) {
        const bt = Transform.getMutable(e)
        bt.position.y = cfg.beacon.baseY + U.beaconH / 2
        bt.scale.y = U.beaconH
      }
      if (U.beaconInner === null) U.beaconInner = makeBeacon(true)
      if (U.beaconOuter === null) U.beaconOuter = makeBeacon(false)
      U.beaconShown = true
    } else hideBeacon()

    if (!systemOn) { engine.addSystem(keySystem, undefined, 'key-orb'); systemOn = true }
    const p = s.tile
    console.log('[Key] seed ' + seed + ' at (' + s.x.toFixed(1) + ', ' + s.y.toFixed(2) + ', ' + s.z.toFixed(1) + ') tile #' + s.index + ' ' + p.type
      + (p.lat ? ' (shifted)' : '') + ' cell ' + p.x + ',' + p.z + ' deck ' + s.deck.toFixed(2) + ' | water ' + s.water.toFixed(2)
      + ' | beacon top ' + (cfg.beacon.enabled ? cfg.beacon.topY.toFixed(1) + ' (h ' + U.beaconH.toFixed(1) + ')' : 'off') + ' | ' + s.candidates + ' candidate tiles | ' + (Date.now() - t0) + ' ms')
    return s
  } catch (e) {
    console.error('[Key] failed:', e)
    clearKeyOrb()
    return null
  }
}
// --- Layer 2: yellow bowl, yellow orb, yellow beacon (Luke, Dec 17) --------------------------------------
// Before the water drains, the Layer 2 pink zone is a flat tile and there is no yellow orb. Once the magenta orb rests in
// the magenta bowl and the draining water has dropped to the Layer 2 bowl top, the zone becomes the yellow bowl and the
// yellow orb (yellow beacon) appears on a dry Layer 2 tile. Layer 2 is deactivated again only once the refilling water rises
// back above the yellow bowl top (per-orb volume: lifting the magenta orb while the yellow orb is seated leaves it active). The yellow orb in the yellow bowl only seats (beacon off);
// it does not drain further (CONFIG.key.layer2.drainOnSeat, default false).
let l2Zone: LevelVoid | null = null
let l2Spot: KeySpot | null = null
let l2Active = false
/** Layer 2 bowl top (world m), for the activation / deactivation water thresholds. */
let l2Top = 0

const lvlOfY = (y: number) => Math.round((y + STACK_DROP - MIN_Y) / STEP)
const isRampTile = (p: Placed) => p.type === 'ramp' && !p.kind

function armsOfTile(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s]] }
  return [...new Set<Dir>([...openingsAt(p.type, p.r), ...(p.extra ?? [])])]
}
const SIDE_HALVES: Array<[number, number, Dir][]> = [[[-1, -1, 0], [-1, 0, 2]], [[0, -1, 0], [0, 0, 2]], [[-1, -1, 1], [0, -1, 3]], [[-1, 0, 1], [0, 0, 3]]]

/** Same-level flat neighbours of a pink zone: of the four tiles around the hole, flat tiles whose deck top is the zone top
 *  and that reach the hole with an arm (same rule as CONFIG.pinkzone.minSameLevelNeighbors in voids.ts). 0..4. */
export function sameLevelFlatNeighbors(tiles: Placed[], v: { corner: { lat: 0 | 1; a: number; b: number }; walkTopY: number }): number {
  const lat = v.corner.lat
  const m = new Map<string, Placed>()
  for (const p of tiles) if ((p.lat ? 1 : 0) === lat) m.set(p.x + ',' + p.z, p)
  let n = 0
  for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    const p = m.get((v.corner.a + ox) + ',' + (v.corner.b + oz))
    if (!p) continue
    if (isRampTile(p) || Math.abs(p.y + DECK_TOP - v.walkTopY) > 0.05) continue
    let reaches = false
    for (const halves of SIDE_HALVES) for (const [hx, hz, d] of halves) if (hx === ox && hz === oz && armsOfTile(p).includes(d)) reaches = true
    if (reaches) n++
  }
  return n
}

export interface Layer2Plan {
  zone: LevelVoid | null
  neighbors: number
  spot: KeySpot | null
  /** Water height after the magenta drain (Layer 2 water). */
  drainedWater: number
  note: string
}

/**
 * Pick the Layer 2 yellow bowl and the yellow orb spot for this level (pure, seeded).
 * Bowl: among the level's pink zones (voidMarkers draws exactly these) below the Layer 1 bowl, above the Layer 2 water
 * (bowl floor dry), and not below the Layer 2 band by more than one deck level. The pink-zone level 1 pick wins when it
 * qualifies; otherwise the next qualifying pick down. Ties: most same-level flat neighbours (4 before 3), then quality.
 * Spot: flat tile on the bowl's deck level (else within the Layer 2 band), dry at Layer 2 water, walk-connected to a tile
 * framing the bowl, not in / next to a pink zone, not the magenta orb spot; nearest to the bowl.
 */
export function planLayer2(tiles: Placed[], seed: number): Layer2Plan {
  const swAll = drainStageWaters(tiles)
  const drainedWater = swAll[1]
  const out: Layer2Plan = { zone: null, neighbors: 0, spot: null, drainedWater, note: '' }
  if (!CONFIG.key.layer2.enabled || !CONFIG.voids.enabled || !CONFIG.voids.perLevel || !tiles.length) { out.note = 'disabled'; return out }
  const picks = findLevelVoids(tiles, seed).picks
  const l1 = featuredPinkZone(picks) ?? (picks.length ? picks.reduce((a, b) => (b.walkTopY > a.walkTopY ? b : a), picks[0]) : null)
  if (!l1) { out.note = 'no Layer 1 pink zone'; return out }
  const top = topDeckLevel(tiles)
  const band = CONFIG.voids.levelBands[1] ?? [2, 3]
  const bandLo = top - Math.max(band[0], band[1])
  const floorDrop = 0.75 * pinkScale()
  const cands = picks.filter(v => v !== l1 && v.level > 0
    && v.walkTopY < l1.walkTopY - STEP / 2
    && v.walkTopY < swAll[0] // LAB-71: submerged at the start (stage 0), uncovered by the magenta drain
    && v.walkTopY - floorDrop > drainedWater + ORB_WAVE_CREST
    && lvlOfY(v.walkTopY - DECK_TOP) >= bandLo - 1
    && lvlOfY(v.walkTopY - DECK_TOP) <= top - Math.max(band[0], band[1]) + 1)
  if (!cands.length) { out.note = 'no Layer 2 pink zone below Layer 1 and above the drained water'; return out }
  const nb = new Map<LevelVoid, number>()
  for (const v of cands) nb.set(v, sameLevelFlatNeighbors(tiles, v))
  const l2pick = cands.find(v => v.level === 1)
  let pool = l2pick ? [l2pick] : cands.filter(v => v.level === Math.min(...cands.map(c => c.level)))
  pool = [...pool].sort((a, b) => (nb.get(b)! - nb.get(a)!) || (b.quality - a.quality))
  const zone = pool[0]
  out.zone = zone
  out.neighbors = nb.get(zone)!
  out.spot = pickLayer2OrbSpot(tiles, seed, zone, picks, drainedWater, bandLo, top - Math.min(band[0], band[1]))
  out.note = out.spot ? '' : 'no dry reachable Layer 2 tile for the yellow orb'
  return out
}

/** Wave crest height (m) above the mean water surface; a deck must be above water + this to count as dry (LAB-71). */
const ORB_WAVE_CREST = 0.1

function getBaseWaterLevelSafe(tiles: Placed[]): number {
  // At placement time the live base level is this seed's level; headless callers get the computed one.
  try { const w = layerWaterLevel(tiles).y; return w } catch { return CONFIG.water.y }
}

function pickLayer2OrbSpot(tiles: Placed[], seed: number, zone: LevelVoid, picks: LevelVoid[], drainedWater: number, bandLo: number, bandHi: number): KeySpot | null {
  const cfg = CONFIG.key
  const zoneLvl = lvlOfY(zone.walkTopY - DECK_TOP)
  const pinks = picks.map(v => ({ x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z }))
  const magenta = magentaU.homeSpot
  const adj = walkAdjacency(tiles)
  // Flood from the tiles framing the bowl, over dry tiles only.
  const half = BOWL_HALF_NATIVE * pinkScale() + HALF
  const seen = new Set<Placed>()
  const stack: Placed[] = []
  for (const p of tiles) {
    const c = centreOf(p)
    if (Math.abs(c.x - zone.center.x) <= half + HALF && Math.abs(c.z - zone.center.z) <= half + HALF && Math.abs(p.y + DECK_TOP - zone.walkTopY) < STEP * 0.5 + 0.1) { seen.add(p); stack.push(p) }
  }
  while (stack.length) {
    const c = stack.pop()!
    for (const n of adj.get(c) ?? []) {
      if (seen.has(n)) continue
      if (n.y + DECK_TOP <= drainedWater + 0.05) continue
      seen.add(n); stack.push(n)
    }
  }
  const stage0 = drainStageWaters(tiles)[0]
  const ok = (p: Placed, sameLevel: boolean, allowNextTo = false) => {
    if (!isFlat(p)) return false
    const deck = p.y + DECK_TOP
    if (deck <= drainedWater + ORB_WAVE_CREST) return false
    if (deck >= stage0) return false // LAB-71: the yellow orb must be underwater at the start (stage 0)
    const l = lvlOfY(p.y)
    if (sameLevel ? l !== zoneLvl : (l < bandLo - 1 || l > bandHi)) return false
    if (!seen.has(p)) return false
    const c = centreOf(p)
    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + (allowNextTo ? 0 : HALF) && Math.abs(c.z - b.z) < b.sz / 2 + (allowNextTo ? 0 : HALF))) return false
    if (magenta && Math.hypot(c.x - magenta.x, c.z - magenta.z) < CELL) return false
    return true
  }
  let list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, true))
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false))
  // Fallback: the tiles framing the bowl are reachable and dry, but count as "next to" a pink zone; allow them (never inside a pink zone).
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false, true))
  if (!list.length) return null
  // Nearest to the bowl (seeded tie-break).
  const rand = rng((seed * 2654435761) ^ 0x59454c32)
  const jitter = list.map(() => rand())
  let best = 0, bestD = Infinity
  list.forEach((c, k) => {
    const cc = centreOf(c.p)
    const d = Math.hypot(cc.x - zone.center.x, cc.z - zone.center.z) + jitter[k] * 0.01
    if (d < bestD) { bestD = d; best = k }
  })
  const { p, i } = list[best]
  const c = centreOf(p), deck = p.y + DECK_TOP
  return { tile: p, index: i, x: c.x, y: deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover, z: c.z, deck, water: drainedWater, candidates: list.length }
}

function setupLayer2(tiles: Placed[], seed: number): void {
  l2Zone = null; l2Spot = null; l2Active = false
  try {
    const plan = planLayer2(tiles, seed)
    l2Zone = plan.zone
    l2Spot = plan.spot
    if (plan.zone) l2Top = plan.zone.walkTopY
    console.log('[Layer2] seed ' + seed + ': yellow bowl ' + (plan.zone ? 'pink-zone level ' + plan.zone.level + ' at (' + plan.zone.center.x.toFixed(1) + ', ' + plan.zone.walkTopY.toFixed(2) + ', ' + plan.zone.center.z.toFixed(1) + '), ' + plan.neighbors + ' same-level flat neighbours' : 'none')
      + ' | yellow orb ' + (plan.spot ? '(' + plan.spot.x.toFixed(1) + ', ' + plan.spot.deck.toFixed(2) + ', ' + plan.spot.z.toFixed(1) + '), ' + plan.spot.candidates + ' candidates' : 'none')
      + ' | drained water ' + plan.drainedWater.toFixed(2) + (plan.note ? ' | ' + plan.note : ''))
  } catch (err) { console.log('[Layer2] plan failed:', err) }
}

function hideUnit(u: OrbUnit): void {
  if (u.orb !== null) {
    if (MeshCollider.getOrNull(u.orb)) MeshCollider.deleteFrom(u.orb)
    Transform.getMutable(u.orb).scale = { x: 0, y: 0, z: 0 }
  }
  hideBeacon(u)
  u.seated = false
}

function resetLayer2(): void {
  // If the yellow orb was being carried / dropped, releaseKey() already ran.
  l2Active = false
  yellowBowl = null
  l2Zone = null
  l2Spot = null
  hideUnit(yellowU)
  yellowU.spot = null
  yellowU.homeSpot = null
  yellowU.restPos = null
  setLayer2Yellow(null, false)
  if (U === yellowU) U = magentaU
}

function applyOrbMaterial(u: OrbUnit): void {
  if (u.orb === null) return
  const c = u.color()
  Material.setPbrMaterial(u.orb, {
    albedoColor: Color4.create(c[0], c[1], c[2], 1),
    emissiveColor: Color3.create(c[0], c[1], c[2]),
    emissiveIntensity: CONFIG.key.glow,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    reflectivityColor: Color3.Black(),
  })
}

function makeBeaconFor(u: OrbUnit, s: KeySpot): void {
  const cfg = CONFIG.key
  if (!cfg.beacon.enabled) { hideBeacon(u); return }
  if (u.beaconRoot === null) {
    u.beaconRoot = engine.addEntity()
    Transform.create(u.beaconRoot, {})
  }
  u.beaconH = Math.max(1, b0Top(cfg) - s.deck - cfg.beacon.baseY)
  Transform.getMutable(u.beaconRoot).position = { x: s.x, y: s.deck, z: s.z }
  for (const e of [u.beaconInner, u.beaconOuter]) if (e !== null) {
    const bt = Transform.getMutable(e)
    bt.position.y = cfg.beacon.baseY + u.beaconH / 2
    bt.scale.y = u.beaconH
  }
  if (u.beaconInner === null) u.beaconInner = makeBeacon(true, u)
  if (u.beaconOuter === null) u.beaconOuter = makeBeacon(false, u)
  u.beaconShown = true
  u.clock = 0
}

function activateLayer2(): void {
  if (!l2Zone || l2Active) return
  l2Active = true
  yellowBowl = { x: l2Zone.center.x, z: l2Zone.center.z, top: l2Zone.walkTopY }
  setLayer2Yellow({ x: l2Zone.center.x, z: l2Zone.center.z }, true)
  if (l2Spot) {
    const u = yellowU
    if (u.orb === null) {
      u.orb = engine.addEntity()
      Transform.create(u.orb, {})
      MeshRenderer.setSphere(u.orb)
    }
    // hideUnit() scales the orb to 0 on reset / deactivate; restore its size on every activation (else invisible + not pickable).
    Transform.getMutable(u.orb).scale = { x: CONFIG.key.diameter, y: CONFIG.key.diameter, z: CONFIG.key.diameter }
    if (u.outlineEnt === null) { const prev = U; U = u; addOrbOutline(); U = prev }
    applyOrbMaterial(u)
    u.homeSpot = { ...l2Spot }
    u.restPos = null
    u.seated = false
    const prev = U
    U = u
    placeAtSpot(l2Spot)
    U = prev
    makeBeaconFor(u, l2Spot)
  }
  console.log('[Layer2] water down to Layer 2 (y ' + getWaterLevel().toFixed(2) + '): yellow bowl active at (' + l2Zone.center.x.toFixed(1) + ', ' + l2Zone.center.z.toFixed(1) + ')'
    + (l2Spot ? ', yellow orb at (' + l2Spot.x.toFixed(1) + ', ' + l2Spot.deck.toFixed(2) + ', ' + l2Spot.z.toFixed(1) + ')' : ', no yellow orb spot'))
}

function deactivateLayer2(): void {
  if (!l2Active) return
  l2Active = false
  yellowBowl = null
  setLayer2Yellow(l2Zone ? { x: l2Zone.center.x, z: l2Zone.center.z } : null, false)
  const busy = U === yellowU && (held || picking || dropping)
  if (!busy) {
    hideUnit(yellowU)
    yellowU.restPos = null
    if (l2Spot) yellowU.spot = { ...l2Spot }
  }
  console.log('[Layer2] water back above Layer 2: yellow bowl inactive' + (busy ? ' (yellow orb still carried, hidden when put down)' : ', yellow orb and beacon hidden'))
}

function updateLayer2(_dt: number): void {
  if (!CONFIG.key.layer2.enabled || !l2Zone) return
  if (prototypeAlwaysActive) { if (!l2Active) activateLayer2(); return }
  const w = getWaterLevel()
  // Per-orb volume: Layer 2 stays active while the water is below the yellow bowl top, whichever orbs are seated, and a
  // yellow orb seated in its bowl keeps it active. It only deactivates once the refilling water is back above the bowl top.
  const yellowSeatedNow = l2Active && yellowBowl !== null && restingInOwnBowl(yellowU)
  if (!l2Active && bowlHasOrb && w <= l2Top + 0.05) activateLayer2()
  else if (l2Active && !yellowSeatedNow && w >= l2Top + 0.05) deactivateLayer2()
  else if (l2Active && !yellowSeatedNow && w >= getBaseWaterLevel() - 0.01) deactivateLayer2()
  const u = yellowU
  if (!l2Active) {
    // Carried yellow orb after deactivation: hide it once it is no longer picked / carried / dropped.
    if (u.orb !== null && orbVisible(u) && !(U === u && (held || picking || dropping))) { hideUnit(u); u.restPos = null }
    return
  }
  // Yellow beacon off while seated in the yellow bowl, on again once it is out.
  const seated = prototypeAlwaysActive ? bowlHolding(u) !== null : restingInOwnBowl(u)
  if (seated !== u.seated) {
    u.seated = seated
    if (seated) hideBeacon(u)
    else if (!(U === u && (held || picking || dropping) && !CONFIG.key.pickup.beaconWhileHeld)) showBeacon(u)
    console.log('[Layer2] yellow orb ' + (seated ? 'resting in' : 'no longer in') + ' the yellow bowl')
  }
  // Rising water covering the resting yellow orb: back to its spawn spot.
  const rp = u.restPos ?? u.spot
  const busy = U === u && (held || picking || dropping)
  if (!prototypeAlwaysActive && !seated && rp !== null && u.spot !== null && !busy && orbVisible(u) && rp.y < w + 0.05 && u.homeSpot !== null) {
    const prev = U
    U = u
    u.restPos = null
    placeAtSpot(u.homeSpot)
    U = prev
  }
  if (CONFIG.key.layer2.drainOnSeat) applyDrainStage()
}

/** Which orb is currently carried / picked up ('magenta' | 'yellow' | 'green'), or null when none is held. Used by the hotbar
 *  to show the matching orb icon. */
export function getHeldKeyColor(): OrbId | null {
  if (mazeState.carrying) return mazeState.orb
  if (!(held || picking)) return null
  return U.id
}
/** True while the Layer 2 yellow bowl / orb are active. */
export function isLayer2Active(): boolean { return l2Active }


// --- Layer 3: green bowl, green orb, green beacon (Luke, Dec 17) -----------------------------------------
// Mirrors Layer 2. Before the 2nd drain, the Layer 3 pink zone is a flat tile and there is no green orb. Once the yellow orb
// rests in the yellow bowl (magenta still seated) and the draining water has dropped to the Layer 3 bowl top, the zone becomes
// the green bowl and the green orb (green beacon) appears on a dry Layer 3 tile. Picking the green orb up refills to Layer 3
// water but keeps Layer 3 active. Per-orb volume: Layer 3 stays active while 2+ orbs (any of magenta / yellow / green) are
// seated or the green orb is seated; otherwise it is deactivated once the refilling water rises back above the green bowl top. The green orb in the green bowl drains a 3rd time
// (CONFIG.key.layer3.drainOnSeat) to the Layer 4 water.
let l3Zone: LevelVoid | null = null
let l3Spot: KeySpot | null = null
let l3Active = false
/** Layer 3 bowl top (world m), for the activation / deactivation water thresholds. */
let l3Top = 0

export interface Layer3Plan {
  zone: LevelVoid | null
  neighbors: number
  spot: KeySpot | null
  /** Water height after the magenta + yellow drains (Layer 3 water). */
  drainedWater: number
  note: string
}

/**
 * Pick the Layer 3 green bowl and the green orb spot for this level (pure, seeded). Needs a Layer 2 plan with bowl + spot.
 * Bowl: among the level's pink zones below the Layer 2 bowl, not the Layer 1 or Layer 2 bowl, above the Layer 3 water (bowl
 * floor dry), and inside the Layer 3 band (not widened up into the Layer 2 band: a level 2 pick relaxed up to L6 is not a
 * Layer 3 bowl). The pink-zone level 2 pick wins when it qualifies; otherwise the next qualifying pick down. Ties: most
 * same-level flat neighbours, then quality.
 * Spot: flat tile on the bowl's deck level (else within the Layer 3 band and below it), dry at Layer 3 water, walk-connected to
 * a tile framing the bowl, not in / next to a pink zone, not the magenta or yellow orb spot; nearest to the bowl.
 */
export function planLayer3(tiles: Placed[], seed: number, l2: Layer2Plan = planLayer2(tiles, seed)): Layer3Plan {
  const swAll = drainStageWaters(tiles)
  const drainedWater = swAll[2]
  const out: Layer3Plan = { zone: null, neighbors: 0, spot: null, drainedWater, note: '' }
  if (!CONFIG.key.layer3.enabled || !CONFIG.key.layer2.enabled || !CONFIG.voids.enabled || !CONFIG.voids.perLevel || !tiles.length) { out.note = 'disabled'; return out }
  if (!l2.zone || !l2.spot) { out.note = 'no Layer 2 bowl / yellow orb'; return out }
  const picks = findLevelVoids(tiles, seed).picks
  const l1 = featuredPinkZone(picks) ?? (picks.length ? picks.reduce((a, b) => (b.walkTopY > a.walkTopY ? b : a), picks[0]) : null)
  const l2z = l2.zone
  const top = topDeckLevel(tiles)
  const band = CONFIG.voids.levelBands[2] ?? [4, 5]
  const bandLo = top - Math.max(band[0], band[1])
  const floorDrop = 0.75 * pinkScale()
  const cands = picks.filter(v => v !== l1 && v !== l2z && v.level > 1
    && v.walkTopY < l2z.walkTopY - STEP / 2
    && v.walkTopY < swAll[1] // LAB-71: still submerged after the magenta drain (stage 1), uncovered by the yellow drain
    && v.walkTopY - floorDrop > drainedWater + ORB_WAVE_CREST
    && lvlOfY(v.walkTopY - DECK_TOP) <= top - Math.max(band[0], band[1]) + 1)
  if (!cands.length) { out.note = 'no Layer 3 pink zone below Layer 2 and above the Layer 3 water'; return out }
  const nb = new Map<LevelVoid, number>()
  for (const v of cands) nb.set(v, sameLevelFlatNeighbors(tiles, v))
  const l3pick = cands.find(v => v.level === 2)
  let pool = l3pick ? [l3pick] : cands.filter(v => v.level === Math.min(...cands.map(c => c.level)))
  pool = [...pool].sort((a, b) => (nb.get(b)! - nb.get(a)!) || (b.quality - a.quality))
  const zone = pool[0]
  out.zone = zone
  out.neighbors = nb.get(zone)!
  out.spot = pickLayer3OrbSpot(tiles, seed, zone, picks, drainedWater, bandLo, top - Math.min(band[0], band[1]), l2.spot)
  out.note = out.spot ? '' : 'no dry reachable Layer 3 tile for the green orb'
  return out
}

function pickLayer3OrbSpot(tiles: Placed[], seed: number, zone: LevelVoid, picks: LevelVoid[], drainedWater: number, bandLo: number, bandHi: number, yellow: KeySpot | null): KeySpot | null {
  const cfg = CONFIG.key
  const zoneLvl = lvlOfY(zone.walkTopY - DECK_TOP)
  const pinks = picks.map(v => ({ x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z }))
  const magenta = magentaU.homeSpot
  const adj = walkAdjacency(tiles)
  // Flood from the tiles framing the bowl, over dry tiles only.
  const half = BOWL_HALF_NATIVE * pinkScale() + HALF
  const seen = new Set<Placed>()
  const stack: Placed[] = []
  for (const p of tiles) {
    const c = centreOf(p)
    if (Math.abs(c.x - zone.center.x) <= half + HALF && Math.abs(c.z - zone.center.z) <= half + HALF && Math.abs(p.y + DECK_TOP - zone.walkTopY) < STEP * 0.5 + 0.1) { seen.add(p); stack.push(p) }
  }
  while (stack.length) {
    const c = stack.pop()!
    for (const n of adj.get(c) ?? []) {
      if (seen.has(n)) continue
      if (n.y + DECK_TOP <= drainedWater + 0.05) continue
      seen.add(n); stack.push(n)
    }
  }
  const stage1 = drainStageWaters(tiles)[1]
  const ok = (p: Placed, sameLevel: boolean, allowNextTo = false) => {
    if (!isFlat(p)) return false
    const deck = p.y + DECK_TOP
    if (deck <= drainedWater + ORB_WAVE_CREST) return false
    if (deck >= stage1) return false // LAB-71: the green orb must still be underwater after the magenta drain (stage 1)
    const l = lvlOfY(p.y)
    if (sameLevel ? l !== zoneLvl : l > bandHi) return false
    if (!seen.has(p)) return false
    const c = centreOf(p)
    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + (allowNextTo ? 0 : HALF) && Math.abs(c.z - b.z) < b.sz / 2 + (allowNextTo ? 0 : HALF))) return false
    if (magenta && Math.hypot(c.x - magenta.x, c.z - magenta.z) < CELL) return false
    if (yellow && Math.hypot(c.x - yellow.x, c.z - yellow.z) < CELL) return false
    return true
  }
  let list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, true))
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false))
  // Fallback: the tiles framing the bowl are reachable and dry, but count as "next to" a pink zone; allow them (never inside a pink zone).
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false, true))
  if (!list.length) return null
  // Nearest to the bowl (seeded tie-break).
  const rand = rng((seed * 2654435761) ^ 0x47524e33)
  const jitter = list.map(() => rand())
  let best = 0, bestD = Infinity
  list.forEach((c, k) => {
    const cc = centreOf(c.p)
    const d = Math.hypot(cc.x - zone.center.x, cc.z - zone.center.z) + jitter[k] * 0.01
    if (d < bestD) { bestD = d; best = k }
  })
  const { p, i } = list[best]
  const c = centreOf(p), deck = p.y + DECK_TOP
  return { tile: p, index: i, x: c.x, y: deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + cfg.hover, z: c.z, deck, water: drainedWater, candidates: list.length }
}

function setupLayer3(tiles: Placed[], seed: number): void {
  l3Zone = null; l3Spot = null; l3Active = false
  try {
    const plan = planLayer3(tiles, seed)
    l3Zone = plan.zone
    l3Spot = plan.spot
    if (plan.zone) l3Top = plan.zone.walkTopY
    console.log('[Layer3] seed ' + seed + ': green bowl ' + (plan.zone ? 'pink-zone level ' + plan.zone.level + ' at (' + plan.zone.center.x.toFixed(1) + ', ' + plan.zone.walkTopY.toFixed(2) + ', ' + plan.zone.center.z.toFixed(1) + '), ' + plan.neighbors + ' same-level flat neighbours' : 'none')
      + ' | green orb ' + (plan.spot ? '(' + plan.spot.x.toFixed(1) + ', ' + plan.spot.deck.toFixed(2) + ', ' + plan.spot.z.toFixed(1) + '), ' + plan.spot.candidates + ' candidates' : 'none')
      + ' | Layer 3 water ' + plan.drainedWater.toFixed(2) + (plan.note ? ' | ' + plan.note : ''))
  } catch (err) { console.log('[Layer3] plan failed:', err) }
}

function resetLayer3(): void {
  l3Active = false
  greenBowl = null
  l3Zone = null
  l3Spot = null
  hideUnit(greenU)
  greenU.spot = null
  greenU.homeSpot = null
  greenU.restPos = null
  setLayer3Green(null, false)
  if (U === greenU) U = magentaU
}

function activateLayer3(): void {
  if (!l3Zone || l3Active) return
  l3Active = true
  greenBowl = { x: l3Zone.center.x, z: l3Zone.center.z, top: l3Zone.walkTopY }
  setLayer3Green({ x: l3Zone.center.x, z: l3Zone.center.z }, true)
  if (l3Spot) {
    const u = greenU
    if (u.orb === null) {
      u.orb = engine.addEntity()
      Transform.create(u.orb, {})
      MeshRenderer.setSphere(u.orb)
    }
    // hideUnit() scales the orb to 0 on reset / deactivate; restore its size on every activation (else invisible + not pickable).
    Transform.getMutable(u.orb).scale = { x: CONFIG.key.diameter, y: CONFIG.key.diameter, z: CONFIG.key.diameter }
    if (u.outlineEnt === null) { const prev = U; U = u; addOrbOutline(); U = prev }
    applyOrbMaterial(u)
    u.homeSpot = { ...l3Spot }
    u.restPos = null
    u.seated = false
    const prev = U
    U = u
    placeAtSpot(l3Spot)
    U = prev
    makeBeaconFor(u, l3Spot)
  }
  console.log('[Layer3] water down to Layer 3 (y ' + getWaterLevel().toFixed(2) + '): green bowl active at (' + l3Zone.center.x.toFixed(1) + ', ' + l3Zone.center.z.toFixed(1) + ')'
    + (l3Spot ? ', green orb at (' + l3Spot.x.toFixed(1) + ', ' + l3Spot.deck.toFixed(2) + ', ' + l3Spot.z.toFixed(1) + ')' : ', no green orb spot'))
}

function deactivateLayer3(): void {
  if (!l3Active) return
  l3Active = false
  greenBowl = null
  setLayer3Green(l3Zone ? { x: l3Zone.center.x, z: l3Zone.center.z } : null, false)
  const busy = U === greenU && (held || picking || dropping)
  if (!busy) {
    hideUnit(greenU)
    greenU.restPos = null
    if (l3Spot) greenU.spot = { ...l3Spot }
  }
  console.log('[Layer3] water back above Layer 3: green bowl inactive' + (busy ? ' (green orb still carried, hidden when put down)' : ', green orb and beacon hidden'))
}

/** Per-orb volume: the water is drained by 2 or more orbs (any two of magenta / yellow / green seated), i.e. Layer 3 water
 *  or lower, so the Layer 3 green bowl is uncovered. Replaces the old chain test (magenta AND yellow seated). */
function layer3WaterReached(): boolean {
  return getWaterDrainStage() >= 2
}

function updateLayer3(_dt: number): void {
  if (!CONFIG.key.layer3.enabled || !l3Zone) return
  if (prototypeAlwaysActive) { if (!l3Active) activateLayer3(); return }
  const w = getWaterLevel()
  // Per-orb volume: Layer 3 activates once 2+ orbs are seated and the water has dropped to the green bowl top. It stays
  // active while 2+ orbs are seated (whichever ones) or while the green orb is seated in its bowl, and deactivates only
  // when fewer than 2 orbs are seated, the green orb is not seated, and the refilling water is back above the bowl top.
  const s2 = layer3WaterReached()
  const greenSeatedNow = l3Active && greenBowl !== null && restingInOwnBowl(greenU)
  if (!l3Active && s2 && w <= l3Top + 0.05) activateLayer3()
  else if (l3Active && !s2 && !greenSeatedNow && w >= l3Top + 0.05) deactivateLayer3()
  else if (l3Active && !s2 && !greenSeatedNow && w >= getBaseWaterLevel() - Math.max(0, CONFIG.water.drainLevels) * STEP - 0.01) deactivateLayer3()
  const u = greenU
  if (!l3Active) {
    // Carried green orb after deactivation: hide it once it is no longer picked / carried / dropped.
    if (u.orb !== null && orbVisible(u) && !(U === u && (held || picking || dropping))) { hideUnit(u); u.restPos = null }
    return
  }
  // Green beacon off while seated in the green bowl, on again once it is out.
  const seated = prototypeAlwaysActive ? bowlHolding(u) !== null : restingInOwnBowl(u)
  if (seated !== u.seated) {
    u.seated = seated
    if (seated) hideBeacon(u)
    else if (!(U === u && (held || picking || dropping) && !CONFIG.key.pickup.beaconWhileHeld)) showBeacon(u)
    console.log('[Layer3] green orb ' + (seated ? 'resting in' : 'no longer in') + ' the green bowl')
  }
  // Rising water covering the resting green orb: back to its spawn spot.
  const rp = u.restPos ?? u.spot
  const busy = U === u && (held || picking || dropping)
  if (!prototypeAlwaysActive && !seated && rp !== null && u.spot !== null && !busy && orbVisible(u) && rp.y < w + 0.05 && u.homeSpot !== null) {
    const prev = U
    U = u
    u.restPos = null
    placeAtSpot(u.homeSpot)
    U = prev
  }
  if (CONFIG.key.layer3.drainOnSeat) applyDrainStage()
}

/** True while the Layer 3 green bowl / orb are active. */
export function isLayer3Active(): boolean { return l3Active }

// ─── LAB-74 additions: prototype hooks ───
export interface PrototypeOrbLayout {
  courts?: Court[]
  magentaBowl: { x: number; z: number; top: number }
  magentaOrb: { x: number; z: number; deck: number }
  blueBowl?: { x: number; z: number; top: number }
  blueOrb?: { x: number; z: number; deck: number }
  yellowBowl?: { x: number; z: number; top: number }
  yellowOrb?: { x: number; z: number; deck: number }
  greenBowl: { x: number; z: number; top: number }
  greenOrb: { x: number; z: number; deck: number }
  extraPairs?: Array<{
    id: 'cyan' | 'yellow' | 'orange' | 'violet'
    color: [number, number, number]
    bowl: { x: number; z: number; top: number }
    orb: { x: number; z: number; deck: number }
    stageIndex: number
  }>
  stageWaters?: number[]
}
/** Hand-placed prototype (prototypeLayout.ts): yellow / green bowls + orbs stay active at every water stage, so pulling an
 *  upper orb (water rises one stage) never hides the green orb on its stranded ledge. */
let prototypeAlwaysActive = false
/** LAB-75 (Luke, Dec 18): Pixel Wars blue #6A99FC for the prototype top-level orb + beacon. */
const PW_BLUE = [106/255, 153/255, 252/255]

export function orbCenterY(deck: number): number {
  return deck - (DECK_TOP - VISIBLE_TOP) + orbOuterRadius() + CONFIG.key.hover
}

function protoSpot(x: number, z: number, deck: number, water: number): KeySpot {
  const cfg = CONFIG.key
  const tile: Placed = { type: 'cross', r: 0, x: 0, z: 0, y: deck - DECK_TOP, order: 0 }
  return { tile, index: 0, x, y: orbCenterY(deck), z, deck, water, candidates: 1 }
}

function protoZone(x: number, z: number, top: number, level: number): LevelVoid {
  return {
    center: { x, y: top, z }, size: { x: 2 * BOWL_HALF_NATIVE * pinkScale(), y: 1, z: 2 * BOWL_HALF_NATIVE * pinkScale() },
    quality: 1, kind: 'hole', reason: 'prototype', parts: { enclosure: 1, visibility: 1, size: 1, spawn: 1 },
    sides: 4, openBelow: 1, views: 0, spawnDist: 0, corner: { lat: 0, a: 0, b: 0 }, walkTopY: top, deckLevel: level,
    level, band: 'prototype', relaxed: '',
  } as unknown as LevelVoid
}

/** Places the three real orbs and registers the three real bowls at hand-picked positions (prototypeLayout.ts). */
export function placePrototypeKeyOrbs(L: PrototypeOrbLayout, tiles: Placed[], snapshot?: KeyOrbSnapshot | null): void {
  const cfg = CONFIG.key
  clearKeyOrb()
  prototypeAlwaysActive = true
  const flat = Array(13).fill(0)
  // Keep only the flat court floor tile collider (the old stepped court pedestals were removed).
  courtFloors = (L.courts ?? []).map(c => ({ x:c.x, z:c.z, top:c.top, half:22, scale:1, profile:flat }))
  releaseKey()
  U = magentaU
  resetLayer3()
  resetLayer2()
  levelTiles = [] // no tile data: drops / throws land on the real colliders found by the ground probes
  solidMeshes = withInfillMeshes(tiles) // LAB-84: but the orb still collides with the real tile collider meshes
  const sw = L.stageWaters ?? drainStageWaters(tiles)
  // Magenta
  if (magentaU.orb === null) {
    magentaU.orb = engine.addEntity()
    Transform.create(magentaU.orb, {})
    MeshRenderer.setSphere(magentaU.orb)
    const prev = U; U = magentaU; addOrbOutline(); U = prev
  }
  const ms = protoSpot(L.magentaOrb.x, L.magentaOrb.z, L.magentaOrb.deck, sw[0])
  magentaU.spot = ms
  magentaU.homeSpot = { ...ms }
  magentaU.restPos = null
  magentaU.seated = false
  bowlHasOrb = false
  magentaBowl = { ...L.magentaBowl }
  pinkBowls = [{ ...L.magentaBowl }]
  applyOrbMaterial(magentaU)
  Transform.getMutable(magentaU.orb).scale = { x: cfg.diameter, y: cfg.diameter, z: cfg.diameter }
  if (cfg.beacon.enabled && magentaU.beaconRoot === null) {
    magentaU.beaconRoot = engine.addEntity()
    Transform.create(magentaU.beaconRoot, {})
    magentaU.beaconInner = makeBeacon(true, magentaU)
    magentaU.beaconOuter = makeBeacon(false, magentaU)
  }
  U = magentaU
  placeAtSpot(ms)
  setSolid(true)
  // Blue (Layer 2 Pixel Wars blue #6A99FC orb + bowl)
  if (L.blueBowl && L.blueOrb) {
    blueBowl = { ...L.blueBowl }
    pinkBowls.push({ ...L.blueBowl })
    if (blueU.orb === null) {
      blueU.orb = engine.addEntity()
      Transform.create(blueU.orb, {})
      MeshRenderer.setSphere(blueU.orb)
      const prev = U; U = blueU; addOrbOutline(); U = prev
    }
    const bs = protoSpot(L.blueOrb.x, L.blueOrb.z, L.blueOrb.deck, sw[1] ?? sw[0])
    blueU.spot = bs
    blueU.homeSpot = { ...bs }
    blueU.restPos = null
    blueU.seated = false
    applyOrbMaterial(blueU)
    Transform.getMutable(blueU.orb).scale = { x: cfg.diameter, y: cfg.diameter, z: cfg.diameter }
    U = blueU
    placeAtSpot(bs)
    setSolid(true)
    makeBeaconFor(blueU, bs)
    U = magentaU
  }
  // Yellow (optional: omitted in 3-orb Magenta/Blue/Green prototype)
  if (L.yellowBowl && L.yellowOrb) {
    l2Zone = protoZone(L.yellowBowl.x, L.yellowBowl.z, L.yellowBowl.top, 1)
    l2Top = L.yellowBowl.top
    l2Spot = protoSpot(L.yellowOrb.x, L.yellowOrb.z, L.yellowOrb.deck, sw[1])
  }
  // Green (last orb before white: bowl on L5 island, orb on L6 ledge)
  const greenStage = Math.max(2, sw.length - 2)
  l3Zone = protoZone(L.greenBowl.x, L.greenBowl.z, L.greenBowl.top, greenStage)
  l3Top = L.greenBowl.top
  l3Spot = protoSpot(L.greenOrb.x, L.greenOrb.z, L.greenOrb.deck, sw[greenStage] ?? sw[sw.length - 1])
  if (L.extraPairs?.length) {
    for (let i = 0; i < L.extraPairs.length; i++) {
      const ep = L.extraPairs[i]
      let eu = extraUnits.find(u => u.id === ep.id)
      if (!eu) {
        eu = makeUnit(ep.id)
        extraUnits.push(eu)
      }
      eu.color = () => ep.color
      eu.beaconColor = () => ep.color
      extraBowls.push({ ...ep.bowl, orbId: ep.id })
      pinkBowls.push({ ...ep.bowl })
      if (eu.orb === null) {
        eu.orb = engine.addEntity()
        Transform.create(eu.orb, {})
        MeshRenderer.setSphere(eu.orb)
        const prev = U; U = eu; addOrbOutline(); U = prev
      }
      const es = protoSpot(ep.orb.x, ep.orb.z, ep.orb.deck, sw[ep.stageIndex] ?? sw[sw.length - 1])
      eu.spot = es
      eu.homeSpot = { ...es }
      eu.restPos = null
      eu.seated = false
      applyOrbMaterial(eu)
      Transform.getMutable(eu.orb).scale = { x: cfg.diameter, y: cfg.diameter, z: cfg.diameter }
      U = eu
      placeAtSpot(es)
      setSolid(true)
      makeBeaconFor(eu, es)
      U = magentaU
    }
  }
  if (!snapshot) setWaterDrained(false)
  if (l2Zone) activateLayer2()
  activateLayer3()
  if (snapshot) {
    for (const su of snapshot.units) {
      const u = ALL_UNITS().find(x => x.id === su.id)
      if (!u || u.orb === null) continue
      u.lastValidSpot = su.lastValidSpot ? { ...su.lastValidSpot } : null
      if (su.spot) {
        const prev = U
        U = u
        placeAtSpot(su.spot)
        U = prev
      }
      u.restPos = su.restPos ? { ...su.restPos } : null
      if (u.restPos) {
        const t = Transform.getMutableOrNull(u.orb)
        if (t) t.position = { x: u.restPos.x, y: u.restPos.y, z: u.restPos.z }
      }
      u.seated = su.seated
      if (su.seated) hideBeacon(u)
      else showBeacon(u)
    }
    bowlHasOrb = snapshot.bowlHasOrb
    protoStageLogged = -1
    U = magentaU
  }
  if (!systemOn) { engine.addSystem(keySystem, undefined, 'key-orb'); systemOn = true }
  console.log('[Prototype] orbs: magenta (' + ms.x.toFixed(1) + ', ' + ms.deck.toFixed(2) + ', ' + ms.z.toFixed(1) + ')'
    + (blueU.spot ? ', blue (' + blueU.spot.x.toFixed(1) + ', ' + blueU.spot.deck.toFixed(2) + ', ' + blueU.spot.z.toFixed(1) + ')' : '')
    + (l2Spot ? ', yellow (' + l2Spot.x.toFixed(1) + ', ' + l2Spot.deck.toFixed(2) + ', ' + l2Spot.z.toFixed(1) + ')' : '')
    + ', green (' + l3Spot.x.toFixed(1) + ', ' + l3Spot.deck.toFixed(2) + ', ' + l3Spot.z.toFixed(1) + ')')
}
