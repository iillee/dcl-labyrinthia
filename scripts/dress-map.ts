/**
 * Top-down SVG maps of the dressing pass (src/level/dress.ts), for planners judging the placement rules.
 *   node node_modules/typescript/bin/tsc scripts/dress-map.ts --outDir $env:TEMP\dmap --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
 *   node $env:TEMP\dmap\scripts\dress-map.js [first=1] [last=10]      (run from the project root)
 * Per seed: generator → stacked tiers (shift.ts) → dressLevel → tilework/variants_plan/maps/seed-<n>.svg,
 * one panel per tier (the tier below as a faint ghost). Also writes maps/index.md with per-seed stats and
 * contract checks (deterministic, nothing on transitions / spawn, every variant in CONFIG.dress.catalogue).
 */
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { CONFIG } from '../src/config'
import { generateWithRetry, getPlacedTilesInOrder, baseSpawnTile, MIN_Y, STEP, Placed } from '../src/level/generator'
import { addShiftedLayer } from '../src/level/shift'
import { Dir, DX, DZ, OPP, S, openingsAt, highDirAt, rotDir } from '../src/level/tiles'
import { dressLevel, isEligible, variantsFor } from '../src/level/dress'

// The maps judge the rules, so the pass runs here even while the scene keeps it off (in memory only).
const configEnabled = CONFIG.dress.enabled
;(CONFIG.dress as { enabled: boolean }).enabled = true

const first = Number(process.argv[2] ?? 1), last = Number(process.argv[3] ?? first + 9)
const OUT = join(process.cwd(), 'tilework', 'variants_plan', 'maps')
mkdirSync(OUT, { recursive: true })

const U = 46                 // px per cell
const W = 5 / 32             // walkway half-width in cells (10 m deck on a 32-unit tile)
const PAD = 26, HEAD = 34, COLS = 3
const BASE = '#b9b9bd', INK = '#26262b', TRANS = '#7b3fa0', SPAWN = '#d1132a'
const PALETTE = ['#e4572e', '#2e86ab', '#f2a541', '#3bb273', '#9b5de5', '#f15bb5', '#00a6d6', '#8d6a3f', '#5c6f00', '#c2185b']

const catalogue = CONFIG.dress.catalogue as Partial<Record<string, readonly string[]>>
const colour = new Map<string, string>()
for (const [type, list] of Object.entries(catalogue)) for (const v of list ?? []) colour.set(`${type}:${v}`, PALETTE[colour.size % PALETTE.length])
const colourOf = (key: string) => {
  if (!colour.has(key)) colour.set(key, PALETTE[colour.size % PALETTE.length])
  return colour.get(key)!
}

const f2 = (n: number) => Math.round(n * 10) / 10
const lvl = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
const centre = (p: Placed) => ({ cx: p.x + 0.5 + (p.lat ? 0.5 : 0), cz: p.z + 0.5 + (p.lat ? 0.5 : 0) })

/** Walkway pieces of a tile as axis-aligned rects in cell units relative to the tile centre: [x0, z0, x1, z1]. */
type Rect = [number, number, number, number]
function arm(d: Dir, from: number, to: number, w = W): Rect {
  // along direction d from distance `from` to `to`, half-width w
  const a = DX[d] * from, b = DZ[d] * from, c = DX[d] * to, e = DZ[d] * to
  return DX[d] !== 0 ? [Math.min(a, c), -w, Math.max(a, c), w] : [-w, Math.min(b, e), w, Math.max(b, e)]
}
function shapes(p: Placed): Rect[] {
  const out: Rect[] = [[-W, -W, W, W]]
  if (p.kind) {
    const sd = rotDir(S, p.r), f = OPP[sd]
    out.push(arm(sd, 0, 0.5))
    if (p.kind === 'transition-b') out.push(arm(f, 0, 0.5 - W))
    else {
      out.push(arm(f, 0, 0.5 + W))
      const side = rotDir(f, p.mirror ? 3 : 1)
      // the turn runs along the shifted walkway on the main cell boundary (0.5 out along f)
      const [x0, z0, x1, z1] = arm(side, -W, 0.5)
      out.push([x0 + DX[f] * 0.5, z0 + DZ[f] * 0.5, x1 + DX[f] * 0.5, z1 + DZ[f] * 0.5])
    }
    return out
  }
  for (const d of openingsAt(p.type, p.r)) out.push(arm(d, 0, 0.5))
  return out
}

interface SeedReport {
  seed: number; win: number | null; tiles: number; tiers: number
  swapped: number; eligible: number; byVariant: Record<string, number>
  perTier: Array<{ tier: number; tiles: number; eligible: number; dressed: number }>
  issues: string[]; file: string
}

function render(seed: number, win: number, tiles: Placed[], spawn: Placed | undefined, rep: SeedReport): string {
  const xs = tiles.map(p => centre(p).cx), zs = tiles.map(p => centre(p).cz)
  const minX = Math.min(...xs) - 0.6, maxX = Math.max(...xs) + 0.6, minZ = Math.min(...zs) - 0.6, maxZ = Math.max(...zs) + 0.6
  const pw = (maxX - minX) * U + 2 * PAD, ph = (maxZ - minZ) * U + 2 * PAD + HEAD
  const tierIds = [...new Set(tiles.map(p => p.tier ?? 0))].sort((a, b) => a - b)
  const rows = Math.ceil(tierIds.length / COLS)
  const legendH = 120, topH = 70
  const totalW = Math.max(COLS * pw, 900), totalH = topH + rows * ph + legendH
  const o: string[] = []
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${f2(totalW)}" height="${f2(totalH)}" viewBox="0 0 ${f2(totalW)} ${f2(totalH)}" font-family="Segoe UI, Arial, sans-serif">`)
  o.push(`<rect width="100%" height="100%" fill="#f7f5f0"/>`)
  const pct = Math.round(100 * rep.swapped / Math.max(1, rep.eligible))
  o.push(`<text x="16" y="28" font-size="20" font-weight="700" fill="${INK}">Seed ${seed}${win !== seed ? ` → ${win}` : ''} · ${tiles.length} tiles · ${rep.tiers} tiers · dressed ${rep.swapped}/${rep.eligible} eligible (${pct}%)</text>`)
  const by = Object.entries(rep.byVariant).map(([k, n]) => `${k} ${n}`).join(' · ') || 'no variants'
  o.push(`<text x="16" y="52" font-size="13" fill="#555">${by}${rep.issues.length ? ` · <tspan fill="${SPAWN}" font-weight="700">ISSUES: ${rep.issues.join('; ')}</tspan>` : ''} · north up, cell = ${CONFIG.cellSize} m, small digit = level</text>`)

  tierIds.forEach((tier, i) => {
    const ox = (i % COLS) * pw, oy = topH + Math.floor(i / COLS) * ph
    const X = (cx: number) => f2(ox + PAD + (cx - minX) * U)
    const Y = (cz: number) => f2(oy + HEAD + PAD + (maxZ - cz) * U)
    const own = tiles.filter(p => (p.tier ?? 0) === tier)
    const ghost = tiles.filter(p => (p.tier ?? 0) === tier - 1)
    const pt = rep.perTier.find(t => t.tier === tier)!
    const lat = own.some(p => p.lat) ? 'shifted lattice' : 'main lattice'
    o.push(`<g>`)
    o.push(`<rect x="${f2(ox + 6)}" y="${f2(oy + 4)}" width="${f2(pw - 12)}" height="${f2(ph - 8)}" rx="8" fill="#fff" stroke="#ddd"/>`)
    o.push(`<text x="${f2(ox + 16)}" y="${f2(oy + 26)}" font-size="14" font-weight="700" fill="${INK}">Tier ${tier} <tspan font-weight="400" fill="#666">· ${lat} · ${pt.tiles} tiles · ${pt.dressed}/${pt.eligible} dressed</tspan></text>`)
    // grid: main cells solid, shifted cell centres sit on main corners
    for (let gx = Math.ceil(minX); gx <= Math.floor(maxX); gx++) o.push(`<line x1="${X(gx)}" y1="${Y(minZ)}" x2="${X(gx)}" y2="${Y(maxZ)}" stroke="#eee"/>`)
    for (let gz = Math.ceil(minZ); gz <= Math.floor(maxZ); gz++) o.push(`<line x1="${X(minX)}" y1="${Y(gz)}" x2="${X(maxX)}" y2="${Y(gz)}" stroke="#eee"/>`)
    const rect = (p: Placed, r: Rect, grow: number, attrs: string) => {
      const { cx, cz } = centre(p)
      const x0 = X(cx + r[0] - grow), x1 = X(cx + r[2] + grow), y0 = Y(cz + r[3] + grow), y1 = Y(cz + r[1] - grow)
      return `<rect x="${x0}" y="${y0}" width="${f2(x1 - x0)}" height="${f2(y1 - y0)}" ${attrs}/>`
    }
    for (const p of ghost) for (const r of shapes(p)) o.push(rect(p, r, 0, `fill="none" stroke="#cfcfd4" stroke-dasharray="3 2"`))
    // variant cells get a tinted square so they read at a glance
    for (const p of own) if (p.variant) {
      const c = colourOf(`${p.type}:${p.variant}`)
      o.push(rect(p, [-0.5, -0.5, 0.5, 0.5], -0.04, `fill="${c}" fill-opacity="0.18" stroke="${c}" stroke-opacity="0.5" rx="4"`))
    }
    // outlines first, then fills, so joined arms merge into one walkway
    for (const p of own) for (const r of shapes(p)) o.push(rect(p, r, 0.025, `fill="${p.kind ? TRANS : INK}"`))
    for (const p of own) {
      const fill = p.kind ? '#d7b8ea' : p.variant ? colourOf(`${p.type}:${p.variant}`) : BASE
      for (const r of shapes(p)) o.push(rect(p, r, 0, `fill="${fill}"`))
    }
    for (const p of own) {
      const { cx, cz } = centre(p)
      const hd = highDirAt(p.type, p.r)
      if (hd !== null && !p.kind) {
        // uphill arrow
        const tip = 0.42, base = 0.08, half = 0.1
        const px = (a: number, s: number) => X(cx + DX[hd] * a + DZ[hd] * s), pz = (a: number, s: number) => Y(cz + DZ[hd] * a - DX[hd] * s)
        o.push(`<polygon points="${px(tip, 0)},${pz(tip, 0)} ${px(base, half)},${pz(base, half)} ${px(base, -half)},${pz(base, -half)}" fill="${INK}" fill-opacity="0.75"/>`)
      }
      if (p.variant) o.push(`<text x="${X(cx)}" y="${f2(Y(cz) + 4)}" font-size="11" font-weight="700" text-anchor="middle" fill="#fff" stroke="${INK}" stroke-width="2.4" paint-order="stroke">${p.variant[0].toUpperCase()}</text>`)
      if (p.kind) o.push(`<text x="${X(cx)}" y="${f2(Y(cz) + 4)}" font-size="10" font-weight="700" text-anchor="middle" fill="${TRANS}">${p.kind === 'transition-b' ? 'b' : p.mirror ? 'am' : 'a'}</text>`)
      const lv = lvl(p)
      o.push(`<text x="${f2(X(cx - 0.44))}" y="${f2(Y(cz + 0.32))}" font-size="9" fill="#888">${hd !== null && !p.kind ? `${lv}↗${lv + 1}` : lv}</text>`)
      if (p === spawn) {
        o.push(`<circle cx="${X(cx)}" cy="${Y(cz)}" r="${f2(U * 0.3)}" fill="none" stroke="${SPAWN}" stroke-width="3"/>`)
        o.push(`<text x="${X(cx)}" y="${f2(Y(cz) - U * 0.34)}" font-size="10" font-weight="700" text-anchor="middle" fill="${SPAWN}">SPAWN</text>`)
      }
    }
    o.push(`</g>`)
  })

  // legend
  const ly = topH + rows * ph + 14
  o.push(`<text x="16" y="${ly + 10}" font-size="13" font-weight="700" fill="${INK}">Legend</text>`)
  const items: Array<[string, string, string]> = [['base tile', BASE, INK], ['transition (a / am / b)', '#d7b8ea', TRANS]]
  for (const [key, c] of colour) {
    const [type, v] = key.split(':')
    const listed = (catalogue[type] ?? []).includes(v)
    items.push([`${key} (${v[0].toUpperCase()})${listed ? '' : ' NOT IN CATALOGUE'}`, c, INK])
  }
  items.forEach(([label, fill, stroke], i) => {
    const x = 16 + (i % 4) * 220, y = ly + 24 + Math.floor(i / 4) * 24
    o.push(`<rect x="${x}" y="${y}" width="28" height="14" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`)
    o.push(`<text x="${x + 36}" y="${y + 12}" font-size="12" fill="${INK}">${label}</text>`)
  })
  const ey = ly + 24 + Math.ceil(items.length / 4) * 24
  o.push(`<circle cx="30" cy="${ey + 7}" r="8" fill="none" stroke="${SPAWN}" stroke-width="3"/><text x="52" y="${ey + 12}" font-size="12" fill="${INK}">spawn tile</text>`)
  o.push(`<polygon points="250,${ey + 7} 236,${ey} 236,${ey + 14}" fill="${INK}"/><text x="258" y="${ey + 12}" font-size="12" fill="${INK}">ramp, arrow = uphill</text>`)
  o.push(`<rect x="456" y="${ey}" width="28" height="14" fill="none" stroke="#cfcfd4" stroke-dasharray="3 2"/><text x="492" y="${ey + 12}" font-size="12" fill="${INK}">tier below (ghost)</text>`)
  o.push(`</svg>`)
  return o.join('\n')
}

const reports: SeedReport[] = []
for (let seed = first; seed <= last; seed++) {
  const win = generateWithRetry(seed, CONFIG.gen.maxSeedAttempts)
  const file = `seed-${seed}.svg`
  if (win === null) {
    reports.push({ seed, win, tiles: 0, tiers: 0, swapped: 0, eligible: 0, byVariant: {}, perTier: [], issues: ['generator failed'], file: '' })
    console.log(`seed ${seed}: generator failed`)
    continue
  }
  const res = addShiftedLayer(getPlacedTilesInOrder(), win)
  const tiles = res.tiles
  const twin: Placed[] = JSON.parse(JSON.stringify(tiles))
  const stats = dressLevel(tiles, win)
  dressLevel(twin, win)
  const spawn = baseSpawnTile(1, tiles)
  const issues: string[] = []
  if (tiles.some((p, i) => p.variant !== twin[i].variant)) issues.push('not deterministic')
  const onTrans = tiles.filter(p => (p.kind || p.model) && p.variant).length
  if (onTrans) issues.push(`${onTrans} variant(s) on transitions`)
  if (spawn?.variant) issues.push('variant on spawn tile')
  const uncat = tiles.filter(p => p.variant && !(catalogue[p.type] ?? []).includes(p.variant))
  if (uncat.length) issues.push(`${uncat.length} variant(s) not in catalogue (${[...new Set(uncat.map(p => p.type + ':' + p.variant))].join(', ')})`)
  const actual = tiles.filter(p => p.variant).length
  if (actual !== stats.swapped) issues.push(`stats.swapped ${stats.swapped} ≠ ${actual} tiles with a variant`)
  const isElig = (p: Placed) => isEligible(p, spawn) && variantsFor(p).length > 0
  const tierIds = [...new Set(tiles.map(p => p.tier ?? 0))].sort((a, b) => a - b)
  const perTier = tierIds.map(tier => {
    const own = tiles.filter(p => (p.tier ?? 0) === tier)
    return { tier, tiles: own.length, eligible: own.filter(isElig).length, dressed: own.filter(p => p.variant).length }
  })
  const rep: SeedReport = { seed, win, tiles: tiles.length, tiers: res.stats.tiersBuilt, swapped: stats.swapped, eligible: stats.eligible, byVariant: stats.byVariant, perTier, issues, file }
  writeFileSync(join(OUT, file), render(seed, win, tiles, spawn, rep))
  reports.push(rep)
  console.log(`seed ${seed}${win !== seed ? ` → ${win}` : ''}: ${tiles.length} tiles, dressed ${stats.swapped}/${stats.eligible} (${Math.round(100 * stats.swapped / Math.max(1, stats.eligible))}%) ${JSON.stringify(stats.byVariant)}${issues.length ? ' ISSUES: ' + issues.join('; ') : ''}`)
}

const ok = reports.filter(r => r.win !== null)
const shares = ok.map(r => r.swapped / Math.max(1, r.eligible))
const keys = [...new Set(ok.flatMap(r => Object.keys(r.byVariant)))].sort()
const md: string[] = []
md.push(`# Dressing maps — seeds ${first}..${last}`, '')
md.push(`Generated by \`scripts/dress-map.ts\` (dress ${configEnabled ? 'enabled in config' : 'off in config, forced on for these maps'}). One SVG per seed, one panel per tier, north up; base tiles grey, variants coloured with a letter, transitions purple, spawn circled red, ramps arrowed uphill.`, '')
md.push(`Catalogue: ${Object.entries(catalogue).filter(([, l]) => l && l.length).map(([t, l]) => `${t}: ${l!.join(', ')}`).join(' · ') || '(empty)'}`, '')
if (shares.length) {
  const avg = shares.reduce((a, b) => a + b, 0) / shares.length
  md.push(`Swapped share of eligible tiles: avg ${Math.round(avg * 100)}%, min ${Math.round(Math.min(...shares) * 100)}%, max ${Math.round(Math.max(...shares) * 100)}% (target 25–40%). Seeds with issues: ${ok.filter(r => r.issues.length).length}/${ok.length}.`, '')
}
md.push(`| seed | win | tiles | tiers | eligible | swapped | % | ${keys.join(' | ')}${keys.length ? ' | ' : ''}per tier dressed/eligible | issues | map |`)
md.push(`|---|---|---|---|---|---|---|${keys.map(() => '---|').join('')}---|---|---|`)
for (const r of reports) {
  if (r.win === null) { md.push(`| ${r.seed} | — | — | — | — | — | — | ${keys.map(() => '— | ').join('')}— | generator failed | — |`); continue }
  const pct = Math.round(100 * r.swapped / Math.max(1, r.eligible))
  md.push(`| ${r.seed} | ${r.win} | ${r.tiles} | ${r.tiers} | ${r.eligible} | ${r.swapped} | ${pct}% | ${keys.map(k => (r.byVariant[k] ?? 0) + ' | ').join('')}${r.perTier.map(t => `T${t.tier} ${t.dressed}/${t.eligible}`).join(', ')} | ${r.issues.join('; ') || 'ok'} | [${r.file}](${r.file}) |`)
}
md.push('')
writeFileSync(join(OUT, 'index.md'), md.join('\n'))
console.log(`wrote ${ok.length} maps + index.md to ${OUT}`)
