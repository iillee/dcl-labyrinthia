/**
 * cisterns.ts — arch-infill walls around fully framed deck holes, each with its own water plane.
 *
 * A cistern starts as a 4-sided level hole (voids.ts): the square between four tiles. Neighbouring holes
 * on the same deck join into one larger cistern. Walls go on the outer arches only; a shared side stays
 * open, and the water continues under that walkway. The cistern water uses the same look as the level sea,
 * fills each enclosed hole, and catches the shared lily pads as the sea drains. The plane is independent of setWaterDrainStage;
 * draining a cistern later is a separate step. Bowl holes are left open.
 *
 * Infill GLB (assets/models/archinfill/arch-infill.glb), tiles32 native, placed at TILE_SCALE.
 * The engine mirrors glTF X, same as the tile colliders: the back face sits on local x = 0 and the
 * moulding runs to local x = -10. Length is along Z, deck origin like the other tiles.
 * Body is tinted with the same tileMaterial terracotta as the walkways.
 */
import {
  engine, Entity, Transform, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers,
  LoadingState, ColliderLayer, MeshCollider,
} from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { TILE_SCALE } from './generator'
import { tileMaterial } from './render'
import { CisternPick } from './cisternPick'
import { spawnStillWater, SWIM_DEPTH, setPoolSurfaces } from '../client/water'
import { cisternWallBox, setLapBarriers } from '../client/waterLapPlan'
import { onThemeChange } from '../client/themeState'

const MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER

export type { CisternPick }

let ents: Entity[] = []
let pending: Entity[] = []
let walls: Entity[] = []
let pumpOn = false

function pumpWalls(): void {
  pending = pending.filter(e => {
    const g = GltfContainer.getOrNull(e)
    if (!g) return false
    const st = GltfContainerLoadingState.getOrNull(e)?.currentState
    if (st === LoadingState.FINISHED) {
      const m = GltfContainer.getMutable(e)
      m.visibleMeshesCollisionMask = 0
      m.invisibleMeshesCollisionMask = MASK
      GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src) }] })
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
  GltfNodeModifiers.create(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src) }] })
  ents.push(e)
  walls.push(e)
  pending.push(e)
  if (!pumpOn) {
    pumpOn = true
    engine.addSystem(pumpWalls, 1, 'cistern-wall-colliders')
  }
}

function spawnPool(pick: CisternPick): void {
  const y = pick.walkTopY - CONFIG.cisterns.waterDrop
  for (const p of pick.pools) {
    ents.push(spawnStillWater(p.x, y, p.z, p.sx, p.sz))
    // The scene-wide swim floor drains away. Keep a floor below each local patch.
    const floor = engine.addEntity()
    Transform.create(floor, {
      position: Vector3.create(p.x, y - SWIM_DEPTH - 0.5, p.z),
      scale: Vector3.create(p.sx, 1, p.sz),
    })
    MeshCollider.setBox(floor, ColliderLayer.CL_PHYSICS)
    ents.push(floor)
  }
}

// d20 theme swap: repaint loaded cistern walls; walls still loading are repainted by pumpWalls (tileMaterial reads the theme).
onThemeChange(() => {
  walls = walls.filter(e => Transform.getOrNull(e))
  for (const e of walls) {
    if (pending.includes(e) || !GltfContainer.getOrNull(e)) continue
    GltfNodeModifiers.createOrReplace(e, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, CONFIG.cisterns.src) }] })
  }
})

export function clearCisterns(): void {
  setLapBarriers([])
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

/** Wall a few framed holes and give each its own water. Call after the tiles and bowls exist. */
export function placeCisterns(picks: CisternPick[]): void {
  clearCisterns()
  setPoolSurfaces(picks.flatMap(c => c.pools.map(p => ({ ...p, y: c.walkTopY - CONFIG.cisterns.waterDrop }))))
  // Arch-infill walls seal cisterns off from the open sea: shoreline ripples skip enclosed water.
  setLapBarriers(picks.flatMap(c => c.walls.map(w => cisternWallBox(w, TILE_SCALE))))
  for (const pick of picks) {
    for (const w of pick.walls) spawnWall(w)
    spawnPool(pick)
  }
  const bits = picks.map(p => `(${p.center.x.toFixed(0)},${p.center.z.toFixed(0)} L${p.deckLevel} x${p.holes.length} y${(p.walkTopY - CONFIG.cisterns.waterDrop).toFixed(1)})`)
  console.log(`[Cisterns] ${picks.length} pools, own water (ignores level drain): ${bits.join(' ') || 'none'}`)
}
