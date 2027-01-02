/**
 * gullRoofs.ts - tower and hut roofs as the gulls see them: a flat rim 4 m wide around the lift opening to land on, and a
 * solid dome below it to fly around. Measured from the models, so every tower height works. No engine.
 */
import { architectureMesh } from './architectureMesh'
import { addObstacle, addTilePerches, SeagullWorld } from './seagullBrain'

const ROOF = /\/infill\/(?:tower05|orb-hut-peak)-/
/** Half width of the dome (native units) from this far below the top of the roof upwards. */
const DOME: readonly (readonly [below: number, half: number])[] = [[19, 15], [14, 13], [10, 10], [4, 7]]
/** Half width of the rim and of the opening in it. */
const RIM = 7, OPENING = 5

/** Top of a quarter of a roof, and the corner of its tile where the middle of the tower is. */
const shapes = new Map<string, { top: number; cx: number; cz: number } | null>()
function shapeOf(src: string): { top: number; cx: number; cz: number } | null {
  let s = shapes.get(src)
  if (s !== undefined) return s
  s = null
  const mesh = ROOF.test(src) ? architectureMesh(src) : null
  if (mesh) {
    const top = mesh.hi[1], t = mesh.tri
    let x = 0, z = 0, n = 0
    for (let i = 0; i < t.length; i += 3) if (t[i + 1] > top - 0.05) { x += t[i]; z += t[i + 2]; n++ }
    s = { top, cx: x / n > 16 ? 32 : 0, cz: z / n > 16 ? 32 : 0 }
  }
  shapes.set(src, s)
  return s
}

/** Register this model if it is a quarter of a tower or hut. */
export function addGullRoof(world: SeagullWorld, src: string, x: number, y: number, z: number, scale: number, qy: number, qw: number, entity: number, parent: number): boolean {
  const s = shapeOf(src)
  if (!s) return false
  const a = (c: number, near: number, far: number): [number, number] => c ? [c - far, c - near] : [near, far]
  const rimX = a(s.cx, OPENING, RIM), rimZ = a(s.cz, OPENING, RIM), sideX = a(s.cx, 0, OPENING), sideZ = a(s.cz, 0, OPENING)
  const cos = Math.round(1 - 2 * qy * qy), sin = Math.round(2 * qy * qw)
  addTilePerches(world, src, x, y, z, scale, qy, qw, entity, parent, { top: s.top, x: x + (cos * s.cx + sin * s.cz) * scale, z: z + (-sin * s.cx + cos * s.cz) * scale, patches: [[...rimX, ...sideZ], [...sideX, ...rimZ]] })
  const box = (half: number, y0: number, y1: number): void => {
    const [ax, bx] = a(s.cx, 0, half), [az, bz] = a(s.cz, 0, half)
    const x0 = x + (cos * ax + sin * az) * scale, x1 = x + (cos * bx + sin * bz) * scale, z0 = z + (-sin * ax + cos * az) * scale, z1 = z + (-sin * bx + cos * bz) * scale
    addObstacle(world, { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: y + y0 * scale, y1: y + y1 * scale, z0: Math.min(z0, z1), z1: Math.max(z0, z1) })
  }
  box(17, 0.25, s.top - DOME[0][0])
  DOME.forEach(([below, half], i) => box(half, s.top - below, i + 1 < DOME.length ? s.top - DOME[i + 1][0] : s.top))
  return true
}
