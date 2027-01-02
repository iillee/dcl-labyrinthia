/**
 * gullSolids.ts - every tile, tower, hut and wall as the gulls see it: a few boxes that follow its real shape, piers, arches
 * and all (data/gullSolids.json, made by scripts/make-gull-solids.ts). No engine.
 */
import data from '../data/gullSolids.json'
import { quarterRotate, architectureSrc } from './architectureMesh'
import { addObstacle, ObstacleBox, Solids } from './seagullBrain'

const { shapes, models } = data as { shapes: number[][]; models: Record<string, number> }
function shapeOf(src: string): number[] | null {
  const own = architectureSrc(src), i = models[own] ?? (own.includes('/archinfill/') ? models['assets/models/archinfill/arch-infill.glb'] : undefined)
  return i === undefined ? null : shapes[i]
}

/** Register a model at a quarter turn. False if its shape is unknown. */
export function addGullSolids(world: Solids, src: string, x: number, y: number, z: number, yaw: number, scale: number): boolean {
  const s = shapeOf(src), r = Math.round(yaw / 90)
  if (!s) return false
  for (let i = 0; i < s.length; i += 6) {
    const [ax, az] = quarterRotate(s[i] * scale, s[i + 4] * scale, r), [bx, bz] = quarterRotate(s[i + 1] * scale, s[i + 5] * scale, r)
    const b: ObstacleBox = { x0: x + Math.min(ax, bx), x1: x + Math.max(ax, bx), y0: y + s[i + 2] * scale, y1: y + s[i + 3] * scale, z0: z + Math.min(az, bz), z1: z + Math.max(az, bz) }
    addObstacle(world, b)
  }
  return true
}

/** The solids of a whole level, made once. */
export function gullSolidsFor(parts: readonly { src: string; x: number; y: number; z: number; yaw: number; scale: number }[]): Solids {
  const s: Solids = { obstacles: [], grid: new Map(), maxY: -Infinity }
  for (const p of parts) addGullSolids(s, p.src, p.x, p.y, p.z, p.yaw, p.scale)
  return s
}
