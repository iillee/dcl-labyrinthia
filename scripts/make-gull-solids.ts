/**
 * Writes src/data/gullSolids.json: every building model as a few boxes (native units), for the gulls to fly around
 * (level/gullSolids.ts). Run again when a tile, tower, hut or wall model changes: npx tsx scripts/make-gull-solids.ts
 */
import { writeFileSync } from 'node:fs'
import { MOSS_MESH_INDEX } from '../src/client/mossEdges'
import { architectureMesh, archInside, archInstance } from '../src/level/architectureMesh'

/** Cells of 1 x 1 unit (2 m in the world) across, 2 x 2 for towers and huts; upwards the cells follow the heights at which the model changes. */
const SHRINK = 0.04
const shapes: number[][] = [], models: Record<string, number> = {}, done = new Map<number, number>()
for (const [src, mesh] of Object.entries(MOSS_MESH_INDEX)) {
  if (done.has(mesh)) { models[src] = done.get(mesh)!; continue }
  const m = architectureMesh(src)!, t = m.tri, at = archInstance(src, 0, 1000, 0, 0, 1)!
  const C = /tower05|orb-hut/.test(src) ? 2 : 1, down = (v: number) => Math.floor((v + SHRINK) / C) * C
  const x0 = down(m.lo[0]), z0 = down(m.lo[2]), nx = Math.ceil((m.hi[0] - SHRINK - x0) / C), nz = Math.ceil((m.hi[2] - SHRINK - z0) / C)
  const ys: number[] = []
  for (const y of [...new Set(Array.from({ length: t.length / 3 }, (_, i) => t[i * 3 + 1]))].sort((a, b) => a - b)) if (!ys.length || y - ys[ys.length - 1] > 0.7) ys.push(y)
  ys[ys.length - 1] = m.hi[1]
  const ny = ys.length - 1, full = new Uint8Array(nx * ny * nz), cell = (x: number, y: number, z: number) => (y * nz + z) * nx + x
  // Inside the model, or with a face of it running through the cell.
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++)
    if ([[0.5, 0.5], [0.2, 0.3], [0.7, 0.8]].filter(([a, b]) => archInside(at, [x0 + (x + a) * C, 1000 + ys[y] + (ys[y + 1] - ys[y]) * (0.3 + a * 0.4), z0 + (z + b) * C])).length > 1) full[cell(x, y, z)] = 1
  for (let i = 0; i < t.length; i += 9) {
    const p = (a: number, b: number, k: number) => t[i + k] + (t[i + 3 + k] - t[i + k]) * a + (t[i + 6 + k] - t[i + k]) * b
    const size = Math.max(Math.hypot(t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]), Math.hypot(t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2])), n = Math.ceil(size / 0.3)
    for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
      const q = [0, 1, 2].map(k => p(a / n, b / n, k)), fx = (q[0] - x0) / C, fz = (q[2] - z0) / C
      const edge = (v: number) => Math.abs(v - Math.round(v)) < SHRINK
      if (edge(fx) || edge(fz)) continue // on the border of two cells: the inside test decides
      const y = ys.findIndex((v, k) => k < ny && q[1] > v + SHRINK && q[1] < ys[k + 1] - SHRINK)
      if (y >= 0) full[cell(Math.floor(fx), y, Math.floor(fz))] = 1
    }
  }
  // The biggest box at each free corner, tallest first.
  const boxes: number[] = []
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    if (full[cell(x, y, z)] !== 1) continue
    const all = (x1: number, y1: number, z1: number) => { for (let j = y; j < y1; j++) for (let k = z; k < z1; k++) for (let i = x; i < x1; i++) if (!full[cell(i, j, k)]) return false; return true }
    let best = [0, x + 1, y + 1, z + 1]
    for (const order of ['xzy', 'zxy', 'yxz', 'yzx']) {
      const e = { x: x + 1, y: y + 1, z: z + 1 }, max = { x: nx, y: ny, z: nz }
      for (const k of order as unknown as Iterable<'x' | 'y' | 'z'>) while (e[k] < max[k] && all(...(Object.values({ ...e, [k]: e[k] + 1 }) as [number, number, number]))) e[k]++
      const v = (e.x - x) * (e.z - z) * (ys[e.y] - ys[y]); if (v > best[0]) best = [v, e.x, e.y, e.z]
    }
    for (let j = y; j < best[2]; j++) for (let k = z; k < best[3]; k++) for (let i = x; i < best[1]; i++) full[cell(i, j, k)] = 2
    boxes.push(...[x0 + x * C, x0 + best[1] * C, ys[y], ys[best[2]], z0 + z * C, z0 + best[3] * C].map(v => Math.round(v * 100) / 100))
  }
  done.set(mesh, shapes.length); models[src] = shapes.length; shapes.push(boxes)
}
// The end piece is half a straight one.
const whole = shapes[models['assets/models/tiles32_shortcol/tile32-straight.glb']], half: number[] = []
for (let i = 0; i < whole.length; i += 6) { const b = whole.slice(i, i + 6); b[4] = Math.max(b[4], 11); if (b[5] > b[4]) half.push(...b) }
models['assets/models/tiles32_shortcol/tile32-cap.glb'] = shapes.length; shapes.push(half)
const file = 'src/data/gullSolids.json'
writeFileSync(file, JSON.stringify({ shapes, models }))
console.log(`${file}: ${Object.keys(models).length} models, ${shapes.length} shapes, ${shapes.map(s => s.length / 6).sort((a, b) => b - a).join(' ')} boxes`)
