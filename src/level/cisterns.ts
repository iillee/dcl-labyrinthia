/**
 * cisterns.ts — arch-infill walls around framed multi-hole cistern chambers, each with its own water plane.
 *
 * Supports two cistern feels:
 * Every cistern pool (formerly 'shallow' halls and 'deep' basins alike) now uses the same water as the open sea (Luke, Dec 27):
 * the 80% top surface + 3 lower water planes (LAYERED_WATER) and an invisible swim collider at SWIM_DEPTH below the pool surface.
 * The old visible stone floor of the shallow halls is gone: seen through the 80% top it washed the pool colour out.
 * Upper-layer tile piers dropping into the chamber interior are preserved (Basilica Cistern vibe).
 */
import {
  engine, Entity, Transform, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers,
  LoadingState, ColliderLayer, MeshCollider,
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { TILE_SCALE, MIN_Y } from './generator'
import { tileMaterial } from './render'
import { CisternPick } from './cisternPick'
import { spawnStillWater, spawnPoolLayers, SWIM_DEPTH, setPoolSurfaces } from '../client/water'
import { cisternWallBox, setLapBarriers, setLapPools } from '../client/waterLapPlan'
import { onThemeChange } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'

const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER
/** Deck top above a tile origin (native 0.25 at TILE_SCALE), as in waterLevel.ts. */
const DECK_TOP = 0.25 * TILE_SCALE
/** Gap from a deck top to the stage sea water just below it: lowest deck top (MIN_Y + DECK_TOP = 3.38) - CONFIG.water.y (1.58) = 1.80 m.
 *  Measured on seeds 10175 / 515007 / 12345: every cistern deck sits exactly 1.800 m above the stage water below it. */
export const SEA_DECK_GAP = MIN_Y + DECK_TOP - CONFIG.water.y
/** Water height of a cistern pool: the same elevation as the stage sea water beside its deck (Luke, Dec 27),
 *  i.e. SEA_DECK_GAP (1.80 m) below the rim. Replaces the old 0.5 m (shallow halls) / 1.2 m (deep basins) drops. */
export function cisternWaterY(c: { walkTopY: number }): number {
  return c.walkTopY - SEA_DECK_GAP
}

export type { CisternPick }

let ents: Entity[] = []
let pending: Entity[] = []
let walls: Entity[] = []
let pumpOn = false

const poolWaterY = cisternWaterY

function pumpWalls(): void {
  pending = pending.filter(e => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = MASK
      deferThemePaint(e, () => {
        if (GltfContainer.getOrNull(e)) GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src, false, Transform.getOrNull(e)?.position.y) }] })
      })
      return false
    }
    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR
  })
  if (!pending.length) {
    engine.removeSystem('cistern-wall-colliders')
    pumpOn = false
  }
}

function spawnWall(w: CisternPick['walls'][number]): void {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create(w.x, w.y, w.z),
    rotation: Quaternion.fromEulerDegrees(0, w.r * 90, 0),
    scale: Vector3.create(TILE_SCALE, TILE_SCALE, TILE_SCALE),
  })
  GltfContainer.create(e, { src: CONFIG.cisterns.src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src, false, w.y) }] })
  ents.push(e)
  walls.push(e)
  pending.push(e)
  if (!pumpOn) {
    pumpOn = true
    engine.addSystem(pumpWalls, 1, 'cistern-wall-colliders')
  }
}

function spawnPool(pick: CisternPick): void {
  const y = poolWaterY(pick)
  for (const p of pick.pools) {
    // Same layered water as the open sea: 80% top surface + 3 lower planes (1.1 / 2.1 / 3.1 m below, bottom one opaque).
    ents.push(spawnStillWater(p.x, y, p.z, p.sx, p.sz))
    ents.push(...spawnPoolLayers(p.x, y, p.z, p.sx, p.sz))
    // Invisible swim floor, top at SWIM_DEPTH (1.45 m) below the pool surface, like the sea swim floor. No visible floor.
    const floor = engine.addEntity()
    Transform.create(floor, {
      position: Vector3.create(p.x, y - SWIM_DEPTH - 0.5, p.z),
      scale: Vector3.create(p.sx, 1, p.sz),
    })
    MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
    ents.push(floor)
  }
}

// d20 theme swap: repaint loaded cistern walls (pool water follows the theme through water.ts themedWater).
onThemeChange(() => {
  walls = walls.filter(e => Transform.getOrNull(e))
  for (const e of walls) {
    // Paint now; pumpWalls() repaints loading walls with the current theme when they finish.
    if (!GltfContainer.getOrNull(e)) continue
    deferThemePaint(e, () => {
      if (!GltfContainer.getOrNull(e)) return
      GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src, false, Transform.getOrNull(e)?.position.y) }] })
    })
  }
})
let deferredCisterns: CisternPick[] = []

export function clearCisterns(): void {
  deferredCisterns = []
  setLapBarriers([])
  setLapPools([])
  for (const e of ents) if (Transform.getOrNull(e)) engine.removeEntity(e)
  setPoolSurfaces([])
  ents = []
  walls = []
  pending = []
  if (pumpOn) {
    engine.removeSystem('cistern-wall-colliders')
    pumpOn = false
  }
}

/** Wall framed multi-hole cisterns and give each its own layered water (same setup for every pool). */
export function placeCisterns(picks: CisternPick[], minY = -Infinity): void {
  clearCisterns()
  setPoolSurfaces(picks.flatMap(c => c.pools.map(p => ({ ...p, y: poolWaterY(c) }))))
  setLapPools(picks.flatMap(c => c.pools.map(p => ({ ...p, y: poolWaterY(c) }))))
  setLapBarriers(picks.flatMap(c => c.walls.map(w => cisternWallBox(w, TILE_SCALE))))
  for (const pick of picks) {
    if (poolWaterY(pick) >= minY) {
      for (const w of pick.walls) spawnWall(w)
      spawnPool(pick)
    } else {
      deferredCisterns.push(pick)
    }
  }
  const bits = picks.map(p => `(${p.center.x.toFixed(0)},${p.center.z.toFixed(0)} L${p.deckLevel} x${p.holes.length} ${p.kind ?? 'deep'} pil=${p.pillars ?? 0} y${poolWaterY(p).toFixed(1)})`)
  console.log(`[Cisterns] ${picks.length} pools, own water (ignores level drain): ${bits.join(' ') || 'none'}`)
}

/** Stream deferred cistern pools/walls whose water sits at or above minY. */
export function revealCisternsDownTo(minY: number): number {
  if (!deferredCisterns.length) return 0
  const keep: CisternPick[] = []
  let n = 0
  for (const c of deferredCisterns) {
    if (poolWaterY(c) >= minY) {
      for (const w of c.walls) spawnWall(w)
      spawnPool(c)
      n++
    } else {
      keep.push(c)
    }
  }
  deferredCisterns = keep
  return n
}
