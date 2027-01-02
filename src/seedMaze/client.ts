/**
 * client.ts - the seed maze test: four small worlds on the same spot, and gates that swap between them in place.
 * Turned on by CONFIG.seedMaze.enabled; the daily game does not run then. Plan: design/seed-maze.md.
 *
 * Only the seed you are in stands in the world. The seed behind a gate is built far below, a few pieces a frame, while you
 * walk towards the gate, and is taken out again once you have left it behind (streamSystem, CONFIG.seedMaze.stream).
 *
 * Swap: each seed is one root entity. A swap moves two roots and the gates that differ. The player is never moved: the
 * podium's colliders belong to the gate, not to a seed, and stay where they are. What you see of it belongs to the seed.
 *
 * Water: one height for all seeds. It hides what the player is not ready for, and each orb in its bowl lowers it (orb.ts).
 */
import {
  engine, Entity, Transform, MeshRenderer, MeshCollider, Material, ColliderLayer, GltfContainer, GltfNodeModifiers,
  GltfContainerLoadingState, LoadingState, PBMaterial, TextureFilterMode, TextureWrapMode, InputModifier, AvatarLocomotionSettings, AudioSource, AvatarModifierArea, AvatarModifierType,
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector2, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import { movePlayerTo } from '~system/RestrictedActions'
import { CONFIG } from '../config'
import { setPoolSurfaces, setWaterDrainStage, setWaterLevel, setWaterStageTargets, spawnPoolLayers, spawnStillWater, SWIM_DEPTH, withWaterOf } from '../client/water'
import { setTowerUpdrafts } from '../client/towerUpdraft'
import { PEDESTAL_COLLIDER_MIN_DEPTH } from '../level/treasure'
import { D20_ACT_COLORS } from '../level/d20Colors'
import { getRestartNonce, onLevelBuilt, setupDaily } from '../level/daily'
import { reportSpawnTeleport, setOtherRespawn } from '../level/session'
import { info } from '../level/state'
import { finishOtherRun } from '../level/winGate'
import { setGullCrowd } from '../client/seagulls'
import { describeLife, enterSeed, LIFE_MODELS, plantingSteps, SEED_THEMES, setupLife, unplant } from './life'
import { beam, holdAgain, orbsSeated, orbSystem, pulseBeam, resetOrbs, setupOrbs, show } from './orb'
import {
  BOWL_SRC, BOWLS, clearOfGate, D20_HOVER, fallY, floorUnder, Gate, GATES, passesGate, liftsFor, LIGHT, ORBS, otherSeed, PAD_STEPS, PAD_TOP,
  Part, partsFor, poolsFor, SEED_IDS, SeedId, SPAWN, touchesLight, wallSrc, WATERS,
} from './layout'
import { boardDrain, boardFinish, boardSystem, setupBoard } from './board'
import { EXPIRE_MS, HEARTBEAT_S, room } from './net'
import { mazeState } from './state'

const PARKED_Y = -5000
const PODIUM_SRC = 'assets/models/maze-podium.glb'
/** d20s use the original act colours. */
const COLORS: Record<SeedId, readonly [number, number, number]> = { 1: D20_ACT_COLORS.A, 2: D20_ACT_COLORS.C, 3: D20_ACT_COLORS.B, 4: [0.15, 0.5, 1] }
/** A tile that never reports as loaded gets its collider after this long anyway. */
const LOAD_MAX_S = 20
const PULSE_S = 0.7
const D20_SCALE = 0.85

interface GateView { gate: Gate; root: Entity; orb: Entity; wire: Entity; x: number; y: number; z: number; pulse: number; phase: number; look: string }

const roots = {} as Record<SeedId, Entity>
/** What is there of a seed. steps: still to be built. ents: its models. made: everything to take out again, children after parents. */
interface Standing { state: 'gone' | 'coming' | 'here' | 'going'; steps: (() => void)[]; ents: Entity[]; made: Entity[] }
const standing = {} as Record<SeedId, Standing>
const gates: GateView[] = []
let active: SeedId = 1
/** A gate that just fired waits for the player to land before it can fire again. */
let waitFor: GateView | null = null
/** A gate that was hit before its level stood: it fires once that is there, if the player is still at it. */
let pending: GateView | null = null
let lastPos: { x: number; y: number; z: number } | null = null
let clock = 0
let chimes: Entity[] = []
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
  const { minY, maxY, uvSpan } = CONFIG.heightGradient, span = maxY - minY
  const texture = Material.Texture.Common({
    src: 'assets/textures/height-gradient-' + SEED_THEMES[seed] + '.png',
    wrapMode: TextureWrapMode.TWM_CLAMP,
    filterMode: TextureFilterMode.TFM_BILINEAR,
    offset: Vector2.create(0, (y - minY) / span),
    tiling: Vector2.create(1, uvSpan / span),
  })
  return { material: { $case: 'pbr', pbr: { texture, albedoColor: Color4.White(), roughness: 0.85, metallic: 0, specularIntensity: 0.3 } } }
}

/** A bowl has its orb's colour. */
function bowlMaterial(x: number, z: number): PBMaterial {
  const [r, g, b] = CONFIG.seedMaze.orbs[BOWLS.findIndex(w => Math.hypot(w.x - x, w.z - z) < 1)].color
  return { material: { $case: 'pbr', pbr: { albedoColor: Color4.create(r, g, b, 1), emissiveColor: Color3.create(r, g, b), emissiveIntensity: CONFIG.key.glow, roughness: 1, metallic: 0, specularIntensity: 0 } } }
}

/** The root and the plans of a seed, without anything in it. */
function prepareSeed(seed: SeedId): void {
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(0, seed === active ? 0 : PARKED_Y, 0) })
  roots[seed] = root
  standing[seed] = { state: 'gone', steps: [], ents: [], made: [] }
  describeLife(seed, root, standing[seed].ents)
}
/** Its tiles, buildings and podiums. The podium of a gate is in both seeds, each time in that seed's own gradient. */
function piecesFor(seed: SeedId): Part[] {
  const podiums = [...GATES.filter(g => g.seeds.includes(seed)), ...(seed === 1 ? [LIGHT] : [])]
  return [...partsFor(seed).map(p => ({ ...p, src: wallSrc(p) })), ...podiums.map(({ x, y, z }) => ({ src: PODIUM_SRC, x, y, z, yaw: 0, scale: 1, solid: false, boxes: [] }))]
}
/** Begin to build a seed; streamSystem takes the steps. */
function startSeed(seed: SeedId): void {
  const st = standing[seed], root = roots[seed], { ents, made } = st
  st.state = 'coming'
  st.steps = [...piecesFor(seed).map(t => () => {
    const e = engine.addEntity()
    made.push(e)
    Transform.create(e, {
      parent: root,
      position: Vector3.create(t.x, t.y, t.z),
      rotation: Quaternion.fromEulerDegrees(0, t.yaw, 0),
      scale: Vector3.create(t.scale, t.scale, t.scale),
    })
    GltfContainer.create(e, { src: t.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    ents.push(e)
    const body = { path: CONFIG.tileNodePath, material: seedMaterial(seed, t.y) }
    GltfNodeModifiers.create(e, { modifiers: t.src === BOWL_SRC ? [body, { path: 'bowl', material: bowlMaterial(t.x, t.z) }] : [body] })
    for (let i = 0; i < t.boxes.length; i += 6) {
      const b = engine.addEntity()
      made.push(b)
      Transform.create(b, { parent: e, position: Vector3.create(t.boxes[i], t.boxes[i + 1], t.boxes[i + 2]), scale: Vector3.create(t.boxes[i + 3], t.boxes[i + 4], t.boxes[i + 5]) })
      MeshCollider.setBox(b, ColliderLayer.CL_PHYSICS)
    }
    if (t.solid) loading.push({ e, seed, writes: 0, age: 0 })
  }), ...plantingSteps(seed),
  // Cistern water as in level/cisterns.ts: surface, lower planes, and an invisible floor to swim on.
  ...poolsFor(seed).map(p => () => {
    for (const e of withWaterOf(SEED_THEMES[seed], () => [spawnStillWater(p.x, p.y, p.z, p.sx, p.sz), ...spawnPoolLayers(p.x, p.y, p.z, p.sx, p.sz)])) { Transform.getMutable(e).parent = root; made.push(e) }
    const floor = engine.addEntity()
    made.push(floor)
    Transform.create(floor, { parent: root, position: Vector3.create(p.x, p.y - SWIM_DEPTH - 0.5, p.z), scale: Vector3.create(p.sx, 1, p.sz) })
    MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
  })]
}
function build(st: Standing, n: number): void {
  // A wall brings a dozen colliders, a plant nothing but itself.
  for (const from = st.made.length, left = st.steps.length; st.steps.length && st.made.length - from < n && left - st.steps.length < n / 3;) st.steps.shift()!()
  if (!st.steps.length) st.state = 'here'
}
function dropSeed(seed: SeedId): void {
  const st = standing[seed]
  st.state = 'going'
  st.steps = []
  st.ents.length = 0
  st.made.push(...unplant(seed))
  for (let i = loading.length - 1; i >= 0; i--) if (loading[i].seed === seed) loading.splice(i, 1)
}
function takeOut(st: Standing, n: number): void {
  for (let i = 0; i < n && st.made.length; i++) engine.removeEntity(st.made.pop()!)
  if (!st.made.length) st.state = 'gone'
}
/** The seed the player is in must stand now: at the start, and on a restart from elsewhere. */
function standNow(seed: SeedId): void {
  const st = standing[seed]
  if (st.state === 'going') takeOut(st, Infinity)
  if (st.state === 'gone') startSeed(seed)
  if (st.state === 'coming') build(st, Infinity)
  if (!seedReady(seed)) hold()
}
/** Metres to the nearest gate between the seed the player is in and this one. */
function gateAway(seed: SeedId, p: { x: number; z: number }): number {
  let d = Infinity
  for (const g of GATES) if (g.seeds.includes(active) && otherSeed(g, active) === seed) d = Math.min(d, Math.hypot(p.x - g.x, p.z - g.z))
  return d
}
/** Build what is behind the gate ahead, take out what was left behind. One seed at a time. */
function streamSystem(): void {
  const p = Transform.getOrNull(engine.PlayerEntity)?.position, cfg = CONFIG.seedMaze.stream
  if (!p || !arrived || !seedReady(active)) return
  const others = SEED_IDS.filter(s => s !== active).map(s => ({ s, st: standing[s], d: gateAway(s, p) })).sort((a, b) => a.d - b.d)
  for (const { s, st, d } of others) {
    if ((st.state === 'here' || st.state === 'coming') && d > (s === others[0].s ? cfg.dropM : cfg.otherM)) dropSeed(s)
    if (st.state === 'gone' && d < cfg.buildM && s === others[0].s) startSeed(s)
    if (st.state === 'going') { takeOut(st, cfg.piecesPerFrame); return }
    if (st.state === 'coming') { build(st, cfg.piecesPerFrame); return }
  }
  preload()
}

/** Models of the other seeds, one of each, so that the first walk to a gate has nothing to download. Each is taken out as
 *  soon as it is in; the Explorer keeps what it has loaded. Not AssetLoad: see warmModels in level/d20Switch.ts. */
let toLoad: string[] | null = null
const warming: Entity[] = []
function preload(): void {
  toLoad ??= [...new Set([...SEED_IDS.flatMap(s => piecesFor(s).map(p => p.src)), ...LIFE_MODELS])]
  for (let i = warming.length - 1; i >= 0; i--) {
    const now = GltfContainerLoadingState.getOrNull(warming[i])?.currentState
    if (now === undefined || now === LoadingState.LOADING || now === LoadingState.UNKNOWN) continue
    engine.removeEntity(warming[i])
    warming.splice(i, 1)
  }
  if (!toLoad.length || warming.length >= 4) return
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(0, PARKED_Y, 0) })
  GltfContainer.create(e, { src: toLoad.shift()!, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  warming.push(e)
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
}
export function seedReady(seed: SeedId): boolean { return standing[seed].state === 'here' && !loading.some(t => t.seed === seed) }
function hold(): void {
  holdWait = 0
  if (holdFloor !== null) return
  holdFloor = engine.addEntity()
  Transform.create(holdFloor, { position: Vector3.create(SPAWN.x, SPAWN.y - 0.5, SPAWN.z), scale: Vector3.create(20, 1, 20) })
  MeshCollider.setBox(holdFloor, ColliderLayer.CL_PHYSICS)
}

/** The exit in S1: a white d20 with a white beacon (Luke). It appears with the last drop of the water; touching it finishes the run. */
let landmark: Entity, exitOrb: Entity, exitBeam: Entity[]
const allSeated = () => orbsSeated() >= ORBS.length
function buildLandmark(): void {
  // The podium is always there, under water until the last drop.
  podiumColliders(LIGHT, roots[1])
  landmark = engine.addEntity()
  Transform.create(landmark, { parent: roots[1], position: Vector3.create(LIGHT.x, LIGHT.y + PAD_TOP, LIGHT.z), scale: Vector3.Zero() })
  const d20 = makeD20(landmark, 0, D20_HOVER, 0)
  exitOrb = d20.orb
  paintD20(d20, [1, 1, 1], CONFIG.seedMaze.exitGlow, CONFIG.seedMaze.exitEdgeGlow)
  exitBeam = beam(landmark, CONFIG.key.beacon.topY - LIGHT.y - PAD_TOP, [1, 1, 1])
}

/** Deep enough to stop fast falls and dashes, as in the daily game. */
function podiumColliders(at: { x: number; y: number; z: number }, parent: Entity): void {
  for (const s of PAD_STEPS) {
    const e = engine.addEntity(), depth = Math.max(s.height, PEDESTAL_COLLIDER_MIN_DEPTH)
    Transform.create(e, { parent, position: Vector3.create(at.x, at.y + s.bottom + s.height - depth / 2, at.z), scale: Vector3.create(s.width, depth, s.width) })
    MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
  }
}
function makeD20(parent: Entity, x: number, y: number, z: number): { orb: Entity; wire: Entity } {
  const orb = engine.addEntity(), wire = engine.addEntity()
  Transform.create(orb, { parent, position: Vector3.create(x, y, z), scale: Vector3.create(D20_SCALE, D20_SCALE, D20_SCALE) })
  GltfContainer.create(orb, { src: 'assets/models/d20-gold.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  Transform.create(wire, { parent: orb, scale: Vector3.create(1.02, 1.02, 1.02) })
  GltfContainer.create(wire, { src: 'assets/models/d20-wire-gold.glb', visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return { orb, wire }
}
function paintD20(d20: { orb: Entity; wire: Entity }, [r, g, b]: readonly number[], body: number, edges: number): void {
  for (const [e, glow] of [[d20.orb, body], [d20.wire, edges]] as const) {
    GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: '', material: { material: { $case: 'pbr', pbr: {
      albedoColor: Color4.create(r, g, b, 1), emissiveColor: Color3.create(r, g, b), emissiveIntensity: glow, roughness: 0.6, metallic: 0, specularIntensity: 0.3, castShadows: false,
    } } } }] })
  }
}

function buildGate(gate: Gate, i: number): void {
  const { x, y, z } = gate
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(0, PARKED_Y, 0) })
  // The colliders reach below the roof, so they alone still hold a player while the buildings swap.
  podiumColliders(gate, root)
  const { orb, wire } = makeD20(root, x, y + PAD_TOP + D20_HOVER, z)
  gates.push({ gate, root, orb, wire, x, y, z, pulse: 0, phase: i * 1.3, look: '' })
}

/** Show the gates of the current seed, coloured by where they lead. Gates that stay put get no Transform write. */
function showGates(): void {
  for (const g of gates) {
    const on = g.gate.seeds.includes(active), y = on ? 0 : PARKED_Y
    if (Transform.get(g.root).position.y !== y) Transform.getMutable(g.root).position.y = y
    if (!on) continue
    const to = otherSeed(g.gate, active), look = String(to)
    if (g.look === look) continue
    g.look = look
    paintD20(g, COLORS[to], CONFIG.seedMaze.d20Glow, CONFIG.seedMaze.d20EdgeGlow)
  }
}

/** Put another seed in the world. */
/** The updrafts of the seed that is showing. Only orbs have beacons (Luke), so the light ends below the tower's roof. */
function setLifts(seed: SeedId): void { if (CONFIG.seedMaze.updrafts) setTowerUpdrafts(liftsFor(seed), -6) }
function showSeed(next: SeedId): void {
  Transform.getMutable(roots[active]).position.y = PARKED_Y
  Transform.getMutable(roots[next]).position.y = 0
  active = next
  mazeState.seed = next
  setPoolSurfaces(poolsFor(next))
  setLifts(next)
  enterSeed(next)
  showGates()
  reportSeed()
  updateHiddenPlayers()
}

function swapTo(next: SeedId, via: GateView): void {
  const from = active
  showSeed(next)
  waitFor = via
  pending = null
  via.pulse = PULSE_S
  safe = { x: via.x, y: via.y, z: via.z }
  playChime()
  console.log('[SeedMaze] S' + from + ' -> S' + next + ' through gate ' + via.gate.id)
}

/** Two players in turn: the old sound is cut off and the new one starts at its beginning (Luke). */
function playChime(): void {
  AudioSource.getMutable(chimes[0]).playing = false
  chimes.reverse()
  AudioSource.createOrReplace(chimes[0], { audioClipUrl: 'assets/sounds/d20-trigger.wav', playing: true, loop: false, volume: 0.8, global: true, currentTime: 0 })
}
/** An orb lies in its bowl: the water goes down one step, in every seed. */
function lowerWater(count: number): void {
  setWaterDrainStage(count)
  boardDrain(count)
  show(landmark, allSeated())
}
function fillWater(): void {
  setWaterStageTargets(WATERS)
  setWaterLevel(WATERS[0])
  show(landmark, false)
}

function gateSystem(dt: number): void {
  clock += dt
  if (active === 1 && allSeated()) {
    const t = Transform.getMutable(exitOrb)
    t.position.y = D20_HOVER + 0.075 * Math.sin(clock * 2)
    t.rotation = Quaternion.fromEulerDegrees(clock * 17, clock * 29, 0)
    pulseBeam(exitBeam, clock)
  }
  for (const g of gates) {
    if (!g.gate.seeds.includes(active)) continue
    g.pulse = Math.max(0, g.pulse - dt)
    const boost = g.pulse > 0 ? Math.sin(Math.PI * (1 - g.pulse / PULSE_S)) : 0
    g.phase += dt * (1 + 7 * boost)
    const t = Transform.getMutable(g.orb), k = D20_SCALE * (1 + 0.28 * boost)
    t.position.y = g.y + PAD_TOP + D20_HOVER + 0.075 * Math.sin(clock * 2)
    t.rotation = Quaternion.fromEulerDegrees(g.phase * 17, g.phase * 29, 0)
    t.scale = Vector3.create(k, k, k)
  }
  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  // On a restart the player is still at the old spot for a moment, perhaps in the air at a gate.
  if (!p || !arrived) { lastPos = null; pending = null; return }
  // Farther than this in one frame is a teleport.
  const q = lastPos && Math.hypot(p.x - lastPos.x, p.y - lastPos.y, p.z - lastPos.z) < 8 ? lastPos : p
  lastPos = { x: p.x, y: p.y, z: p.z }
  if (waitFor) {
    if (!clearOfGate(p.x - waitFor.x, p.z - waitFor.z, p.y - waitFor.y - PAD_TOP)) return
    // Coming down went through the trigger once more; that does not count.
    waitFor = null
    return
  }
  for (const g of gates) {
    if (!g.gate.seeds.includes(active)) continue
    const rise = (v: { y: number }) => v.y - g.y - PAD_TOP
    if (!passesGate([q.x - g.x, q.z - g.z, rise(q)], [p.x - g.x, p.z - g.z, rise(p)])) continue
    if (seedReady(otherSeed(g.gate, active))) { swapTo(otherSeed(g.gate, active), g); return }
    // It answers at once, and opens as soon as it can.
    if (pending !== g) { pending = g; g.pulse = PULSE_S }
  }
  if (!pending) return
  if (!pending.gate.seeds.includes(active) || Math.hypot(p.x - pending.x, p.z - pending.z) > 9 || Math.abs(p.y - pending.y) > 12) pending = null
  else if (seedReady(otherSeed(pending.gate, active))) swapTo(otherSeed(pending.gate, active), pending)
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
    // Facing the first orb and, below it, its bowl.
    void movePlayerTo({ newRelativePosition: Vector3.create(SPAWN.x, SPAWN.y + 0.15, SPAWN.z), cameraTarget: Vector3.create(BOWLS[0].x, BOWLS[0].y, BOWLS[0].z) }).catch(e => console.log('[SeedMaze] start move failed:', e))
    return
  }
  const floor = floorUnder(active, p.x, p.y, p.z)
  if (floor) { safe = floor; return }
  if (p.y < fallLimit[active]) rescue()
}
/** Back to the last deck stood on: after a fall, and after drowning in a cistern. */
function rescue(): void {
  rescueWait = 1
  holdAgain()
  void movePlayerTo({ newRelativePosition: Vector3.create(safe.x, safe.y + PAD_TOP + 0.15, safe.z) })
    .catch(e => console.log('[SeedMaze] rescue failed:', e))
}

// ─── The run: start, restart, finish ─────────────────────────────────────────
function runSystem(): void {
  // Dash, swimming and drowning remove the player's modifier when they are done with theirs.
  if (!InputModifier.has(engine.PlayerEntity)) limitJumps()
  // Swimming has its own speed and removes it on leaving the water.
  if (!AvatarLocomotionSettings.has(engine.PlayerEntity)) AvatarLocomotionSettings.create(engine.PlayerEntity, { ...CONFIG.seedMaze.movement })
  if (restartSeen !== getRestartNonce()) {
    restartSeen = getRestartNonce()
    resetOrbs()
    fillWater()
    if (active !== 1) showSeed(1)
    else showGates()
    standNow(1)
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
  if (active === 1 && allSeated() && p && touchesLight(p.x, p.y, p.z)) { finishOtherRun(); boardFinish() }
}
/** Jump stays on for the gates; the rest as set in the config. */
function limitJumps(): void {
  if (CONFIG.seedMaze.doubleJump && CONFIG.seedMaze.gliding) return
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
  for (const s of SEED_IDS) prepareSeed(s)
  standNow(1)
  buildLandmark()
  setupOrbs(roots, lowerWater)
  GATES.forEach(buildGate)
  showGates()
  fillWater()
  setPoolSurfaces(poolsFor(active))
  setLifts(active)
  setupLife()
  // Gulls cannot see players in other seeds.
  setGullCrowd(a => others.get(a.toLowerCase())?.seed === active)
  limitJumps()
  setupDaily()
  restartSeen = getRestartNonce()
  setOtherRespawn(rescue)
  chimes = [engine.addEntity(), engine.addEntity()]
  for (const e of chimes) Transform.create(e, { parent: engine.CameraEntity })
  for (const e of chimes) AudioSource.create(e, { audioClipUrl: 'assets/sounds/d20-trigger.wav', playing: false, loop: false, volume: 0.8, global: true })
  room.onMessage('seedMazePlayer', d => {
    others.set(d.address.toLowerCase(), { seed: d.seed, at: Date.now() })
    updateHiddenPlayers()
  })
  setupBoard()
  engine.addSystem(boardSystem, 0, 'seed-maze-board')
  engine.addSystem(loadSystem, 0, 'seed-maze-loading')
  engine.addSystem(streamSystem, 0, 'seed-maze-stream')
  engine.addSystem(gateSystem, 0, 'seed-maze-gates')
  engine.addSystem(dt => { if (arrived) orbSystem(dt, active) }, 0, 'seed-maze-orb')
  engine.addSystem(fallSystem, 0, 'seed-maze-falls')
  engine.addSystem(runSystem, 0, 'seed-maze-run')
  engine.addSystem(playersSystem, 0, 'seed-maze-players')
  console.log('[SeedMaze] built ' + SEED_IDS.length + ' seeds, ' + gates.length + ' gates')
}
