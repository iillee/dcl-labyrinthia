/**
 * towerUpdraft.ts — tower updraft beam (Luke, Dec 29: "an updraft beam similar to flagtag represented by a light beacon
 * that shoots players upward and launches them through the tower's roof").
 *
 * Each tower (raised pavilion, tower05 ring + tower04 cap) gets a vertical light beacon up its central hole, from the
 * chamber floor (the deck, where the cap's 24 m hole is) up through the roof oculus. The beacon uses the same look as the
 * key-orb beacons (CONFIG.key.beacon: two Y-billboard planes, gradient + alpha textures, pulsing), in pale cyan-white.
 *
 * Lift is ported from Flagtag src/systems/updraftSystem.ts: while the local player is inside the column, a continuous
 * upward force plus a one-shot entry kick, and Flagtag's swoosh on entry. Flagtag writes PhysicsCombinedForce directly;
 * here the SDK 7.35 Physics helper is used (applyForceToPlayer / removeForceFromPlayer / applyImpulseToPlayer).
 *
 * Differences from Flagtag, because the tower column is ~179 m tall and the Worlds cap is 330 m:
 *  - The upward speed is governed. Unity explorer physics: a continuous vertical force changes gravity as
 *    a = F / mass - g (mass 1, g = 10, x JumpGravityFactor 4 = 40 while rising). So holding F = 40 + gain * error holds a
 *    target climb speed, and the speed at the roof is the exit speed.
 *  - Exit speed is chosen per tower layer so the ballistic apex (rise = v^2 / (2 * 40)) clears the roof by a margin but
 *    stays under 330 m even if the player holds jump (long-jump gravity is halved for up to 0.5 s).
 *  - Above the roof the beam stops pushing, so the player coasts over the top and can glide / fall / land normally.
 *  - The beam only works once the water has drained below the tower deck (the chamber floor hole). While the deck is
 *    submerged the beacon is hidden and no lift is applied.
 *
 * Local-only (player physics is local in Decentraland; Flagtag's lift is local too). One shared system, no per-frame
 * allocations. Towers are registered by cityBuildings.placeCityBuildings and cleared by clearCityBuildings, so rebuilds,
 * resets and reseeds replace the beams.
 */
import {
  engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, Billboard, BillboardMode,
  Physics, AudioSource,
} from '@dcl/sdk/ecs'
import { Color3, Color4 } from '@dcl/sdk/math'
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { getWaterLevel } from './water'
import { swimState } from './swim'

export const TOWER_UPDRAFT = {
  enabled: true,
  /** Tower height above its deck, metres (cityPlan PAVILION_HEIGHT). */
  towerHeight: 179.081665,
  /** Horizontal trigger radius around the hole centre. The cap hole radius is 12 m; the ring floor starts there. */
  radius: 9,
  /** How far below the deck the column still catches a player who dropped through the floor hole. */
  catchBelowDeck: 45,
  /** Lift stops this far below the roof top, so the push ends inside the oculus and the player coasts out. */
  liftEndBelowTop: 1.0,
  /** Above the roof the column keeps tracking the player up to this height (only to know when they left). */
  trackAboveTop: 40,
  /** Target climb speed inside the shaft, m/s (also capped by the exit speed). */
  climbSpeed: 32,
  /** Speed governor gain, 1/s. */
  governorGain: 3,
  /** Upward force limits (mass 1). 40 holds speed while rising (g 10 x 4). */
  maxForce: 110,
  minForce: 0,
  /** Entry kick, m/s (Flagtag UPDRAFT_KICK = 25). */
  entryKick: 15,
  /** Exit speed at the roof per tower layer, m/s. Layer is inferred from the deck height. */
  exitSpeedLayer4: 22,
  exitSpeedLayer5: 34,
  /** Deck height split between Layer 4 (132.58 m) and Layer 5 (89.52 m). */
  layerSplitDeckY: 111 - 35 + BEVY_TEST_Y_OFFSET,
  /** Beam visual: metres past the roof top, and widths (the orb beacons are 0.3 / 1.0 m wide). */
  beamAboveTop: 8,
  beamMaxTopY: 326 + BEVY_TEST_Y_OFFSET,
  innerWidth: 3.0,
  outerWidth: 7.5,
  color: [0.62, 0.92, 1.0] as number[],
  sound: 'assets/sounds/updraft-swoosh.mp3',
  soundVolume: 0.9,
}

const GRADIENT_TEX = 'assets/images/key-beacon-gradient.png'
const ALPHA_TEX = 'assets/images/key-beacon-alpha.png'
const HIDDEN_Y = -500

interface TowerBeam {
  x: number
  z: number
  deck: number
  top: number
  exitSpeed: number
  root: Entity
  inner: Entity
  outer: Entity
  shown: boolean
}

const towers: TowerBeam[] = []
let systemOn = false
let forceSource: Entity | null = null
let soundEnt: Entity | null = null
let forceOn = false
let lastForce = -1
let inside = false
let prevY = 0
let hasPrev = false
let clock = 0
let lastPulseStep = -1

function beamMat(inner: boolean, fade: number) {
  const b = CONFIG.key.beacon
  const c = TOWER_UPDRAFT.color
  return {
    texture: Material.Texture.Common({ src: GRADIENT_TEX }),
    alphaTexture: Material.Texture.Common({ src: ALPHA_TEX }),
    albedoColor: Color4.create(c[0], c[1], c[2], (inner ? b.innerAlpha : b.outerAlpha) * fade),
    emissiveColor: Color3.create(c[0], c[1], c[2]),
    emissiveIntensity: (inner ? b.innerEmissive : b.outerEmissive) * fade,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_AUTO,
    castShadows: false,
  }
}

function makePlane(parent: Entity, inner: boolean, height: number): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    parent,
    position: { x: 0, y: height / 2, z: 0 },
    scale: { x: inner ? TOWER_UPDRAFT.innerWidth : TOWER_UPDRAFT.outerWidth, y: height, z: 1 },
  })
  MeshRenderer.setPlane(e)
  Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
  Material.setPbrMaterial(e, beamMat(inner, 1))
  return e
}

/** Predicted apex above the roof for an exit speed, using upward gravity 40 (10 x JumpGravityFactor 4). */
export function predictApexRise(exitSpeed: number, upwardGravity = 40): number {
  return (exitSpeed * exitSpeed) / (2 * upwardGravity)
}

/** Minimum ballistic rise above a tower roof, metres. */
const MIN_APEX_RISE = 6

export function exitSpeedForDeck(deck: number, height = TOWER_UPDRAFT.towerHeight): number {
  const base = deck >= TOWER_UPDRAFT.layerSplitDeckY ? TOWER_UPDRAFT.exitSpeedLayer4 : TOWER_UPDRAFT.exitSpeedLayer5
  if (height >= TOWER_UPDRAFT.towerHeight - 0.01) return base
  // Shorter towers: scale the full tower's clearance above the roof down with height, so the launch
  // stays proportional, but never below the minimum clearance.
  const fullRise = predictApexRise(base)
  const ratio = Math.sqrt(Math.max(0.35, height / TOWER_UPDRAFT.towerHeight))
  const rise = Math.max(MIN_APEX_RISE, fullRise * ratio)
  return Math.sqrt(2 * 40 * rise)
}

/** Register the tower centres (hole centre x/z, chamber floor deck top). Replaces any previous set.
 *  beamAbove: metres the light reaches past the roof. */
export function setTowerUpdrafts(list: Array<{ x: number; z: number; deck: number; height?: number }>, beamAbove = TOWER_UPDRAFT.beamAboveTop): void {
  clearTowerUpdrafts()
  if (!TOWER_UPDRAFT.enabled) return
  for (const t of list) {
    const height = t.height ?? TOWER_UPDRAFT.towerHeight
    const top = t.deck + height
    const beamTop = Math.min(top + beamAbove, TOWER_UPDRAFT.beamMaxTopY)
    const h = beamTop - t.deck
    const root = engine.addEntity()
    Transform.create(root, { position: { x: t.x, y: HIDDEN_Y, z: t.z } })
    const inner = makePlane(root, true, h)
    const outer = makePlane(root, false, h)
    towers.push({ x: t.x, z: t.z, deck: t.deck, top, exitSpeed: exitSpeedForDeck(t.deck, height), root, inner, outer, shown: false })
  }
  if (towers.length) console.log('[TowerUpdraft] beams registered: ' + towers.length + ' (' + towers.map(t => 'deck ' + t.deck.toFixed(2) + ' exit ' + t.exitSpeed + ' m/s').join(', ') + ')')
  if (!systemOn) {
    systemOn = true
    engine.addSystem(towerUpdraftSystem, 5, 'tower-updraft')
  }
}

export function clearTowerUpdrafts(): void {
  stopLift()
  for (const t of towers) {
    if (Transform.getOrNull(t.inner)) engine.removeEntity(t.inner)
    if (Transform.getOrNull(t.outer)) engine.removeEntity(t.outer)
    if (Transform.getOrNull(t.root)) engine.removeEntity(t.root)
  }
  towers.length = 0
  inside = false
  hasPrev = false
}

function showBeam(t: TowerBeam, on: boolean): void {
  if (t.shown === on) return
  t.shown = on
  Transform.getMutable(t.root).position.y = on ? t.deck : HIDDEN_Y
}

function stopLift(): void {
  if (!forceOn) return
  forceOn = false
  lastForce = -1
  if (forceSource !== null) {
    try { Physics.removeForceFromPlayer(forceSource) } catch (err) { console.log('[TowerUpdraft] remove force failed:', err) }
  }
}

function applyLift(force: number): void {
  if (forceSource === null) forceSource = engine.addEntity()
  const f = Math.round(force)
  if (forceOn && f === lastForce) return
  forceOn = true
  lastForce = f
  try { Physics.applyForceToPlayer(forceSource, { x: 0, y: f, z: 0 }) } catch (err) { console.log('[TowerUpdraft] force failed:', err) }
}

function playWhoosh(): void {
  if (soundEnt === null) {
    soundEnt = engine.addEntity()
    Transform.create(soundEnt, { parent: engine.CameraEntity })
  }
  AudioSource.createOrReplace(soundEnt, { audioClipUrl: TOWER_UPDRAFT.sound, playing: true, loop: false, volume: TOWER_UPDRAFT.soundVolume, global: true })
}

function towerUpdraftSystem(dt: number): void {
  if (!towers.length || dt <= 0) return
  const U = TOWER_UPDRAFT
  clock += dt
  const water = getWaterLevel()

  // Beacon visibility + pulse (material rewritten only when the quantized pulse step changes).
  const b = CONFIG.key.beacon
  const pulse = 1 - b.pulseRange * 0.5 * (1 + Math.sin(clock * b.pulseSpeed))
  const step = Math.round(pulse * 20)
  const pulseChanged = step !== lastPulseStep
  if (pulseChanged) lastPulseStep = step
  for (let i = 0; i < towers.length; i++) {
    const t = towers[i]
    showBeam(t, water <= t.deck + 0.05)
    if (t.shown && pulseChanged) {
      const f = step / 20
      Material.setPbrMaterial(t.inner, beamMat(true, f))
      Material.setPbrMaterial(t.outer, beamMat(false, f))
    }
  }

  const p = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!p) { stopLift(); inside = false; hasPrev = false; return }
  const vy = hasPrev ? (p.y - prevY) / dt : 0
  prevY = p.y
  hasPrev = true

  let hit: TowerBeam | null = null
  const r2 = U.radius * U.radius
  for (let i = 0; i < towers.length; i++) {
    const t = towers[i]
    if (water > t.deck + 0.05) continue
    const dx = p.x - t.x, dz = p.z - t.z
    if (dx * dx + dz * dz > r2) continue
    if (p.y < t.deck - U.catchBelowDeck || p.y > t.top + U.trackAboveTop) continue
    hit = t
    break
  }

  if (!hit || swimState.swimming) {
    if (inside) inside = false
    stopLift()
    return
  }

  if (!inside) {
    inside = true
    playWhoosh()
    try { Physics.applyImpulseToPlayer({ x: 0, y: U.entryKick, z: 0 }) } catch (err) { console.log('[TowerUpdraft] kick failed:', err) }
  }

  // Past the lift end (inside / above the oculus): stop pushing and let the player coast out.
  if (p.y >= hit.top - U.liftEndBelowTop) { stopLift(); return }

  const target = Math.min(U.climbSpeed, hit.exitSpeed)
  // Near the top, ease toward the exit speed so the governor has settled before the lift ends.
  const distToEnd = hit.top - U.liftEndBelowTop - p.y
  const wanted = distToEnd < 25 ? hit.exitSpeed : target
  let force = 40 + U.governorGain * (wanted - vy) * 4
  if (vy <= 0.5) force = Math.max(force, 60) // falling in or standing: overcome gravity (10) quickly
  if (force > U.maxForce) force = U.maxForce
  if (force < U.minForce) force = U.minForce
  applyLift(force)
}

