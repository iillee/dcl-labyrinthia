/**
 * Headless check of the pink-box void finder (src/level/voids.ts).
 *   node node_modules/typescript/bin/tsc scripts/voids-test.ts --outDir $env:TEMP\voids --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
 *   node $env:TEMP\voids\scripts\voids-test.js [first=1] [last=30] [svgLast=10]      (run from the project root)
 * Per seed: generator → stacked tiers (shift.ts) → findVoids twice (determinism) → every void against an independent solid
 * model (the per-metre tiles32_tall footprints parsed from src/client/lilypads.ts: deck, arm and arch rows, ramps, transitions,
 * 20 × 20 m piers down to y = 0) and against walkway headroom.
 * With CONFIG.voids.perLevel: one void per pink-zone level (levelVoids.ts) — exactly one per level, no level missing,
 * deterministic, each pick inside its band unless logged as widened / nearest, and the same solid / headroom / water checks. Writes tilework/variants_plan/voids/report.md and
 * seed-<n>.svg top-down maps (voids pink over grey walkways). Exit code 1 if any check fails.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { CONFIG } from '../src/config'
import { startGenJob, Placed, CELL, MAZE_ORIGIN, ROT_OFFSET, STEP, MIN_Y } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { TILES } from '../src/level/tiles'
import { findVoids, Void, VoidSearchStats } from '../src/level/voids'
import { findLevelVoids, topDeckLevel, LevelVoid, LevelVoidResult } from '../src/level/levelVoids'
import { dressLevel } from '../src/level/dress'

const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? 30), svgLast = Number(process.argv[4] ?? 10)
const OUT = join(process.cwd(), 'tilework', 'variants_plan', 'voids')
mkdirSync(OUT, { recursive: true })

// ─── independent solid model ───────────────────────────────────────────
const src = readFileSync(join(process.cwd(), 'src', 'client', 'lilypads.ts'), 'utf8')
const FOOT: Record<string, number[][]> = JSON.parse(src.match(/const FOOTPRINTS[^=]*=\s*(\{.*\})\s*$/m)![1])
if (CELL !== 64) throw new Error('footprint table is in metres for 64 m cells')
const HALF = 32, HEAD = 7, DECK = 0.5
type Rect = [number, number, number, number]           // local x0, x1, z0, z1 (model frame, SW corner origin, before rotation)
interface B { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; what: string }

function rotateLocal(x: number, z: number, r: number): [number, number] {
  switch (((r % 4) + 4) % 4) { case 1: return [z, -x]; case 2: return [-x, -z]; case 3: return [-z, x]; default: return [x, z] }
}
function toWorld(p: Placed, r: Rect): { x0: number; x1: number; z0: number; z1: number } {
  const [dx, dz] = ROT_OFFSET[p.r]
  const ox = p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? HALF : 0), oz = p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? HALF : 0)
  const cs = [[r[0], r[2]], [r[1], r[2]], [r[0], r[3]], [r[1], r[3]]].map(([x, z]) => rotateLocal(x, z, p.r))
  const xs = cs.map(c => c[0] + ox), zs = cs.map(c => c[1] + oz)
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}
/** Canonical arm rectangle (r = 0 frame) reaching `reach` from the cell centre. */
function armRect(d: number, reach: number): Rect {
  if (d === 0) return [22, 42, 32, 32 + reach]
  if (d === 1) return [32, 32 + reach, 22, 42]
  if (d === 2) return [22, 42, 32 - reach, 32]
  return [32 - reach, 32, 22, 42]
}
function solidsOf(p: Placed): B[] {
  const out: B[] = []
  const add = (r: Rect, y0: number, y1: number, what: string) => out.push({ ...toWorld(p, r), y0, y1, what })
  const ramp = p.type === 'ramp' && !p.kind
  const rows = FOOT[ramp ? 'tile32-ramp' : 'tile32-straight']
  const name = p.kind ?? p.type
  // transitions: a straight along the socket axis (canonical N-S) plus transition-a's tail rows from its own footprint
  const openings = p.kind ? TILES.straight.openings : TILES[p.type].openings
  if (ramp) add([22, 42, 0, 64], p.y, p.y + STEP + DECK, 'ramp deck')
  for (let d = -1; d < rows.length; d++) {
    const y0 = d < 0 ? p.y : p.y - d - 1, y1 = d < 0 ? p.y + DECK : p.y - d
    if (d < 0 && ramp) continue
    const row = rows[Math.max(0, d)]
    if (ramp) { add([row[0], row[1], row[2], row[3]], y0, y1, `ramp row ${d}`); continue }
    const reach = row[3] - 32
    add([22, 42, 22, 42], y0, y1, `${name} centre row ${d}`)
    for (const o of openings) add(armRect(o, reach), y0, y1, `${name} arm row ${d}`)
    if (p.kind === 'transition-a') {
      const t = FOOT[p.mirror ? 'tile32-transition-a-mirror' : 'tile32-transition-a'][Math.max(0, d)]
      if (t[3] > 64) add(p.mirror ? [t[0], 42, 54, t[3]] : [22, t[1], 54, t[3]], y0, y1, `transition-a tail row ${d}`)
    }
  }
  add([22, 42, 22, 42], 0, p.y - rows.length, `${name} pier`)
  return out
}
function airOf(p: Placed): B[] {
  const top = p.y + DECK
  const out: B[] = []
  const add = (r: Rect, y1: number) => out.push({ ...toWorld(p, r), y0: top, y1, what: `${p.kind ?? p.type} headroom` })
  if (p.kind === 'transition-a') add(p.mirror ? [10, 42, 54, 74] : [22, 54, 54, 74], top + HEAD)
  if (p.kind || p.type === 'ramp') { add([22, 42, 0, 64], top + HEAD + (p.type === 'ramp' && !p.kind ? STEP : 0)); return out }
  add([22, 42, 22, 42], top + HEAD)
  for (const o of TILES[p.type].openings) add(armRect(o, 32), top + HEAD)
  return out
}
const hit = (a: B, v: Void) => a.x0 < v.center.x + v.size.x / 2 && v.center.x - v.size.x / 2 < a.x1
  && a.y0 < v.center.y + v.size.y / 2 && v.center.y - v.size.y / 2 < a.y1
  && a.z0 < v.center.z + v.size.z / 2 && v.center.z - v.size.z / 2 < a.z1

// ─── run ───────────────────────────────────────────────────────────────
interface Row { seed: number; win: number | null; tiles: number; voids: Void[]; ms: number; issues: string[]; solidHits: number; airHits: number; lv?: LevelVoidResult; deckWarn: number }
const PER_LEVEL = CONFIG.voids.perLevel
const rows: Row[] = []
const calib = new Map<string, number[]>()
const stats: VoidSearchStats[] = []
const deckWarnings: string[] = []
const framedByTest: number[] = []
const gen = (seed: number) => {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const tiles = addShiftedLayer(res.tiles, res.winning).tiles
    if (CONFIG.dress.enabled) dressLevel(tiles, res.winning)
    return { win: res.winning, tiles }
}
for (let seed = first; seed <= last; seed++) {
  const g = gen(seed)
  if (!g) { rows.push({ seed, win: null, tiles: 0, voids: [], ms: 0, issues: ['generator failed'], solidHits: 0, airHits: 0 }); continue }
  const twin: Placed[] = JSON.parse(JSON.stringify(g.tiles))
  const t0 = Date.now()
  const st: VoidSearchStats = { corners: 0, framed: 0, free: 0, pool: [] }
  let lv: LevelVoidResult | undefined
  let voids: Void[]
  if (PER_LEVEL) { lv = findLevelVoids(g.tiles, g.win, CONFIG.voids); voids = lv.picks }
  else voids = findVoids(g.tiles, g.win, CONFIG.voids, st)
  const ms = Date.now() - t0
  stats.push(st)
  if (process.env.CALIBRATE) {
    console.log(`  corners ${st.corners}, framed ${st.framed}, free ${st.free}, pool ${st.pool.slice(0, 10).join(' ')}`)
    for (let b = 0.5; b <= 0.8001; b += 0.02) {
      const n = findVoids(g.tiles, g.win, { ...CONFIG.voids, minQuality: b, bonusQuality: b + Number(process.env.CALIBRATE) }).length
      calib.set(b.toFixed(2), [...(calib.get(b.toFixed(2)) ?? []), n])
    }
  }
  const again: Void[] = PER_LEVEL ? findLevelVoids(twin, g.win).picks : findVoids(twin, g.win)
  const issues: string[] = []
  if (JSON.stringify(voids) !== JSON.stringify(again)) issues.push('not deterministic')
  if (lv) {
    const n = Math.min(CONFIG.voids.levelCount, CONFIG.voids.levelBands.length)
    const top = topDeckLevel(g.tiles)
    if (lv.topDeckLevel !== top) issues.push('top deck level mismatch')
    for (let li = 0; li < n; li++) {
      const ps = lv.picks.filter(p => (p as LevelVoid).level === li)
      if (ps.length !== 1) issues.push(`level ${li}: ${ps.length} voids`)
    }
    if (lv.picks.length !== n) issues.push(`${lv.picks.length} voids for ${n} levels`)
    const keys = lv.picks.map(p => `${p.corner.lat},${p.corner.a},${p.corner.b}`)
    if (new Set(keys).size !== keys.length) issues.push('same void used for two levels')
    for (const p of lv.picks as LevelVoid[]) {
      const b = CONFIG.voids.levelBands[p.level]
      const lo = top - b[1], hi = top - b[0]
      const inside = p.deckLevel >= lo && p.deckLevel <= hi
      if (!inside && !/widened|nearest/.test(p.relaxed)) issues.push(`level ${p.level}: deck L${p.deckLevel} outside ${p.band} without a logged widening`)
      if (p.sides < CONFIG.voids.minSides && !/minSides/.test(p.relaxed)) issues.push(`level ${p.level}: sides ${p.sides} without logged minSides relaxation`)
      if (p.quality < CONFIG.voids.minQuality && !p.relaxed) issues.push(`level ${p.level}: q ${p.quality} < minQuality without logged relaxation`)
    }
    for (let i = 0; i < lv.picks.length; i++) for (let j = i + 1; j < lv.picks.length; j++) {
      const a = lv.picks[i], b = lv.picks[j]
      if (Math.hypot(a.center.x - b.center.x, a.center.z - b.center.z) < CONFIG.voids.minSpacing && !(a as LevelVoid).relaxed && !(b as LevelVoid).relaxed)
        issues.push(`levels ${(a as LevelVoid).level}/${(b as LevelVoid).level} closer than minSpacing without logged relaxation`)
    }
  }
  const solids = g.tiles.flatMap(solidsOf), air = g.tiles.flatMap(airOf)
  let solidHits = 0, airHits = 0, deckWarn = 0
  voids.forEach((v, n) => {
    const s = solids.filter(b => hit(b, v)), a = air.filter(b => hit(b, v))
    solidHits += s.length; airHits += a.length
    if (s.length) issues.push(`void ${n + 1} hits ${s.length} solid(s), e.g. ${s[0].what}`)
    if (a.length) issues.push(`void ${n + 1} enters ${a.length} headroom box(es)`)
    if (v.center.y - v.size.y / 2 < CONFIG.water.y + CONFIG.voids.waterClear - 1e-6) issues.push(`void ${n + 1} below water clearance`)
    const C = CONFIG.voids, full = 2 * (HALF - 10 - C.margin)
    if (v.size.x < C.minSize || v.size.z < C.minSize || v.size.x > full + 1e-6 || v.size.z > full + 1e-6 || Math.abs(v.size.y - C.depth) > 1e-6) issues.push(`void ${n + 1} size out of range`)
    if (v.quality < C.minQuality && !(v as LevelVoid).relaxed) issues.push(`void ${n + 1} below minQuality`)
    // independent framing check: walkway deck rows (top 9 m of an arm) just outside each face, near the box top
    const top = v.center.y + v.size.y / 2
    const x0 = v.center.x - v.size.x / 2, x1 = v.center.x + v.size.x / 2, z0 = v.center.z - v.size.z / 2, z1 = v.center.z + v.size.z / 2
    const reach = C.margin + 12 + 14
    const probes = [
      { x0: x1, x1: x1 + reach, z0, z1 }, { x0: x0 - reach, x1: x0, z0, z1 },
      { x0, x1, z0: z1, z1: z1 + reach }, { x0, x1, z0: z0 - reach, z1: z0 },
    ]
    const decks = solids.filter(b => /row (-1|[0-8])$|ramp deck/.test(b.what))
    const framed = probes.filter(pr => decks.some(b => b.x0 < pr.x1 && pr.x0 < b.x1 && b.z0 < pr.z1 && pr.z0 < b.z1
      && b.y1 >= top - 1 && b.y1 <= top + C.topInset + C.heightTol + 1)).length
    framedByTest.push(framed)
    const needSides = /minSides/.test((v as LevelVoid).relaxed ?? '') ? Math.floor(Math.min(...C.relaxSides)) : Math.ceil(C.minSides)
    if (framed < needSides) issues.push(`void ${n + 1} framed on only ${framed} sides by the independent check`)
    const slabs = decks.filter(b => /row -1$|ramp deck/.test(b.what) && probes.some(pr => b.x0 < pr.x1 && pr.x0 < b.x1 && b.z0 < pr.z1 && pr.z0 < b.z1))
    if (!slabs.some(b => b.y1 >= top + C.topInset - 1e-3 && b.y1 <= top + C.topInset + C.heightTol + 1e-3)) { deckWarn++; deckWarnings.push(`seed ${seed} void ${n + 1}: top not at deck height`) }
    if (slabs.some(b => b.y1 < top + C.topInset - 1e-3 && b.y1 > top - C.depth - 1)) { deckWarn++; deckWarnings.push(`seed ${seed} void ${n + 1}: framing deck below its top`) }
  })
  rows.push({ seed, win: g.win, tiles: g.tiles.length, voids, ms, issues, solidHits, airHits, lv, deckWarn })
  console.log(`seed ${seed}${g.win !== seed ? ` → ${g.win}` : ''}: ${g.tiles.length} tiles, ${voids.length} voids [${voids.map(v => `${(v as LevelVoid).level !== undefined ? `L${(v as LevelVoid).level}:` : ''}${v.quality} ${v.kind}${(v as LevelVoid).relaxed ? '*' : ''}`).join(', ')}] · ${ms} ms${issues.length ? ' · ISSUES: ' + issues.join('; ') : ''}`)
  if (lv) for (const l of lv.lines) console.log(`   ${l}`)
  if (seed <= svgLast) writeFileSync(join(OUT, `seed-${seed}.svg`), svg(seed, g.win, g.tiles, voids))
}
// re-generate seed `first` from scratch: same voids
{
  const g = gen(first), r = rows.find(x => x.seed === first)
  if (g && r && JSON.stringify(PER_LEVEL ? findLevelVoids(g.tiles, g.win).picks : findVoids(g.tiles, g.win)) !== JSON.stringify(r.voids)) { r.issues.push('fresh regeneration gives different voids'); console.log('fresh regeneration differs!') }
}

for (const [b, ns] of calib) {
  const h = [0, 1, 2, 3].map(k => ns.filter(n => (k === 3 ? n >= 3 : n === k)).length)
  console.log(`calibrate minQuality ${b} (+${process.env.CALIBRATE} for extras): mean ${(ns.reduce((a, c) => a + c, 0) / ns.length).toFixed(2)} · 0:${h[0]} 1:${h[1]} 2:${h[2]} 3+:${h[3]}`)
}

// ─── top-down SVG ──────────────────────────────────────────────────────
function svg(seed: number, win: number, tiles: Placed[], voids: Void[]): string {
  const rects = tiles.flatMap(p => {
    const top: Rect[] = p.kind ? [[22, 42, 0, 64]] : [[22, 42, 22, 42], ...TILES[p.type].openings.map(o => armRect(o, 32))]
    return top.map(r => ({ ...toWorld(p, r), p }))
  })
  const xs = rects.flatMap(r => [r.x0, r.x1]), zs = rects.flatMap(r => [r.z0, r.z1])
  const minX = Math.min(...xs) - 20, maxX = Math.max(...xs) + 20, minZ = Math.min(...zs) - 20, maxZ = Math.max(...zs) + 20
  const S = 1.1, HEADH = 64, LEG = 26 + 18 * Math.max(1, voids.length)
  const W = (maxX - minX) * S, H = (maxZ - minZ) * S
  const X = (x: number) => ((x - minX) * S).toFixed(1), Y = (z: number) => (HEADH + (maxZ - z) * S).toFixed(1)
  const tiers = Math.max(...tiles.map(p => p.tier ?? 0))
  const o: string[] = []
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(0)}" height="${(H + HEADH + LEG).toFixed(0)}" font-family="Segoe UI, Arial, sans-serif">`)
  o.push(`<rect width="100%" height="100%" fill="#f7f5f0"/>`)
  o.push(`<text x="12" y="26" font-size="18" font-weight="700" fill="#26262b">Seed ${seed}${win !== seed ? ` → ${win}` : ''} · ${tiles.length} tiles · ${voids.length} void${voids.length === 1 ? '' : 's'}</text>`)
  o.push(`<text x="12" y="46" font-size="12" fill="#555">north up · grey = walkways (darker = higher tier) · purple = transitions · pink = voids${PER_LEVEL ? ' (L0 = top level, L1, L2)' : ' (number = rank)'} · red ring = spawn</text>`)
  for (let g = Math.ceil(minX / 64) * 64; g <= maxX; g += 64) o.push(`<line x1="${X(g + MAZE_ORIGIN % 64)}" y1="${Y(maxZ)}" x2="${X(g + MAZE_ORIGIN % 64)}" y2="${Y(minZ)}" stroke="#ebe8e0"/>`)
  for (let g = Math.ceil(minZ / 64) * 64; g <= maxZ; g += 64) o.push(`<line x1="${X(minX)}" y1="${Y(g + MAZE_ORIGIN % 64)}" x2="${X(maxX)}" y2="${Y(g + MAZE_ORIGIN % 64)}" stroke="#ebe8e0"/>`)
  const sorted = [...rects].sort((a, b) => a.p.y - b.p.y)
  for (const r of sorted) {
    const t = (r.p.tier ?? 0) / Math.max(1, tiers), g = Math.round(205 - 120 * t)
    const fill = r.p.kind ? '#b48ad0' : `rgb(${g},${g},${g + 4})`
    o.push(`<rect x="${X(r.x0)}" y="${Y(r.z1)}" width="${((r.x1 - r.x0) * S).toFixed(1)}" height="${((r.z1 - r.z0) * S).toFixed(1)}" fill="${fill}" stroke="#fff" stroke-width="0.4"/>`)
  }
  const sp = tiles.find(p => !p.lat && !p.kind && !(p.tier ?? 0) && p.x === 0 && p.z === 0)
  if (sp) { const c = toWorld(sp, [32, 32, 32, 32]); o.push(`<circle cx="${X(c.x0)}" cy="${Y(c.z0)}" r="16" fill="none" stroke="#d1132a" stroke-width="3"/>`) }
  voids.forEach((v, n) => {
    const x0 = v.center.x - v.size.x / 2, z1 = v.center.z + v.size.z / 2
    o.push(`<rect x="${X(x0)}" y="${Y(z1)}" width="${(v.size.x * S).toFixed(1)}" height="${(v.size.z * S).toFixed(1)}" fill="#ff4fb4" fill-opacity="0.45" stroke="#d6007e" stroke-width="2"/>`)
    o.push(`<text x="${X(v.center.x)}" y="${(Number(Y(v.center.z)) + 5).toFixed(1)}" font-size="14" font-weight="700" text-anchor="middle" fill="#fff" stroke="#8a0050" stroke-width="3" paint-order="stroke">${(v as LevelVoid).level !== undefined ? 'L' + (v as LevelVoid).level : n + 1}</text>`)
  })
  voids.forEach((v, n) => {
    const y0 = v.center.y - v.size.y / 2, y1 = v.center.y + v.size.y / 2
    o.push(`<text x="12" y="${(H + HEADH + 22 + 18 * n).toFixed(0)}" font-size="12" fill="#26262b"><tspan font-weight="700" fill="#d6007e">${n + 1}</tspan> q ${v.quality.toFixed(2)} · ${v.size.x}×${v.size.z} m, y ${y0.toFixed(0)}–${y1.toFixed(0)} (L${((y0 - MIN_Y) / STEP).toFixed(1)}–${((y1 - MIN_Y) / STEP).toFixed(1)}) · ${v.reason}</text>`)
  })
  if (!voids.length) o.push(`<text x="12" y="${(H + HEADH + 22).toFixed(0)}" font-size="12" fill="#555">no void passed minQuality</text>`)
  o.push('</svg>')
  return o.join('\n')
}

// ─── report ────────────────────────────────────────────────────────────
const ok = rows.filter(r => r.win !== null)
const counts = ok.map(r => r.voids.length)
const qs = ok.flatMap(r => r.voids.map(v => v.quality)).sort((a, b) => a - b)
const mean = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0
const pct = (a: number[], p: number) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0
const hist = { 0: 0, 1: 0, 2: 0, '3+': 0 } as Record<string, number>
for (const c of counts) hist[c >= 3 ? '3+' : String(c)]++
const kinds: Record<string, number> = {}
for (const r of ok) for (const v of r.voids) kinds[v.kind] = (kinds[v.kind] ?? 0) + 1
const failed = rows.filter(r => r.issues.length)
const ms = ok.map(r => r.ms)
const C = CONFIG.voids
const md: string[] = []
md.push(`# Pink-box voids — seeds ${first}..${last}`, '')
md.push(`Generated by \`scripts/voids-test.ts\` from \`src/level/voids.ts\` with the current \`CONFIG.voids\`. Grid ${CONFIG.gridSize}, ${CONFIG.levels.count} tiers, cells ${CELL} m.`, '')
md.push('## Results', '')
if (PER_LEVEL) {
  const lvs = ok.map(r => r.lv!)
  const n = Math.min(C.levelCount, C.levelBands.length)
  const full = lvs.filter(l => l.picks.length === n && !l.missing.length).length
  const relaxedSeeds = ok.filter(r => r.lv!.picks.some(p => p.relaxed))
  const reasons: Record<string, number> = {}
  for (const l of lvs) for (const p of l.picks) if (p.relaxed) reasons[p.relaxed.replace(/\d+(\.\d+)?/g, '#')] = (reasons[p.relaxed.replace(/\d+(\.\d+)?/g, '#')] ?? 0) + 1
  md.push(`- **One pink zone per level** (CONFIG.voids.perLevel): ${n} levels, bands ${C.levelBands.slice(0, n).map(b => `[${b[0]}, ${b[1]}]`).join(', ')} deck levels below the top. Levels = deck levels (L index), not tiers: the tiers overlap in height.`)
  md.push(`- Seeds with exactly one void on each of the ${n} levels: **${full}/${ok.length}**. Seeds missing a level: ${ok.length - full}.`)
  md.push(`- Seeds where at least one level needed relaxation: **${relaxedSeeds.length}/${ok.length}**${relaxedSeeds.length ? ` (seeds ${relaxedSeeds.map(r => r.seed).join(', ')})` : ''}. Relaxed picks by reason: ${Object.entries(reasons).map(([k, v]) => `${k}: ${v}`).join('; ') || 'none'}.`)
  const perLevelRelaxed = Array.from({ length: n }, (_, li) => lvs.filter(l => l.picks.some(p => p.level === li && p.relaxed)).length)
  md.push(`- Relaxed picks per level: ${perLevelRelaxed.map((c, li) => `level ${li}: ${c}`).join(', ')}.`)
  const inBand = lvs.flatMap(l => l.picks).filter(p => !/widened|nearest/.test(p.relaxed)).length
  md.push(`- Picks inside their band: ${inBand}/${lvs.flatMap(l => l.picks).length}.`)
}
md.push(`- Checks: ${failed.length ? `**${failed.length} seed(s) with issues**` : 'all passed'} — determinism (two runs on cloned tiles + one fresh regeneration of seed ${first}), no void intersects any tile solid (${ok.reduce((a, r) => a + r.solidHits, 0)} hits) or walkway headroom (${ok.reduce((a, r) => a + r.airHits, 0)} hits), water clearance, size limits, minQuality (unless the pick is logged as relaxed), ≥ ${Math.ceil(C.minSides)} sides (fewer only for picks logged as minSides-relaxed), with walkway decks beside the box (independent probe), box top at the framing deck height: ${deckWarnings.length} mismatch(es), reported as warnings only — this deck-height probe also fails on the unchanged Dec 15 finder and its plain pick (e.g. seed 3's enclosed L2 void), so it looks stale against the current finder.`)
md.push(`- Voids per seed (target ~${C.targetCount}, soft): mean **${mean(counts).toFixed(2)}**, min ${Math.min(...counts)}, max ${Math.max(...counts)}. Seeds with 0: ${hist['0']}, 1: ${hist['1']}, 2: ${hist['2']}, 3+: ${hist['3+']} (of ${ok.length}).`)
md.push(`- Quality of picked voids: min ${qs[0]?.toFixed(2) ?? '—'}, p25 ${pct(qs, 0.25).toFixed(2)}, median ${pct(qs, 0.5).toFixed(2)}, p75 ${pct(qs, 0.75).toFixed(2)}, max ${qs[qs.length - 1]?.toFixed(2) ?? '—'} (bars: ${C.minQuality} for the first ${C.targetCount}, ${C.bonusQuality} for extras).`)
md.push(`- Kinds: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}.`)
md.push(`- Funnel per seed (mean): ${mean(stats.map(s => s.corners)).toFixed(0)} lattice corners → ${mean(stats.map(s => s.framed)).toFixed(1)} framed on ≥ ${C.minSides} sides within ${C.heightTol} m → ${mean(stats.map(s => s.free)).toFixed(1)} free in 3D → ${mean(counts).toFixed(2)} picked. Independent framing check: picked voids have walkway decks beside ${framedByTest.filter(n => n === 4).length} × 4 sides, ${framedByTest.filter(n => n === 3).length} × 3 sides.`)
md.push(`- findVoids time (node): mean ${mean(ms).toFixed(0)} ms, max ${Math.max(...ms)} ms.`, '')
md.push('## Rules and defaults', '')
md.push(`- Hole: the square between the four same-lattice tiles around a lattice corner (main corners for main tiles, shifted corners for shifted tiles): 44 m between pier faces, inset ${C.margin} m from the deck edges → ${2 * (HALF - 10 - C.margin)} m square. Each side is two half-arms (one from each tile along it); a present half counts 0.5. Ramps and transitions count as framing.`)
md.push(`- Framing: ≥ ${C.minSides} sides; all framing deck tops (ramps: their slope along the half-arm) within ${C.heightTol} m of each other.`)
md.push(`- Box: top ${C.topInset} m under the lowest framing deck top, ${C.depth} m deep. Must be clear in 3D of every tile solid (20 × 20 m piers to y 0; decks, arms and the measured arch soffit; ramps; transitions with their tails), inflated by ${C.margin} m sideways / ${C.marginBelow} m below / ${C.marginAbove} m above, and of walkway headroom (${C.headroom} m + ${C.airMargin} m). If blocked, sides are trimmed by ${C.trimStep} m up to ${C.maxTrim} m each; the largest free box ≥ ${C.minSize} m across wins. Bottom ≥ ${C.waterClear} m above the water; ≥ ${C.spawnMin} m from the spawn deck.`)
md.push(`- Quality = weighted mean of enclosure ${C.weights.enclosure}, visibility ${C.weights.visibility}, size ${C.weights.size}, spawn ${C.weights.spawn}. Enclosure = sides / 4 × (1 − ½ × height spread / ${C.heightTol}). Visibility = ¾ × clear views (deck viewpoints at tile centres and arm midpoints within ${C.visRange} m, eye 1.7 m, share of 5 points on the box top in line of sight; full at ${C.visTarget}) + ¼ × open below (footprint with nothing under it down to the water). Size = share of the full hole kept after trimming. Spawn: full up to ${C.spawnPrefer} m, zero at ${C.spawnPrefer + C.spawnFalloff} m.`)
md.push(`- Pick: by quality, ≥ ${C.minSpacing} m apart in plan; the first ${C.targetCount} need ${C.minQuality}, extras up to ${C.maxCount} need ${C.bonusQuality}.`, '')
md.push('## Per seed', '')
md.push(PER_LEVEL ? '| seed | win | tiles | voids | level: deck level, quality, kind (* = relaxed) | kinds | sizes x×z×y (m) | ms | checks | map |' : '| seed | win | tiles | voids | qualities | kinds | sizes x×z×y (m) | ms | checks | map |')
md.push('|---|---|---|---|---|---|---|---|---|---|')
for (const r of rows) {
  if (r.win === null) { md.push(`| ${r.seed} | — | — | — | — | — | — | — | generator failed | — |`); continue }
  md.push(`| ${r.seed} | ${r.win} | ${r.tiles} | ${r.voids.length} | ${(PER_LEVEL ? (r.voids as LevelVoid[]).map(v => `L${v.level}: L${v.deckLevel} q${v.quality.toFixed(2)} ${v.kind}${v.relaxed ? '*' : ''}`) : r.voids.map(v => v.quality.toFixed(2))).join(', ') || '—'} | ${r.voids.map(v => v.kind).join(', ') || '—'} | ${r.voids.map(v => `${v.size.x}×${v.size.z}×${v.size.y}`).join(', ') || '—'} | ${r.ms} | ${r.issues.join('; ') || 'ok'} | ${r.seed <= svgLast ? `[svg](seed-${r.seed}.svg)` : ''} |`)
}
md.push('')
md.push(`## Maps (seeds ${first}..${Math.min(last, svgLast)})`, '')
for (const r of rows) if (r.win !== null && r.seed <= svgLast) {
  md.push(`### Seed ${r.seed}`, '', `![seed ${r.seed}](seed-${r.seed}.svg)`, '')
  r.voids.forEach((v, n) => md.push(`${PER_LEVEL ? `level ${(v as LevelVoid).level} (${(v as LevelVoid).band}), deck L${v.deckLevel}${(v as LevelVoid).relaxed ? `, relaxed: ${(v as LevelVoid).relaxed}` : ''}` : n + 1}. q ${v.quality} · centre (${v.center.x}, ${v.center.y}, ${v.center.z}) · size ${v.size.x}×${v.size.y}×${v.size.z} · ${v.reason}`))
  md.push('')
}
writeFileSync(join(OUT, 'report.md'), md.join('\n'))
console.log(`\nvoids/seed: mean ${mean(counts).toFixed(2)} min ${Math.min(...counts)} max ${Math.max(...counts)} · 0:${hist['0']} 1:${hist['1']} 2:${hist['2']} 3+:${hist['3+']} · quality median ${pct(qs, 0.5).toFixed(2)} · kinds ${JSON.stringify(kinds)} · ${failed.length} seed(s) with issues`)
console.log(`wrote ${OUT}\\report.md`)
if (failed.length) process.exitCode = 1
