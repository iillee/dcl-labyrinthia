/**
 * Pure under-tile collider box computation (no @dcl/sdk/ecs imports), shared between
 * the offline prebuild script and runtime. Mirrors underTileColliders.ts exactly.
 */

type Rect = [number, number, number, number]
type Band = { top: number; bottom: number; rects: Rect[] }

const PIER: Rect = [11, 21, 11, 21]

const STRAIGHT: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const CROSS: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32], [21, 32, 11, 21], [0, 11, 11, 21]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26], [21, 26, 11, 21], [6, 11, 11, 21]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23], [21, 23, 11, 21], [9, 11, 11, 21]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5], [21, 21.5, 11, 21], [10.5, 11, 11, 21]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const FORK: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 32], [0, 11, 11, 21]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26], [5.9, 11, 11, 21]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23], [8.8, 11, 11, 21]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5], [10.5, 11, 11, 21]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const TURN: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 32, 11, 20.84], [11, 20.84, 20.84, 32]] },
  { top: -4.3, bottom: -6, rects: [[11, 26.09, 11, 20.84], [11, 20.84, 20.84, 26.09]] },
  { top: -6, bottom: -9, rects: [[11, 23.14, 11, 20.84], [11, 20.84, 20.84, 23.14]] },
  { top: -9, bottom: -12, rects: [[11, 21.5, 11, 20.84], [11, 20.84, 20.84, 21.5]] },
  { top: -12, bottom: -15.5, rects: [[11, 20.84, 11, 20.84]] },
]
const RAMP: Band[] = [
  { top: -12, bottom: -14, rects: [[11, 21, 11, 21]] },
  { top: -14, bottom: -15.5, rects: [PIER] },
]
const TRANS_B: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 27]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 6, 26]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.5, 21.5]] },
  { top: -12, bottom: -15.5, rects: [PIER] },
]
const TRANS_A: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 31.8], [21, 27, 27.17, 37]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 5.78, 26.02], [21.75, 27, 27.17, 37]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23.12], [25, 27, 27.17, 37]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.41, 21.39], [26.5, 27, 27.17, 37]] },
  { top: -12, bottom: -15.5, rects: [[11, 21, 10.98, 20.81]] },
]
const TRANS_A_MIRROR: Band[] = [
  { top: -2, bottom: -4.3, rects: [[11, 21, 0, 31.8], [5, 11, 27.17, 37]] },
  { top: -4.3, bottom: -6, rects: [[11, 21, 5.78, 26.02], [5, 10.25, 27.17, 37]] },
  { top: -6, bottom: -9, rects: [[11, 21, 9, 23.12], [5, 7, 27.17, 37]] },
  { top: -9, bottom: -12, rects: [[11, 21, 10.41, 21.39], [5, 5.5, 27.17, 37]] },
  { top: -12, bottom: -15.5, rects: [[11, 21, 10.98, 20.81]] },
]

function bandsFor(src: string): { bands: Band[]; pier: Rect } | null {
  const name = src.split('/').pop() ?? ''
  if (name.includes('ruin')) return null
  if (name.includes('transition-a-mirror')) return { bands: TRANS_A_MIRROR, pier: [11, 21, 10.98, 20.81] }
  if (name.includes('transition-a')) return { bands: TRANS_A, pier: [11, 21, 10.98, 20.81] }
  if (name.includes('transition-b')) return { bands: TRANS_B, pier: PIER }
  if (name.includes('ramp')) return { bands: RAMP, pier: PIER }
  if (name.includes('cross')) return { bands: CROSS, pier: PIER }
  if (name.includes('fork')) return { bands: FORK, pier: PIER }
  if (name.includes('turn')) return { bands: TURN, pier: [11, 20.84, 11, 20.84] }
  if (name.includes('tile32-cap')) return {
    bands: [
      { top: -2, bottom: -4.3, rects: [[11, 21, 11, 32]] },
      { top: -4.3, bottom: -15.5, rects: [PIER] },
    ],
    pier: PIER,
  }
  if (name.includes('straight')) return { bands: STRAIGHT, pier: PIER }
  return null
}

const r3 = (v: number) => Math.round(v * 1000) / 1000

/**
 * Returns flat [cx, cy, cz, sx, sy, sz, ...] local-space collider boxes for a tile,
 * clipped at world y = 0.02, matching addUnderTileColliders() exactly.
 */
export function computeUnderTileBoxes(src: string, parentY: number, scale = 1): number[] {
  if (!src.includes('tiles32_shortcol/')) return []
  const spec = bandsFor(src)
  if (!spec) return []
  const floorLocal = (0.02 - parentY) / scale
  const out: number[] = []
  const push = (r: Rect, yTop: number, yBottom: number) => {
    const bottom = Math.max(yBottom, floorLocal)
    if (yTop - bottom < 0.02) return
    out.push(
      r3((r[0] + r[1]) / 2),
      r3((yTop + bottom) / 2),
      r3((r[2] + r[3]) / 2),
      r3(r[1] - r[0]),
      r3(yTop - bottom),
      r3(r[3] - r[2]),
    )
  }
  for (const b of spec.bands) for (const r of b.rects) push(r, b.top, b.bottom)
  push(spec.pier, -15.5, -1e6)
  return out
}
