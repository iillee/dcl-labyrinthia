/**
 * Headless check: shoreline segments follow tile footprints and drop shared walkway seams,
 * and the lap textures carry long broken organic wave strokes plus a corner-arc atlas.
 *   npx tsx scripts/lap-test.ts
 */
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { CELL, MAZE_ORIGIN, Placed } from '../src/level/generator'
import { CONFIG } from '../src/config'
import { LapSeg, planLapCorners, planLapSegments, splitLapTiles, trimPieceAtConcave, assignStickySlots, setLapBarriers, LapCorner } from '../src/client/waterLapPlan'
import { tileWalkBoxes, WalkBox } from '../src/level/walkBoxes'

function tile(partial: Partial<Placed> & Pick<Placed, 'type' | 'x' | 'z'>): Placed {
  return { r: 0, y: 20, order: 0, ...partial }
}

const water = 18.4
const waterAt = () => water

const straight = tile({ type: 'straight', x: 0, z: 0 })
const neighbour = tile({ type: 'straight', x: 0, z: 1 })
const lone = planLapSegments([straight], waterAt)
const pair = planLapSegments([straight, neighbour], waterAt)

const boxes = tileWalkBoxes(straight)
const pier = boxes[0]
console.log('[lap-test] straight boxes', boxes.length, 'pier', pier)
console.log('[lap-test] lone segments', lone.length, 'pair segments', pair.length)

if (lone.length < 4) {
  console.error('[lap-test] expected a lone straight tile to expose several waterline edges')
  process.exit(1)
}
const corners = planLapCorners(lone)
if (corners.length < 4) {
  console.error('[lap-test] expected outer corners on a lone tile', corners.length)
  process.exit(1)
}
const loneLen = lone.reduce((a, s) => a + s.len, 0)
const pairLen = pair.reduce((a, s) => a + s.len, 0)
if (pairLen >= loneLen * 2 - 8) {
  console.error('[lap-test] shared seam between neighbouring tiles was not dropped', { loneLen, pairLen })
  process.exit(1)
}

const deep = planLapSegments([straight], () => straight.y - 30)
if (!deep.length) {
  console.error('[lap-test] pier waterline missing when the water is far below the deck')
  process.exit(1)
}
const deepLen = deep.reduce((a, s) => a + s.len, 0)
if (deepLen > loneLen - 20) {
  console.error('[lap-test] deep water should shrink the outline toward the pier', { deepLen, loneLen })
  process.exit(1)
}

const submerged = planLapSegments([straight], () => straight.y + 2)
if (submerged.length) {
  console.error('[lap-test] submerged decks should not lap')
  process.exit(1)
}

const origin = { x: MAZE_ORIGIN + CELL / 2, z: MAZE_ORIGIN + CELL / 2 }
const culled = planLapSegments([straight], waterAt, { x: origin.x + 400, z: origin.z, range: 20 })
if (culled.length) {
  console.error('[lap-test] distance cull failed')
  process.exit(1)
}

// --- Shoreline wave textures: long broken organic strokes + corner arc atlas ---------------------
// Minimal PNG reader (8-bit RGBA, non-interlaced) so the check needs no image library.
function readPngAlpha(file: string): { w: number; h: number; alpha: Uint8Array } {
  const buf = fs.readFileSync(file)
  let pos = 8
  let w = 0, h = 0, depth = 0, ctype = 0
  const idat: Buffer[] = []
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos)
    const type = buf.toString('ascii', pos + 4, pos + 8)
    const data = buf.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]
      if (data[12] !== 0) throw new Error(file + ': interlaced PNG not supported')
    } else if (type === 'IDAT') idat.push(data)
    pos += 12 + len
  }
  if (depth !== 8 || ctype !== 6) throw new Error(file + ': expected 8-bit RGBA')
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const bpp = 4, stride = w * bpp
  const out = new Uint8Array(w * h)
  let prev = new Uint8Array(stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0
      const b = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      let v = line[i]
      if (f === 1) v += a
      else if (f === 2) v += b
      else if (f === 3) v += (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      line[i] = v & 255
    }
    for (let x = 0; x < w; x++) out[y * w + x] = line[x * bpp + 3]
    prev = line
  }
  return { w, h, alpha: out }
}

function fail(msg: string, info?: unknown): never {
  console.error('[lap-test] ' + msg, info ?? '')
  process.exit(1)
}

const imgDir = path.join(__dirname, '..', 'assets', 'images')
const wave = readPngAlpha(path.join(imgDir, 'water-lap.png'))
const atlas = readPngAlpha(path.join(imgDir, 'water-lap-corner-atlas.png'))
for (const [name, img] of [['water-lap', wave], ['water-lap-corner-atlas', atlas]] as const) {
  const pot = (n: number) => n > 0 && (n & (n - 1)) === 0
  if (!pot(img.w) || !pot(img.h) || img.w > 1024 || img.h > 1024) fail(name + ' texture must be power-of-two and <= 1024', img)
}

// Wave stroke: long broken lines with gaps, gently wavy (not ruler straight), soft edges.
{
  const on: boolean[] = []
  const centre: number[] = []
  for (let x = 0; x < wave.w; x++) {
    let hit = false, sum = 0, wsum = 0
    for (let y = 0; y < wave.h; y++) {
      const a = wave.alpha[y * wave.w + x]
      if (a > 20) hit = true
      sum += a * y; wsum += a
    }
    on.push(hit)
    centre.push(wsum > 0 ? sum / wsum : NaN)
  }
  const runs: Array<[number, number]> = []
  for (let x = 0; x < wave.w; x++) {
    if (!on[x]) continue
    const s0 = x
    while (x + 1 < wave.w && on[x + 1]) x++
    runs.push([s0, x])
  }
  if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === wave.w - 1) {
    const last = runs.pop()!
    runs[0] = [last[0] - wave.w, runs[0][1]]
  }
  const coverage = on.filter(Boolean).length / wave.w
  const lens = runs.map(([a, b]) => b - a + 1)
  const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length)
  const cs = centre.filter(c => Number.isFinite(c))
  const wobble = Math.max(...cs) - Math.min(...cs)
  // soft edge: partially transparent pixels across the stroke
  let soft = 0, solid = 0
  for (const a of wave.alpha) { if (a > 10 && a < 180) soft++; else if (a >= 180) solid++ }
  console.log('[lap-test] wave strokes', runs.length, 'avg len px', avg.toFixed(0), 'coverage', coverage.toFixed(2),
    'wobble px', wobble.toFixed(1), 'soft/solid', (soft / Math.max(1, solid)).toFixed(2))
  if (runs.length < 2) fail('wave strokes should be broken, not one continuous border', runs.length)
  if (lens.length >= 2 && Math.max(...lens) < Math.min(...lens) * 1.3) fail('wave strokes should have uneven lengths', lens)
  if (coverage > 0.75) fail('long wave strokes should still keep clear gaps (under ~3/4 coverage)', coverage)
  if (avg < 120) fail('wave strokes should be long lines', { avg, lens })
  if (coverage > 0.9) fail('wave strokes should keep visible gaps', coverage)
  if (wobble < 4) fail('wave strokes should undulate gently, not be ruler straight', wobble)
  if (soft < solid * 0.25) fail('wave strokes should have soft edges', { soft, solid })
  // stroke centred vertically so the plane centre is the wave position
  const mid = cs.reduce((a, b) => a + b, 0) / cs.length
  if (Math.abs(mid - wave.h / 2) > 12) fail('wave stroke should be centred in its texture', mid)
}

// Corner atlas: 4x4 frames whose quarter-arc radius grows steadily, covering the wave travel range.
{
  const grid = 8, cell = atlas.w / grid // 8x8 atlas, 64 radii (0.06 m steps so thick arcs cross-fade cleanly)
  const radii: number[] = []
  for (let k = 0; k < grid * grid; k++) {
    const col = k % grid, row = Math.floor(k / grid)
    const cx = col * cell + cell / 2, cy = row * cell + cell / 2
    const rs: number[] = []
    for (let y = row * cell; y < (row + 1) * cell; y++) for (let x = col * cell; x < (col + 1) * cell; x++) {
      if (atlas.alpha[y * atlas.w + x] > 60) rs.push(Math.hypot(x + 0.5 - cx, cy - (y + 0.5)))
    }
    if (!rs.length) fail('corner atlas frame is empty', k)
    rs.sort((a, b) => a - b)
    radii.push(rs[Math.floor(rs.length / 2)] / cell * 8.0) // CORNER_SIZE = 8 m
  }
  console.log('[lap-test] corner atlas radii (m)', radii.map(r => +r.toFixed(2)).join(', '))
  for (let k = 1; k < radii.length; k++) {
    if (radii[k] <= radii[k - 1] + 0.03) fail('corner atlas radii should grow with frame index', { k, radii })
  }
  const lap = CONFIG.water.lap
  const far = lap.startDist + Math.max(lap.travel, lap.drainTravel)
  if (radii[0] > lap.startDist + 0.05) fail('corner atlas should start at the new-born wave distance', radii[0])
  if (radii[radii.length - 1] < far - 0.05) fail('corner atlas should reach the furthest wave distance', { last: radii[radii.length - 1], far })
  if (lap.waves < 2) fail('shoreline should have staggered waves', lap.waves)
  if (lap.travel < 2.5) fail('waves should travel well out into the water', lap.travel)
}


// --- Inner (concave) corners: no outer-corner arcs there, and segment ends flagged for trimming -----
{
  const turn = tile({ type: 'turn', x: 0, z: 0 })
  const tSegs = planLapSegments([turn], waterAt)
  const tCorners = planLapCorners(tSegs)
  const trimmed = tSegs.filter(s => s.trimNeg || s.trimPos)
  console.log('[lap-test] turn segments', tSegs.length, 'corners', tCorners.length, 'segments with concave ends', trimmed.length)
  if (!trimmed.length) fail('turn tile inner corner should flag adjacent segment ends for trimming')
  // Every emitted corner must be convex: exactly one diagonal quadrant solid.
  const fpBoxes = tileWalkBoxes(turn)
  const inBoxes = (x: number, z: number) => fpBoxes.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)
  for (const c of tCorners) {
    let solid = 0
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (inBoxes(c.x + sx * 0.45, c.z + sz * 0.45)) solid++
    if (solid !== 1) fail('outer-corner arc placed at a non-convex corner', { c, solid })
  }
  // The concave corner of the L: endpoints shared by two perpendicular segments where 3 quadrants are solid.
  const ends: Array<{ x: number; z: number; horiz: boolean }> = []
  for (const s of tSegs) {
    if (s.nz !== 0) { ends.push({ x: s.x - s.len / 2, z: s.z, horiz: true }); ends.push({ x: s.x + s.len / 2, z: s.z, horiz: true }) }
    else { ends.push({ x: s.x, z: s.z - s.len / 2, horiz: false }); ends.push({ x: s.x, z: s.z + s.len / 2, horiz: false }) }
  }
  let concaveFound = 0
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j]
    if (a.horiz === b.horiz || Math.hypot(a.x - b.x, a.z - b.z) > 0.2) continue
    let solid = 0
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (inBoxes(a.x + sx * 0.45, a.z + sz * 0.45)) solid++
    if (solid !== 3) continue
    concaveFound++
    if (tCorners.some(c => Math.hypot(c.x - a.x, c.z - a.z) < 0.3)) fail('outer-corner arc spawned at the concave inner corner', a)
  }
  if (!concaveFound) fail('expected the turn tile to have a concave inner corner')
  // Lone straight tile: all four outer corners still get arcs.
  const loneAgain = planLapSegments([straight], waterAt)
  if (planLapCorners(loneAgain).length < 4) fail('convex outer corners lost arcs on a lone straight tile')
}

// --- Ramps: shoreline follows the collider cross-section at the water plane ------------------------
{
  const ramp = tile({ type: 'ramp', x: 0, z: 0, r: 0 })
  const low = planLapSegments([ramp], () => ramp.y - 1)
  const mid = planLapSegments([ramp], () => ramp.y + 8)
  const span = (segs: typeof low, horiz: boolean) => {
    const vals: number[] = []
    for (const s of segs) {
      if (horiz) { vals.push(s.x - s.len / 2, s.x + s.len / 2) } else { vals.push(s.z - s.len / 2, s.z + s.len / 2) }
    }
    return vals.length ? Math.max(...vals) - Math.min(...vals) : 0
  }
  // ramp runs along Z at r=0; compare extent along Z
  const lowZ = span(low, false), midZ = span(mid, false)
  console.log('[lap-test] ramp segments low', low.length, 'mid', mid.length, 'extentZ low', lowZ.toFixed(1), 'mid', midZ.toFixed(1))
  if (!mid.length) fail('ramp with water between its low and high decks should still lap')
  if (!(midZ < lowZ - 8)) fail('ramp shoreline should shrink to where the slope meets the water', { lowZ, midZ })
  const above = planLapSegments([ramp], () => ramp.y + 23)
  if (above.length) fail('ramp fully under water should not lap', above.length)
}

// --- Look tuning: uneven strokes, fewer waves, slower cycles, wider LOD with fade -----------------
{
  const lap = CONFIG.water.lap
  if (lap.waves !== 2) fail('expected 2 staggered waves', lap.waves)
  if (lap.cycleS < 8.5 || lap.drainCycleS < 3.8) fail('wave cycles should be slower', { cycleS: lap.cycleS, drainCycleS: lap.drainCycleS })
  if (lap.rangeM < 140) fail('LOD range should be widened', lap.rangeM)
  if (!(lap.fadeStart > 0.5 && lap.fadeStart < 1)) fail('distance fade should start before the LOD edge', lap.fadeStart)
}


// --- Inner corners: world-space wave-strip endpoints must stop at the 45-degree bisector ----------
{
  type End = { x: number; z: number; horiz: boolean; sx: number; sz: number; seg: LapSeg }
  const scenes: Array<{ name: string; tiles: Placed[] }> = []
  for (const r of [0, 1, 2, 3]) scenes.push({ name: 'turn r' + r, tiles: [tile({ type: 'turn', x: 0, z: 0, r })] })
  for (const r of [0, 1, 2, 3]) scenes.push({ name: 'turn r' + r + ' + straights', tiles: [tile({ type: 'turn', x: 0, z: 0, r }), tile({ type: 'straight', x: 1, z: 0, r: 1 }), tile({ type: 'straight', x: -1, z: 0, r: 1 }), tile({ type: 'straight', x: 0, z: 1 }), tile({ type: 'straight', x: 0, z: -1 })] })
  const lap = CONFIG.water.lap
  const far = lap.startDist + Math.max(lap.travel, lap.drainTravel)
  let cornersChecked = 0, stripsChecked = 0, crossed = 0
  const seenOrients = new Set<string>()
  for (const sc of scenes) {
    const segs = planLapSegments(sc.tiles, waterAt)
    const fp = sc.tiles.flatMap(t => tileWalkBoxes(t))
    const solid = (x: number, z: number) => fp.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)
    const ends: End[] = []
    for (const s of segs) {
      if (s.nz !== 0) {
        ends.push({ x: s.x - s.len / 2, z: s.z, horiz: true, sx: 1, sz: 0, seg: s })
        ends.push({ x: s.x + s.len / 2, z: s.z, horiz: true, sx: -1, sz: 0, seg: s })
      } else {
        ends.push({ x: s.x, z: s.z - s.len / 2, horiz: false, sx: 0, sz: 1, seg: s })
        ends.push({ x: s.x, z: s.z + s.len / 2, horiz: false, sx: 0, sz: -1, seg: s })
      }
    }
    const concave: Array<{ x: number; z: number }> = []
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j]
      if (a.horiz === b.horiz || Math.hypot(a.x - b.x, a.z - b.z) > 0.2) continue
      let n = 0
      for (const qx of [-1, 1]) for (const qz of [-1, 1]) if (solid(a.x + qx * 0.45, a.z + qz * 0.45)) n++
      if (n === 3) concave.push({ x: a.x, z: a.z })
    }
    for (const tileM of [6.5, lap.tileM, 3.5]) {
      const pieces = splitLapTiles(segs, tileM)
      for (const c of concave) {
        for (let d = lap.startDist; d <= far + 1e-6; d += 0.25) {
          for (const p of pieces) {
            const horiz = p.nz !== 0
            const ax = horiz ? 1 : 0, az = horiz ? 0 : 1
            const alongP = horiz ? p.x : p.z
            const fixedP = horiz ? p.z : p.x
            const alongC = horiz ? c.x : c.z
            const fixedC = horiz ? c.z : c.x
            // Only strips whose wall line passes through this corner, within reach of it.
            if (Math.abs(fixedP - fixedC) > 0.2) continue
            const lo0 = alongP - p.len / 2, hi0 = alongP + p.len / 2
            if (alongC < lo0 - far - 0.5 || alongC > hi0 + far + 0.5) continue
            // Which side of the corner line the wall continues along the perpendicular axis.
            const perpN = horiz ? 0 : 1
            const wallSide = solid(c.x + (horiz ? 0 : 0.45), c.z + (horiz ? 0.45 : 0)) || solid(c.x - (horiz ? 0 : 0.45), c.z - (horiz ? 0.45 : 0))
            void perpN; void wallSide
            const t = trimPieceAtConcave(p, d)
            stripsChecked++
            seenOrients.add((horiz ? 'xwall' : 'zwall') + (horiz ? p.nz : p.nx))
            if (!t) continue
            const centre = alongP + t.shift
            const lo = centre - t.len / 2, hi = centre + t.len / 2
            const tol = 0.02
            // Endpoint nearest the corner, along the run, must stay at least d from the corner on the water side
            // of the corner (the run itself lies on one side; a piece spanning the corner is invalid too).
            const mid0 = (lo0 + hi0) / 2
            const side = mid0 >= alongC ? 1 : -1
            const near = side > 0 ? lo : hi
            const gap = (near - alongC) * side
            if (gap < d - tol) {
              crossed++
              if (crossed <= 5) console.log('[lap-test] crossing', sc.name, 'tileM', tileM, { d: +d.toFixed(2), horiz, gap: +gap.toFixed(2), p })
            }
          }
        }
      }
      cornersChecked += concave.length
    }
  }
  console.log('[lap-test] inner corners', cornersChecked, 'strip checks', stripsChecked, 'crossings', crossed, 'orientations', [...seenOrients].join(','))
  if (!cornersChecked) fail('no concave corners found to test')
  if (crossed) fail('wave strips cross the inner-corner bisector or enter the perpendicular wall', crossed)
  if (seenOrients.size < 4) fail('inner-corner test should cover X and Z walls with both normal signs', [...seenOrients])
}


// --- Sticky pool slots: moving the player must not reshuffle in-range pieces onto other entities ---
{
  const key = (s: LapSeg) => s.x.toFixed(2) + ',' + s.z.toFixed(2) + ',' + s.nx + ',' + s.nz
  const tilesAll: Placed[] = []
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) tilesAll.push(tile({ type: (x + z) % 3 === 0 ? 'turn' : 'straight', x, z, r: (x * 3 + z) & 3 }))
  const slots: Array<string | null> = new Array(CONFIG.water.lap.pool).fill(null)
  let prev = new Map<string, number>()
  let moves = 0, reshuffles = 0, seen = 0
  const piecesSeen: number[] = []
  for (let step = 0; step < 40; step++) {
    const px = MAZE_ORIGIN + CELL * 0.5 + step * 2.3
    const pz = MAZE_ORIGIN + CELL * 0.5 + Math.sin(step * 0.4) * 20
    const edges = planLapSegments(tilesAll, waterAt, { x: px, z: pz, range: CONFIG.water.lap.rangeM })
    const cands = splitLapTiles(edges, CONFIG.water.lap.tileM)
      .sort((a, b) => ((a.x - px) ** 2 + (a.z - pz) ** 2) - ((b.x - px) ** 2 + (b.z - pz) ** 2))
      .slice(0, slots.length)
    const assigned = assignStickySlots(slots, cands, key)
    const now = new Map<string, number>()
    assigned.forEach((s, i) => { if (s) now.set(key(s), i) })
    piecesSeen.push(cands.length)
    for (const [k, i] of prev) {
      if (!now.has(k)) continue
      seen++
      if (now.get(k) !== i) reshuffles++
    }
    if (new Set([...now.values()]).size !== now.size) fail('two pieces assigned to one slot')
    prev = now
    moves++
  }
  console.log('[lap-test] sticky slots: moves', moves, 'kept pieces checked', seen, 'reshuffles', reshuffles, 'pieces/step', Math.min(...piecesSeen) + '..' + Math.max(...piecesSeen), 'repeat m', CONFIG.water.lap.tileM)
  if (!seen) fail('sticky slot test saw no persistent pieces')
  if (reshuffles) fail('moving the player reshuffled in-range pieces onto different pool slots', reshuffles)
}


// --- Enclosed water: cisterns / closed-off courtyards get no ripples, the outer shore still does ------
{
  const four: Placed[] = []
  for (let x = 0; x <= 1; x++) for (let z = 0; z <= 1; z++) four.push(tile({ type: 'cross', x, z }))
  const hx = MAZE_ORIGIN + CELL, hz = MAZE_ORIGIN + CELL // lattice corner framed by the four tiles
  const inHole = (x: number, z: number) => Math.abs(x - hx) < CELL / 2 - 1 && Math.abs(z - hz) < CELL / 2 - 1
  for (const wy of [18.4, 8]) {
    setLapBarriers([])
    const segs = planLapSegments(four, () => wy)
    const inner = segs.filter(s => inHole(s.x + s.nx * 0.35, s.z + s.nz * 0.35))
    const corners = planLapCorners(segs)
    const innerCorners = corners.filter(c => inHole(c.x + c.ox * 0.5, c.z + c.oz * 0.5))
    console.log('[lap-test] enclosed courtyard wy', wy, 'segments', segs.length, 'inner', inner.length, 'corners', corners.length, 'inner corners', innerCorners.length)
    if (wy === 18.4) {
      if (inner.length) fail('closed courtyard should have zero inner shoreline segments', inner.length)
      if (innerCorners.length) fail('closed courtyard should have zero inner corners', innerCorners.length)
      if (segs.length < 8) fail('outer perimeter of the courtyard ring should still lap', segs.length)
      if (corners.length < 4) fail('outer corners of the courtyard ring should still get arcs', corners.length)
    } else {
      const walls: WalkBox[] = [
        { x0: hx - CELL / 2, x1: hx - CELL / 2 + 4, z0: hz - CELL / 2, z1: hz + CELL / 2 },
        { x0: hx + CELL / 2 - 4, x1: hx + CELL / 2, z0: hz - CELL / 2, z1: hz + CELL / 2 },
        { x0: hx - CELL / 2, x1: hx + CELL / 2, z0: hz - CELL / 2, z1: hz - CELL / 2 + 4 },
        { x0: hx - CELL / 2, x1: hx + CELL / 2, z0: hz + CELL / 2 - 4, z1: hz + CELL / 2 },
      ]
      console.log('[lap-test]   open arches: inner segments', inner.length)
      setLapBarriers(walls)
      const sealed = planLapSegments(four, () => wy)
      const sealedInner = sealed.filter(s => inHole(s.x + s.nx * 0.35, s.z + s.nz * 0.35))
      const sealedCorners = planLapCorners(sealed).filter(c => inHole(c.x + c.ox * 0.5, c.z + c.oz * 0.5))
      console.log('[lap-test]   sealed by cistern walls: segments', sealed.length, 'inner', sealedInner.length, 'inner corners', sealedCorners.length)
      if (sealedInner.length) fail('cistern sealed by arch-infill walls should have zero inner shoreline segments', sealedInner.length)
      if (sealedCorners.length) fail('cistern sealed by arch-infill walls should have zero inner corners', sealedCorners.length)
      if (!sealed.length) fail('outer shore should still lap around a sealed cistern')
      setLapBarriers([])
    }
  }
  if (planLapSegments([straight], waterAt).length !== lone.length) fail('open-sea shoreline changed', planLapSegments([straight], waterAt).length)
}


// --- Narrow gaps: two facing outer corners closer than the waves reach must not spawn doubled arcs ----
{
  const reach = CONFIG.water.lap.startDist + Math.max(CONFIG.water.lap.travel, CONFIG.water.lap.drainTravel) + CONFIG.water.lap.band / 2
  const facingPairs = (corners: LapCorner[], limit: number) => {
    let n = 0
    for (let i = 0; i < corners.length; i++) for (let j = i + 1; j < corners.length; j++) {
      const a = corners[i], b = corners[j]
      const vx = b.x - a.x, vz = b.z - a.z
      const d = Math.hypot(vx, vz)
      if (d < 0.05 || d >= limit) continue
      if ((a.ox * vx + a.oz * vz) / d > 0.3 && -(b.ox * vx + b.oz * vz) / d > 0.3) n++
    }
    return n
  }
  let cases = 0, doubled = 0, keptCorners = 0
  const types = ['straight', 'turn', 'cross', 'end', 'ramp']
  for (const wy of [19.5, 18.4, 16, 13, 10, 8, 6]) {
    for (const a of types) for (const b of types) for (const ra of [0, 1, 2, 3]) for (const rb of [0, 1, 2, 3]) for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const tiles = [tile({ type: a, x: 0, z: 0, r: ra }), tile({ type: b, x: dx, z: dz, r: rb })]
      const corners = planLapCorners(planLapSegments(tiles, () => wy))
      cases++
      keptCorners += corners.length
      doubled += facingPairs(corners, 2 * reach + 0.3)
    }
  }
  // The narrow-gap case itself: two straights end to end with tapered arms at water 10 (gap ~4.9 m).
  const gapTiles = [tile({ type: 'straight', x: 0, z: 0 }), tile({ type: 'straight', x: 0, z: 1 })]
  const gapSegs = planLapSegments(gapTiles, () => 10)
  const gapCorners = planLapCorners(gapSegs)
  console.log('[lap-test] narrow gaps: cases', cases, 'doubled facing arc pairs', doubled, 'gap case segments', gapSegs.length, 'corners', gapCorners.length)
  if (doubled) fail('facing outer-corner arcs across a narrow gap still double up', doubled)
  if (gapSegs.length < 4) fail('narrow gap walls should still get straight shoreline waves', gapSegs.length)
  if (planLapCorners(planLapSegments([straight], waterAt)).length < 4) fail('lone tile outer corners should keep their arcs')
}

console.log('[lap-test] ok')
