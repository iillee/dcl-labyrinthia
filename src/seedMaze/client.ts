/**
 * client.ts - the seed maze test: four small worlds on the same spot, and gates that swap between them in place.
 * Turned on by CONFIG.seedMaze.enabled; the daily game does not run then. Plan: design/seed-maze.md.
 *
 * Swap: each seed is one root entity, parked far below while hidden. A swap moves two roots and the gates that differ.
 * The player is never moved. The pad of the gate in use belongs to both seeds and is not touched.
 */
import {
  engine, Entity, Transform, MeshRenderer, MeshCollider, Material, ColliderLayer, GltfContainer, GltfNodeModifiers,
  GltfContainerLoadingState, LoadingState, PBMaterial, TextureFilterMode, TextureWrapMode, InputModifier, AudioSource, AvatarModifierArea, AvatarModifierType,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import { movePlayerTo } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { setPoolSurfaces, setWaterLevel, spawnPoolLayers, spawnStillWater, SWIM_DEPTH } from '../client/water'
import { getRestartNonce, onLevelBuilt, setupDaily } from '../level/daily'
import { reportSpawnTeleport, setOtherRespawn } from '../level/session'
import { info } from '../level/state'
import { finishOtherRun } from '../level/winGate'
import {
  clearOfGate, D20_HOVER, fallY, floorUnder, Gate, GATES, jumpsIntoGate, LIGHT, otherSeed, PAD_STEPS, PAD_TOP, partsFor,
  poolsFor, SEED_IDS, SeedId, SPAWN, touchesLight, WATER_Y,
} from './layout'
import { EXPIRE_MS, HEARTBEAT_S, room } from './net'
import { mazeState } from './state'

const PARKED_Y = -5000
/** The middle of each seed's colour strip (scripts/make-seed-gradients.cjs), so a d20 has the colour of the walls behind it. */
const COLORS: Record<SeedId, readonly [number, number, number]> = {
  1: [0.82, 0.41, 0.39], // coral
  2: [0.48, 0.67, 0.58], // sage
  3: [0.84, 0.62, 0.25], // gold
  4: [0.47, 0.41, 0.73], // violet
}
/** World heights at the bottom and top of the colour strips. */
const GRADIENT_BOTTOM = WATER_Y - 10
const GRADIENT_TOP = 290
/** A tile that never reports as loaded gets its collider after this long anyway. */
const LOAD_MAX_S = 20
const PULSE_S = 0.7
const D20_SCALE = 0.85

interface GateView { gate: Gate; root: Entity; orb: Entity; wire: Entity; x: number; y: number; z: number; pulse: number; phase: number; destination: SeedId | 0 }

const roots = {} as Record<SeedId, Entity>
const gates: GateView[] = []
let active: SeedId = 1
/** A gate that just fired waits for the player to land before it can fire again. */
let waitFor: GateView | null = null
let clock = 0
let chime: Entity
let safe = { ...SPAWN }
/** False until the player has been brought to the start: after loading, and again on a restart. */
let arrived = false
/** A restart moves the player even when they already stand near the start. */
let mustMove = false
/** The run (timer, screen mask) has been told that the player is at the start. */
let runStarted = false
let restartSeen = 0
let rescueWait = 0
const fallLimit: Record<SeedId, number> = { 1: fallY(1), 2: fallY(2), 3: fallY(3), 4: fallY(4) }
const loading: { e: Entity; seed: SeedId; writes: number; age: number }[] = []
/** Holds the player at the start until S1's tiles are solid. */
let holdFloor: Entity | null = null
let holdWait = 0

/** The seed's height gradient, laid over the tile's UVs by world height (as tileMaterial in level/render.ts). */
function seedMaterial(seed: SeedId, y: number): PBMaterial {
  const span = GRADIENT_TOP - GRADIENT_BOTTOM
  const texture = Material.Texture.Common({
    src: 'assets/textures/seed-gradient-' + seed + '.png',
    wrapMode: TextureWrapMode.TWM_CLAMP,
    filterMode: TextureFilterMode.TFM_BILINEAR,
    offset: Vector2.create(0, (y - GRADIENT_BOTTOM) / span),
    tiling: Vector2.create(1, CONFIG.heightGradient.uvSpan / span),
  })
  return { material: { $case: 'pbr', pbr: { texture, albedoColor: Color4.White(), roughness: 0.85, metallic: 0, specularIntensity: 0.3 } } }
}

function buildSeed(seed: SeedId): void {
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(0, seed === active ? 0 : PARKED_Y, 0) })
  roots[seed] = root
  for (const t of partsFor(seed)) {
    const e = engine.addEntity()
    Transform.create(e, {
      parent: root,
      position: Vector3.create(t.x, t.y, t.z),
      rotation: Quaternion.fromEulerDegrees(0, t.yaw, 0),
      scale: Vector3.create(t.scale, t.scale, t.scale),
    })
    GltfContainer.create(e, { src: t.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    GltfNodeModifiers.create(e, { modifiers: [{ path: CONFIG.tileNodePath, material: seedMaterial(seed, t.y) }] })
    for (let i = 0; i < t.boxes.length; i += 6) {
      const b = engine.addEntity()
      Transform.create(b, { parent: e, position: Vector3.create(t.boxes[i], t.boxes[i + 1], t.boxes[i + 2]), scale: Vector3.create(t.boxes[i + 3], t.boxes[i + 4], t.boxes[i + 5]) })
      MeshCollider.setBox(b, ColliderLayer.CL_PHYSICS)
    }
    if (t.solid) loading.push({ e, seed, writes: 0, age: 0 })
  }
  // Cistern water as in level/cisterns.ts: surface, lower planes, and an invisible floor to swim on.
  for (const p of poolsFor(seed)) {
    for (const e of [spawnStillWater(p.x, p.y, p.z, p.sx, p.sz), ...spawnPoolLayers(p.x, p.y, p.z, p.sx, p.sz)]) Transform.getMutable(e).parent = root
    const floor = engine.addEntity()
    Transform.create(floor, { parent: root, position: Vector3.create(p.x, p.y - SWIM_DEPTH - 0.5, p.z), scale: Vector3.create(p.sx, 1, p.sz) })
    MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
  }
}

/** Tiles get their collider once the model is in, written on two frames (see pumpColliders in level/render.ts). */
function loadSystem(dt: number): void {
  for (let i = loading.length - 1; i >= 0; i--) {
    const t = loading[i]
    t.age += dt
    if (GltfContainerLoadingState.getOrNull(t.e)?.currentState !== LoadingState.FINISHED && t.age < LOAD_MAX_S) continue
    GltfContainer.getMutable(t.e).invisibleMeshesCollisionMask = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
    if (++t.writes >= 2) loading.splice(i, 1)
  }
  if (holdFloor !== null && seedReady(1)) {
    holdWait += dt
    if (holdWait > 1) { engine.removeEntity(holdFloor); holdFloor = null }
  }
  if (!loading.length && holdFloor === null) {
    engine.removeSystem('seed-maze-loading')
    console.log('[SeedMaze] all tiles loaded')
  }
}
function seedReady(seed: SeedId): boolean { return !loading.some(t => t.seed === seed) }

/** White light over S1's second piece: visible from the start, reachable only through other seeds. Touching it finishes the run. */
function buildLandmark(): void {
  const e = engine.addEntity()
  Transform.create(e, { parent: roots[1], position: Vector3.create(LIGHT.x, LIGHT.y + 20, LIGHT.z), scale: Vector3.create(1, 40, 1) })
  MeshRenderer.setCylinder(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.White(), emissiveColor: Color3.White(), emissiveIntensity: 2, castShadows: false })
}

function buildGate(gate: Gate, i: number): void {
  const { x, y, z } = gate
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(x, PARKED_Y, z) })
  let top = 0
  for (const s of PAD_STEPS) {
    const e = engine.addEntity()
    // Starts 1 m below the deck, so the pad alone still holds a player while the decks swap.
    Transform.create(e, { parent: root, position: Vector3.create(0, top + (s.height - 1) / 2, 0), scale: Vector3.create(s.width, s.height + 1, s.width) })
    MeshRenderer.setBox(e)
    MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    Material.setPbrMaterial(e, { albedoColor: Color4.create(0.8, 0.8, 0.82, 1), roughness: 1, metallic: 0, specularIntensity: 0 })
    top += s.height
  }
  const orb = engine.addEntity(), wire = engine.addEntity()
  Transform.create(orb, { parent: root, position: Vector3.create(0, PAD_TOP + D20_HOVER, 0), scale: Vector3.create(D20_SCALE, D20_SCALE, D20_SCALE) })
  GltfContainer.create(orb, { src: 'assets/models/d20-gold.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  Transform.create(wire, { parent: orb, scale: Vector3.create(1.02, 1.02, 1.02) })
  GltfContainer.create(wire, { src: 'assets/models/d20-wire-gold.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  gates.push({ gate, root, orb, wire, x, y, z, pulse: 0, phase: i * 1.3, destination: 0 })
}

/** Show the gates of the current seed, coloured by where they lead. Gates that stay put get no Transform write. */
function showGates(): void {
  for (const g of gates) {
    const on = g.gate.seeds.includes(active), y = on ? g.y : PARKED_Y
    if (Transform.get(g.root).position.y !== y) Transform.getMutable(g.root).position.y = y
    if (!on) continue
    const to = otherSeed(g.gate, active)
    if (g.destination === to) continue
    g.destination = to
    const [r, gr, b] = COLORS[to]
    for (const [e, glow] of [[g.orb, CONFIG.seedMaze.d20Glow], [g.wire, CONFIG.seedMaze.d20EdgeGlow]] as const) {
      GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: '', material: { material: { $case: 'pbr', pbr: {
        albedoColor: Color4.create(r, gr, b, 1), emissiveColor: Color3.create(r, gr, b), emissiveIntensity: glow, roughness: 0.6, metallic: 0, specularIntensity: 0.3, castShadows: false,
      } } } }] })
    }
  }
}

/** Put another seed in the world. */
function showSeed(next: SeedId): void {
  Transform.getMutable(roots[active]).position.y = PARKED_Y
  Transform.getMutable(roots[next]).position.y = 0
  active = next
  mazeState.seed = next
  setPoolSurfaces(poolsFor(next))
  showGates()
  reportSeed()
  updateHiddenPlayers()
}

function swapTo(next: SeedId, via: GateView): void {
  const from = active
  showSeed(next)
  waitFor = via
  via.pulse = PULSE_S
  safe = { x: via.x, y: via.y, z: via.z }
  AudioSource.createOrReplace(chime, { audioClipUrl: 'assets/sounds/d20-trigger.wav', playing: true, loop: false, volume: 0.8, global: true, currentTime: 0 })
  console.log('[SeedMaze] S' + from + ' -> S' + next + ' through gate ' + via.gate.id)
}

function gateSystem(dt: number): void {
  clock += dt
  for (const g of gates) {
    if (!g.gate.seeds.includes(active)) continue
    g.pulse = Math.max(0, g.pulse - dt)
    const boost = g.pulse > 0 ? Math.sin(Math.PI * (1 - g.pulse / PULSE_S)) : 0
    g.phase += dt * (1 + 7 * boost)
    const t = Transform.getMutable(g.orb), k = D20_SCALE * (1 + 0.28 * boost)
    t.position.y = PAD_TOP + D20_HOVER + 0.075 * Math.sin(clock * 2)
    t.rotation = Quaternion.fromEulerDegrees(g.phase * 17, g.phase * 29, 0)
    t.scale = Vector3.create(k, k, k)
  }
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  // On a restart the player is still at the old spot for a moment, perhaps in the air at a gate.
  if (!p || !arrived) return
  if (waitFor) {
    if (!clearOfGate(p.x - waitFor.x, p.z - waitFor.z, p.y - waitFor.y - PAD_TOP)) return
    waitFor = null
  }
  for (const g of gates) {
    if (!g.gate.seeds.includes(active)) continue
    if (jumpsIntoGate(p.x - g.x, p.z - g.z, p.y - g.y - PAD_TOP) && seedReady(otherSeed(g.gate, active))) { swapTo(otherSeed(g.gate, active), g); return }
  }
}

/** Remember the last deck stood on (cell centre, so never an edge) and bring a falling player back to it. */
function fallSystem(dt: number): void {
  rescueWait = Math.max(0, rescueWait - dt)
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!p || rescueWait > 0) return
  if (!arrived) {
    // The scene's spawn point belongs to the daily level.
    if (!mustMove && Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 5 && Math.abs(p.y - SPAWN.y) < 3) { arrived = true; return }
    rescueWait = 1
    mustMove = false
    void movePlayerTo({ newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y + 0.15, SPAWN.z) }).catch(e => console.log('[SeedMaze] start move failed:', e))
    return
  }
  const floor = floorUnder(active, p.x, p.y, p.z)
  if (floor) { safe = floor; return }
  if (p.y < fallLimit[active]) rescue()
}
/** Back to the last deck stood on: after a fall, and after drowning in a cistern. */
function rescue(): void {
  rescueWait = 1
  void movePlayerTo({ newRelativePosition: Vector3.create(safe.x, safe.y + PAD_TOP + 0.15, safe.z) })
    .catch(e => console.log('[SeedMaze] rescue failed:', e))
}

// ─── The run: start, restart, finish ─────────────────────────────────────────
function runSystem(): void {
  // Dash, swimming and drowning remove the player's modifier when they are done with theirs.
  if (!InputModifier.has(engine.PlayerEntity)) limitJumps()
  if (restartSeen !== getRestartNonce()) {
    restartSeen = getRestartNonce()
    if (active !== 1) showSeed(1)
    waitFor = null
    safe = { ...SPAWN }
    arrived = runStarted = false
    mustMove = true
    rescueWait = 0
    console.log('[SeedMaze] restart')
    return
  }
  if (!runStarted) {
    if (!arrived || !seedReady(1)) return
    runStarted = true
    info.status = 'built'
    onLevelBuilt()
    reportSpawnTeleport(SPAWN)
    return
  }
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  if (active === 1 && p && touchesLight(p.x, p.y, p.z)) finishOtherRun()
}
/** Jump stays on for the gates; the rest as set in the config. */
function limitJumps(): void {
  InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableDoubleJump: !CONFIG.seedMaze.doubleJump, disableGliding: !CONFIG.seedMaze.gliding }) })
}

// ─── Players in other seeds are hidden ───────────────────────────────────────
const others = new Map<string, { seed: number; at: number }>()
let hideArea: Entity | null = null
let sinceReport = HEARTBEAT_S
let sinceHide = 0

function reportSeed(): void {
  if (!room.isReady()) return
  sinceReport = 0
  void room.send('seedMazeAt', { seed: active })
}

/** Hide everyone except this player and players known to be in the same seed. Unknown players stay hidden. */
function updateHiddenPlayers(): void {
  const now = Date.now(), me = getPlayer()?.userId?.toLowerCase()
  if (!me) return
  const visible = [me]
  let elsewhere = 0
  for (const [address, o] of others) {
    if (now - o.at > EXPIRE_MS) { others.delete(address); continue }
    if (address === me) continue
    if (o.seed === active) visible.push(address)
    else elsewhere++
  }
  mazeState.here = visible.length - 1
  mazeState.elsewhere = elsewhere
  // The whole scene, and above it.
  const area = Vector3.create(1600, 400, 1600)
  if (hideArea === null) {
    hideArea = engine.addEntity()
    Transform.create(hideArea, { position: Vector3.create(800, 200, 800), scale: area })
  }
  // Rewritten every second even when unchanged: the explorer can miss an avatar that was still loading when it entered.
  AvatarModifierArea.createOrReplace(hideArea, { area, modifiers: [AvatarModifierType.AMT_HIDE_AVATARS], excludeIds: visible })
}

function playersSystem(dt: number): void {
  sinceReport += dt
  sinceHide += dt
  mazeState.connected = room.isReady()
  if (sinceReport >= HEARTBEAT_S) reportSeed()
  if (sinceHide >= 1) { sinceHide = 0; updateHiddenPlayers() }
}

export function setupSeedMaze(): void {
  for (const s of SEED_IDS) buildSeed(s)
  buildLandmark()
  holdFloor = engine.addEntity()
  Transform.create(holdFloor, { position: Vector3.create(SPAWN.x, SPAWN.y - 0.5, SPAWN.z), scale: Vector3.create(20, 1, 20) })
  MeshCollider.setBox(holdFloor, ColliderLayer.CL_PHYSICS)
  GATES.forEach(buildGate)
  showGates()
  setWaterLevel(WATER_Y)
  setPoolSurfaces(poolsFor(active))
  limitJumps()
  setupDaily()
  restartSeen = getRestartNonce()
  setOtherRespawn(rescue)
  chime = engine.addEntity()
  Transform.create(chime, { parent: engine.CameraEntity })
  AudioSource.create(chime, { audioClipUrl: 'assets/sounds/d20-trigger.wav', playing: false, loop: false, volume: 0.8, global: true })
  room.onMessage('seedMazePlayer', d => {
    others.set(d.address.toLowerCase(), { seed: d.seed, at: Date.now() })
    updateHiddenPlayers()
  })
  engine.addSystem(loadSystem, 0, 'seed-maze-loading')
  engine.addSystem(gateSystem, 0, 'seed-maze-gates')
  engine.addSystem(fallSystem, 0, 'seed-maze-falls')
  engine.addSystem(runSystem, 0, 'seed-maze-run')
  engine.addSystem(playersSystem, 0, 'seed-maze-players')
  console.log('[SeedMaze] built ' + SEED_IDS.length + ' seeds, ' + gates.length + ' gates')
}
