/**
 * analyze_sites.ts — headless census of landmark (pass 1) and filler (pass 2) sites over seeds, for
 * tilework/variants_plan/rules/landmarks.md and fillers.md. Read only: imports src/, writes nothing there.
 *
 *   node node_modules/typescript/bin/tsc tilework/variants_plan/rules/analyze_sites.ts --outDir $env:TEMP\sites --rootDir . --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
 *   node $env:TEMP\sites\tilework\variants_plan\rules\analyze_sites.js [first=1] [count=20]
 *
 * Writes tilework/variants_plan/rules/site_counts.json next to this file.
 * Uses the same path as the scene: startGenJob(seed) → addShiftedLayer(tiles, winning) → baseSpawnTile(1, tiles).
 */
import { writeFileSync } from 'fs'
import { join } from 'path'
import { CONFIG } from '../../../src/config'
import { startGenJob, baseSpawnTile, Placed, STEP, MIN_Y } from '../../../src/level/generator'
import { addShiftedLayer } from '../../../src/level/shift'
import { openingsAt, highDirAt, rotDir, OPP, DX, DZ, S, E, ALL_DIRS, Dir } from '../../../src/level/tiles'

// ─── constants (metres; 1 half-cell = 32 m) ────────────────────────────
const HC = 32
const PIER = 10            // pier half-width
const WALK = 10            // walkway half-width
const DECK_TOP = 0.5       // collider top above tile y
const ARM_DEPTH = 8        // coarse arm + arch depth under the deck (arch is −5.5 at the cell edge, deeper near the pier)
const HEAD = 7             // clear height kept over every deck
const TOWER_H = 37         // turn:tower cap tip above the deck (build_turn_tower.py: 18.65 native × 2)
const TOWER_EYE = 30       // tower point a viewer must see (window band)
const EYE = 1.7
const JUMP_GAP = 6         // horizontal reach of a running jump (assumed; open question)
const CLEAR = 2            // clearance margin for filler boxes
const ARCH_DROP = 8        // pier-tie arch crown below the lower deck
const ARCH_THICK = 5
const COURT_HALF = 12      // court filler footprint half-size

type Box = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; owner: number; kind: 'pier' | 'deck' | 'air' }
const r3 = (y: number) => Math.round(y * 1000) / 1000
const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
const hit = (a: Box, b: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1 && a.y0 < b.y1 && b.y0 < a.y1

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** Order-independent jitter: same tile + variant + seed → same number. */
function jitter(seed: number, p: Placed, variant: string): number {
  let h = (Math.imul(seed, 31) + 7) | 0
  const s = `${p.lat ? 's' : 'm'}:${p.x},${p.z}:${r3(p.y)}:${variant}`
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return mulberry32(h)()
}

const edgeY = (p: Placed, d: number) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
const isRamp = (p: Placed) => p.type === 'ramp' && !p.kind
/** Half-cell centre of a tile. */
const uv = (p: Placed): [number, number] => p.lat ? [2 * p.x + 2, 2 * p.z + 2] : [2 * p.x + 1, 2 * p.z + 1]
/** Arms a tile physically has (transitions: socket side + the far side). */
function arms(p: Placed): Dir[] {
  if (p.kind) { const s = rotDir(S, p.r); return [s, OPP[s] as Dir] }
  return [...openingsAt(p.type, p.r), ...(p.extra ?? [])]
}

function boxesOf(p: Placed, idx: number): Box[] {
  const [u, v] = uv(p), cx = u * HC, cz = v * HC
  const out: Box[] = []
  const ramp = isRamp(p)
  const midTop = p.y + DECK_TOP + (ramp ? STEP / 2 : 0)
  out.push({ x0: cx - PIER, x1: cx + PIER, z0: cz - PIER, z1: cz + PIER, y0: 0, y1: midTop, owner: idx, kind: 'pier' })
  out.push({ x0: cx - WALK, x1: cx + WALK, z0: cz - WALK, z1: cz + WALK, y0: midTop + DECK_TOP, y1: midTop + HEAD, owner: idx, kind: 'air' })
  for (const d of arms(p)) {
    const top = ramp ? p.y + DECK_TOP + (highDirAt(p.type, p.r) === d ? STEP : 0) : p.y + DECK_TOP
    const hi = Math.max(top, midTop), lo = Math.min(top, midTop)
    const span = (c: number, k: number): [number, number] => k === 0 ? [c - WALK, c + WALK] : k > 0 ? [c + WALK, c + HC] : [c - HC, c - WALK]
    const [x0, x1] = span(cx, DX[d]), [z0, z1] = span(cz, DZ[d])
    const b = { x0, x1, z0, z1 }
    out.push({ ...b, y0: lo - ARM_DEPTH, y1: hi, owner: idx, kind: 'deck' })
    out.push({ ...b, y0: lo, y1: hi + HEAD, owner: idx, kind: 'air' })
  }
  if (p.kind === 'transition-a') {
    // tail: 10 m past the far edge, then along the boundary into the shifted cell (mirror turns the other way)
    const f = OPP[rotDir(S, p.r)] as Dir, side = rotDir(f, p.mirror ? 3 : 1)
    const ex = cx + DX[f] * HC, ez = cz + DZ[f] * HC
    const x0 = Math.min(ex, ex + DX[side] * HC) - WALK, x1 = Math.max(ex, ex + DX[side] * HC) + WALK
    const z0 = Math.min(ez, ez + DZ[side] * HC) - WALK, z1 = Math.max(ez, ez + DZ[side] * HC) + WALK
    out.push({ x0, x1, z0, z1, y0: p.y + DECK_TOP - ARM_DEPTH, y1: p.y + DECK_TOP, owner: idx, kind: 'deck' })
  }
  return out
}

/** Spatial hash over 32 m bins. */
class Hash {
  bins = new Map<string, Box[]>()
  add(b: Box) {
    for (let i = Math.floor(b.x0 / HC); i <= Math.floor((b.x1 - 1e-6) / HC); i++)
      for (let j = Math.floor(b.z0 / HC); j <= Math.floor((b.z1 - 1e-6) / HC); j++) {
        const k = i + ',' + j; const l = this.bins.get(k) ?? []; l.push(b); this.bins.set(k, l)
      }
  }
  at(x: number, z: number) { return this.bins.get(Math.floor(x / HC) + ',' + Math.floor(z / HC)) ?? [] }
  query(q: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }, pred: (b: Box) => boolean): Box | null {
    for (let i = Math.floor(q.x0 / HC); i <= Math.floor((q.x1 - 1e-6) / HC); i++)
      for (let j = Math.floor(q.z0 / HC); j <= Math.floor((q.z1 - 1e-6) / HC); j++)
        for (const b of this.bins.get(i + ',' + j) ?? []) if (pred(b) && hit(b, q)) return b
    return null
  }
}

interface Feat {
  p: Placed; i: number; tier: number; lvl: number; spawnDist: number; traffic: number; exposed: number; exposedDirs: Dir[]
  eligible: boolean; hasExtra: boolean
  // straights
  rampFoot?: boolean; rampTop?: boolean; transAdj?: boolean; run?: number; tierEdge?: boolean
  // turns
  tierTop?: boolean; prominence?: number; viewers?: number
  // forks
  closed?: Dir; backExposed?: boolean; backEmpty?: boolean; edgeStripBusy?: boolean; extraOnClosed?: boolean
  // crosses
  flatRing?: boolean
}

const STRUCT = ['gate', 'tower', 'kiosk', 'plaza']
const MIN_WALK: Record<string, number> = { gate: 4, tower: 4, kiosk: 3, plaza: 3 }
const MIN_PLAN: Record<string, number> = { gate: 2, tower: 3, kiosk: 2, plaza: 2 }
const RUIN_CLUSTER = 3
/** Feasibility probe only (district mix lives in districts.md): share of each type's eligible tiles. */
const PROBE: Array<[string, string, number]> = [
  ['cross', 'plaza', 0.6], ['straight', 'gate', 0.35], ['fork', 'kiosk', 0.4], ['turn', 'tower', 0.25],
  ['ramp', 'broken', 0.3], ['fork', 'broken', 0.15], ['straight', 'broken', 0.12], ['turn', 'broken', 0.12], ['cross', 'broken', 0.2],
]

function analyze(seed: number) {
  const job = startGenJob(seed)
  let res = job.step(1e9)
  while (!res && !job.dead) res = job.step(1e9)
  if (!res || res.winning === null) return null
  const sh = addShiftedLayer(res.tiles, res.winning)
  const tiles = sh.tiles
  const spawn = baseSpawnTile(1, tiles)
  const T = tiles.length
  const idx = new Map<Placed, number>(); tiles.forEach((p, i) => idx.set(p, i))

  // ── walk graph (same rules as scripts/shift-test.ts) ──
  const mainAt = new Map<string, Placed>(), shAt = new Map<string, Placed>()
  for (const p of tiles) (p.lat ? shAt : mainAt).set(p.x + ',' + p.z, p)
  const adj: Array<Set<number>> = tiles.map(() => new Set<number>())
  const link = (a: Placed, b: Placed) => { adj[idx.get(a)!].add(idx.get(b)!); adj[idx.get(b)!].add(idx.get(a)!) }
  let unmatched = 0
  for (const p of tiles) {
    if (p.kind) {
      const sd = rotDir(S, p.r), f = OPP[sd]
      const n = mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd]))
      if (n && !n.kind) link(p, n)
      const corner = (side: number) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
      const right = rotDir(f, 1), left = rotDir(f, 3)
      if (p.kind === 'transition-b') { const R = corner(right), L = corner(left); if (R) link(p, R); if (L) link(p, L) }
      else { const Tt = p.mirror ? corner(left) : corner(right); if (Tt) link(p, Tt) }
      continue
    }
    const at = p.lat ? shAt : mainAt
    for (const d of openingsAt(p.type, p.r)) {
      const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (q && !q.kind && openingsAt(q.type, q.r).has(OPP[d] as Dir) && eq(edgeY(q, OPP[d]), edgeY(p, d))) { link(p, q); continue }
      if (!p.lat && q && q.kind && rotDir(S, q.r) === OPP[d]) continue
      unmatched++
    }
  }
  const bfs = (s: number) => { const d = new Array<number>(T).fill(1e9); d[s] = 0; const q = [s]; for (let h = 0; h < q.length; h++) for (const n of adj[q[h]]) if (d[n] > d[q[h]] + 1) { d[n] = d[q[h]] + 1; q.push(n) } return d }
  const dist = tiles.map((_, i) => bfs(i))
  const si = spawn ? idx.get(spawn)! : 0
  // traffic: subtree size in the BFS tree from spawn (parent = lowest index at distance − 1)
  const parent = new Array<number>(T).fill(-1)
  for (let i = 0; i < T; i++) if (i !== si) { let best = -1; for (const n of adj[i]) if (dist[si][n] === dist[si][i] - 1 && (best < 0 || n < best)) best = n; parent[i] = best }
  const traffic = new Array<number>(T).fill(1)
  const order = [...tiles.keys()].sort((a, b) => dist[si][b] - dist[si][a])
  for (const i of order) if (parent[i] >= 0) traffic[parent[i]] += traffic[i]

  // ── geometry ──
  const hash = new Hash()
  const allBoxes = tiles.map((p, i) => boxesOf(p, i))
  for (const bs of allBoxes) for (const b of bs) hash.add(b)
  const UV = tiles.map(uv)
  const planCells = (a: number, b: number) => Math.hypot(UV[a][0] - UV[b][0], UV[a][1] - UV[b][1]) / 2
  const tierOf = (p: Placed) => p.tier ?? 0
  const lvlOf = (p: Placed) => Math.round((p.y - MIN_Y) / STEP)
  const tierTopY = new Map<number, number>()
  for (const p of tiles) if (!p.kind && !isRamp(p)) tierTopY.set(tierOf(p), Math.max(tierTopY.get(tierOf(p)) ?? -1e9, p.y))

  const feats: Feat[] = tiles.map((p, i) => {
    const exposedDirs: Dir[] = []
    for (const d of ALL_DIRS) {
      let blocked = false
      for (let k = 0; k < T && !blocked; k++) {
        if (k === i) continue
        const du = UV[k][0] - UV[i][0], dv = UV[k][1] - UV[i][1]
        const along = du * DX[d] + dv * DZ[d], lat = Math.abs(du * DZ[d] - dv * DX[d])
        if (along > 0 && lat <= 2) blocked = true
      }
      if (!blocked) exposedDirs.push(d)
    }
    return {
      p, i, tier: tierOf(p), lvl: lvlOf(p), spawnDist: dist[si][i], traffic: traffic[i], exposed: exposedDirs.length, exposedDirs,
      eligible: !p.kind && p !== spawn && p.type !== 'end', hasExtra: !!(p.extra && p.extra.length),
    }
  })

  // line of sight: eye over a viewer deck → tower window band; blocked by any other tile's pier / deck box
  const los = (v: number, t: number, ty: number) => {
    const [vu, vv] = UV[v], [tu, tv] = UV[t]
    const a = { x: vu * HC, y: tiles[v].y + DECK_TOP + EYE + (isRamp(tiles[v]) ? STEP / 2 : 0), z: vv * HC }
    const b = { x: tu * HC, y: ty, z: tv * HC }
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 4)
    for (let k = 1; k < n; k++) {
      const s = k / n, x = a.x + (b.x - a.x) * s, y = a.y + (b.y - a.y) * s, z = a.z + (b.z - a.z) * s
      for (const bx of hash.at(x, z)) {
        if (bx.kind === 'air' || bx.owner === v || bx.owner === t) continue
        if (x > bx.x0 && x < bx.x1 && z > bx.z0 && z < bx.z1 && y > bx.y0 && y < bx.y1) return false
      }
    }
    return true
  }

  for (const f of feats) {
    const p = f.p
    if (!f.eligible) continue
    const nbrs = [...adj[f.i]].map(n => tiles[n])
    if (p.type === 'straight') {
      f.transAdj = nbrs.some(n => !!n.kind)
      f.tierEdge = [...adj[f.i]].some(n => tierOf(tiles[n]) !== f.tier) || nbrs.some(n => n.kind && [...adj[idx.get(n)!]].some(m => tierOf(tiles[m]) !== f.tier))
      for (const d of openingsAt(p.type, p.r)) {
        const q = (p.lat ? shAt : mainAt).get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
        if (!q || !isRamp(q) || !adj[f.i].has(idx.get(q)!)) continue
        if (highDirAt(q.type, q.r) === OPP[d]) f.rampTop = true; else f.rampFoot = true
      }
      let run = 0
      for (const d of openingsAt(p.type, p.r)) {
        let cur = p, k = 0
        while (k < 8) {
          const q = (cur.lat ? shAt : mainAt).get((cur.x + DX[d] * 1) + ',' + (cur.z + DZ[d]))
          if (!q || q.kind || !adj[idx.get(cur)!].has(idx.get(q)!)) break
          if (!(q.type === 'straight' || q.type === 'ramp') || !openingsAt(q.type, q.r).has(d)) { k++; break }
          k++; cur = q
        }
        run = Math.max(run, k)
      }
      f.run = run
    }
    if (p.type === 'turn') {
      f.tierTop = eq(p.y, tierTopY.get(f.tier) ?? -1)
      let near = -1e9
      for (let k = 0; k < T; k++) if (k !== f.i && planCells(k, f.i) <= 3) near = Math.max(near, tiles[k].y + (isRamp(tiles[k]) ? STEP : 0) + DECK_TOP)
      f.prominence = p.y + TOWER_H - near
      let vis = 0
      for (let k = 0; k < T; k++) { const d = planCells(k, f.i); if (d >= 2 && d <= 8 && los(k, f.i, p.y + TOWER_EYE)) vis++ }
      f.viewers = vis
    }
    if (p.type === 'fork') {
      const closed = rotDir(E, p.r); f.closed = closed
      f.extraOnClosed = (p.extra ?? []).includes(closed)
      f.backExposed = f.exposedDirs.includes(closed)
      f.backEmpty = !(p.lat ? shAt : mainAt).has((p.x + DX[closed]) + ',' + (p.z + DZ[closed]))
      // other-lattice structure in the closed side's boundary strip (10 m inside the edge), y in [deck−6, deck+16]
      const [u, v] = uv(p), cx = u * HC + DX[closed] * (HC - 5), cz = v * HC + DZ[closed] * (HC - 5)
      const strip = { x0: cx - (DX[closed] ? 5 : HC), x1: cx + (DX[closed] ? 5 : HC), z0: cz - (DZ[closed] ? 5 : HC), z1: cz + (DZ[closed] ? 5 : HC), y0: p.y - 6, y1: p.y + 16 }
      f.edgeStripBusy = !!hash.query(strip, b => b.owner !== f.i && b.kind !== 'air')
    }
    if (p.type === 'cross') {
      f.flatRing = nbrs.length === 4 && nbrs.every(n => !isRamp(n) && !n.kind && eq(n.y, p.y))
    }
  }

  // ── landmark candidate counts ──
  const E_ = feats.filter(f => f.eligible)
  const by = (t: string) => E_.filter(f => f.p.type === t)
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 }
  const medTraffic = median(E_.map(f => f.traffic))
  const counts: Record<string, number> = {
    tiles: T, transitions: tiles.filter(p => !!p.kind).length, eligible: E_.length, withExtra: E_.filter(f => f.hasExtra).length,
    straight: by('straight').length, turn: by('turn').length, fork: by('fork').length, cross: by('cross').length, ramp: by('ramp').length,
    'gate.ok': by('straight').filter(f => !f.hasExtra).length,
    'gate.rampFoot': by('straight').filter(f => f.rampFoot).length,
    'gate.rampTop': by('straight').filter(f => f.rampTop).length,
    'gate.rampEither': by('straight').filter(f => f.rampFoot || f.rampTop).length,
    'gate.transAdj': by('straight').filter(f => f.transAdj).length,
    'gate.tierEdge': by('straight').filter(f => f.tierEdge).length,
    'gate.run>=2': by('straight').filter(f => (f.run ?? 0) >= 2).length,
    'gate.spawn1-2': by('straight').filter(f => f.spawnDist >= 1 && f.spawnDist <= 2).length,
    'tower.tierTop': by('turn').filter(f => f.tierTop).length,
    'tower.exposed>=1': by('turn').filter(f => f.exposed >= 1).length,
    'tower.exposed>=2': by('turn').filter(f => f.exposed >= 2).length,
    'tower.prom>=1step': by('turn').filter(f => (f.prominence ?? 0) >= STEP).length,
    'tower.prom>=0': by('turn').filter(f => (f.prominence ?? 0) >= 0).length,
    'tower.viewers>=10': by('turn').filter(f => (f.viewers ?? 0) >= 10).length,
    'tower.viewers>=20': by('turn').filter(f => (f.viewers ?? 0) >= 20).length,
    'tower.viewers>=40': by('turn').filter(f => (f.viewers ?? 0) >= 40).length,
    'tower.viewers>=60': by('turn').filter(f => (f.viewers ?? 0) >= 60).length,
    'tower.viewersP50': median(by('turn').map(f => f.viewers ?? 0)),
    'tower.viewersMax': Math.max(0, ...by('turn').map(f => f.viewers ?? 0)),
    'tower.edgeOrTop': by('turn').filter(f => f.exposed >= 1 || f.tierTop).length,
    'extra.straight': by('straight').filter(f => f.hasExtra).length,
    'extra.turn': by('turn').filter(f => f.hasExtra).length,
    'extra.fork': by('fork').filter(f => f.hasExtra).length,
    'kiosk.ok': by('fork').filter(f => !f.extraOnClosed).length,
    'kiosk.extraOnClosed': by('fork').filter(f => f.extraOnClosed).length,
    'kiosk.backExposed': by('fork').filter(f => f.backExposed).length,
    'kiosk.backEmpty': by('fork').filter(f => f.backEmpty).length,
    'kiosk.edgeStripBusy': by('fork').filter(f => f.edgeStripBusy).length,
    'kiosk.transAdj': by('fork').filter(f => [...adj[f.i]].some(n => !!tiles[n].kind)).length,
    'plaza.flatRing': by('cross').filter(f => f.flatRing).length,
    'ruin.ramp.lowTier': by('ramp').filter(f => f.tier <= 1).length,
    'ruin.ramp.ok(spawn>=3)': by('ramp').filter(f => f.spawnDist >= 3).length,
    'ruin.ramp.exposed': by('ramp').filter(f => f.exposed >= 1).length,
    'ruin.any.lowTraffic': E_.filter(f => f.traffic <= medTraffic && f.spawnDist >= 3).length,
    'spawnNbrsEligible': E_.filter(f => f.spawnDist === 1).length,
    unmatchedOpenings: unmatched,
    deadEnds: tiles.filter((_, i) => adj[i].size === 1).length,
    endTiles: tiles.filter(p => p.type === 'end').length,
  }
  // structure-candidate adjacency (how often the "never adjacent" rule bites)
  const structType = (f: Feat) => f.eligible && (f.p.type === 'turn' || f.p.type === 'fork' || f.p.type === 'cross' || (f.p.type === 'straight' && !f.hasExtra))
  let adjPairs = 0
  for (const f of E_) if (structType(f)) for (const n of adj[f.i]) if (n > f.i && structType(feats[n])) adjPairs++
  counts['structPairsAdjacent'] = adjPairs

  // ── greedy feasibility probe (rules from landmarks.md) ──
  const score = (f: Feat, v: string): number | null => {
    const p = f.p, j = jitter(seed, p, v)
    if (!f.eligible) return null
    const ruin = v === 'broken'
    if (ruin) {
      if (f.spawnDist <= 2 || f.hasExtra) return null
      let s = 1 + (f.tier <= 1 ? 1.5 : 0) + Math.min(2, f.exposed) + (f.traffic <= medTraffic ? 1 : 0) + (f.spawnDist >= 5 ? 1 : 0)
      if (p.type === 'turn' && f.tierTop) s -= 1
      return s + 1.5 * j
    }
    if (v === 'gate') {
      if (p.type !== 'straight' || f.hasExtra) return null
      const ramp = f.rampFoot && f.rampTop ? 2.5 : f.rampFoot ? 2 : f.rampTop ? 1.5 : 0
      return 1 + (f.transAdj ? 3 : 0) + ramp + 0.5 * Math.min(4, f.run ?? 0) + (f.tierEdge ? 1 : 0) + (f.spawnDist >= 1 && f.spawnDist <= 2 ? 1 : 0) + 1.5 * j
    }
    if (v === 'tower') {
      if (p.type !== 'turn') return null
      return 1 + (f.tierTop ? 2 : 0) + Math.min(2, f.exposed) + Math.max(0, Math.min(3, (f.prominence ?? 0) / STEP)) + 1.5 * Math.min(1, (f.viewers ?? 0) / 60) + 1.5 * j
    }
    if (v === 'kiosk') {
      if (p.type !== 'fork' || f.hasExtra) return null
      const trans = [...adj[f.i]].some(n => !!tiles[n].kind)
      return 1 + (trans ? 2 : 0) + (f.backExposed ? 1.5 : f.backEmpty ? 0.75 : 0) + Math.min(1, f.traffic / (T / 4)) + 1.5 * j
    }
    if (v === 'plaza') {
      if (p.type !== 'cross') return null
      return 1 + 1.5 * Math.min(1, f.traffic / (T / 4)) + (f.flatRing ? 1 : 0) + 1.5 * j
    }
    return null
  }
  const assigned = new Map<number, string>()
  const ruinComp = (i: number): number => { const seen = new Set([i]); const q = [i]; while (q.length) for (const n of adj[q.pop()!]) if (!seen.has(n) && assigned.get(n) === 'broken') { seen.add(n); q.push(n) } return seen.size }
  const canPlace = (i: number, v: string) => {
    if (assigned.has(i)) return false
    const isS = STRUCT.includes(v)
    for (const [k, w] of assigned) {
      const wS = STRUCT.includes(w), d = dist[i][k], pc = planCells(i, k), dy = Math.abs(tiles[i].y - tiles[k].y)
      if (isS && wS) {
        if (d < 2) return false
        if (pc < 1 && dy < 3 * STEP) return false
        if (v === w && (d < MIN_WALK[v] || pc < MIN_PLAN[v])) return false
      } else if (isS !== wS) {
        if (d < 2) return false
      }
    }
    if (v === 'broken') { assigned.set(i, v); const c = ruinComp(i); assigned.delete(i); if (c > RUIN_CLUSTER) return false }
    return true
  }
  const probe: Record<string, { quota: number; placed: number; candidates: number }> = {}
  for (const [type, v, share] of PROBE) {
    const pool = E_.filter(f => f.p.type === type)
    const quota = Math.round(share * pool.length)
    const cands = pool.map(f => ({ f, s: score(f, v) })).filter(c => c.s !== null).sort((a, b) => b.s! - a.s! || a.f.i - b.f.i)
    let placed = 0
    for (const c of cands) { if (placed >= quota) break; if (canPlace(c.f.i, v)) { assigned.set(c.f.i, v); placed++ } }
    probe[type + ':' + v] = { quota, placed, candidates: cands.length }
  }
  counts['probe.swapped'] = assigned.size
  counts['probe.share%'] = Math.round(1000 * assigned.size / Math.max(1, E_.length)) / 10

  // ── fillers (pass 2) ──
  const deckOrPier = (b: Box) => b.kind !== 'air'
  const allMainCols = [...tiles.filter(p => !p.lat)].map(p => [p.x, p.z])
  const allShCols = [...tiles.filter(p => p.lat)].map(p => [p.x, p.z])
  const span = (cols: number[][]) => cols.length ? [Math.min(...cols.map(c => c[0])) - 1, Math.max(...cols.map(c => c[0])) + 1, Math.min(...cols.map(c => c[1])) - 1, Math.max(...cols.map(c => c[1])) + 1] : [0, -1, 0, -1]
  const maxTop = Math.max(...tiles.map(p => p.y + (isRamp(p) ? STEP : 0))) + 60
  const F: Record<string, number> = { court2: 0, court3: 0, court4: 0, court3same: 0, faced3: 0, courtBoxClash: 0, courtReachClash: 0 }
  const courtsPerTierBand: Record<string, number> = {}
  /** Side lining of an empty cell: other-lattice arms along each side. */
  function courtAt(lat: 0 | 1, a: number, b: number) {
    const U = lat ? 2 * a + 2 : 2 * a + 1, V = lat ? 2 * b + 2 : 2 * b + 1
    const lined: number[] = []; let sloped = 0, faced = 0
    for (const d of ALL_DIRS) {
      const mu = U + DX[d], mv = V + DZ[d], pd = rotDir(d, 1)
      const halves: Array<number | null> = []
      for (const sgn of [1, -1]) {
        const cu = mu + sgn * DX[pd], cv = mv + sgn * DZ[pd]
        const toward = (sgn === 1 ? OPP[pd] : pd) as Dir
        // corner holds an other-lattice tile: lat 0 cell → shifted at even corners; lat 1 cell → main at odd corners
        const t = lat ? mainAt.get(((cu - 1) / 2) + ',' + ((cv - 1) / 2)) : shAt.get(((cu - 2) / 2) + ',' + ((cv - 2) / 2))
        if (!t || !arms(t).includes(toward)) { halves.push(null); continue }
        if (isRamp(t)) sloped++
        halves.push(t.kind ? t.y : edgeY(t, toward))
      }
      if (halves[0] !== null && halves[1] !== null) lined.push(halves[0])
      const nb = (lat ? shAt : mainAt).get((a + DX[d]) + ',' + (b + DZ[d]))
      if (nb) faced++
    }
    return { lined, sloped, faced, U, V }
  }
  for (const lat of [0, 1] as Array<0 | 1>) {
    const [x0, x1, z0, z1] = span(lat ? allShCols : allMainCols)
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) {
      if ((lat ? shAt : mainAt).has(a + ',' + b)) continue
      const c = courtAt(lat, a, b)
      if (c.faced >= 3) F.faced3++
      if (c.lined.length < 2) continue
      // 3D check: the court column (±12 m, ground to sky) must not touch any pier / deck; ±(12+6) must not touch any deck
      const q = { x0: c.U * HC - COURT_HALF, x1: c.U * HC + COURT_HALF, z0: c.V * HC - COURT_HALF, z1: c.V * HC + COURT_HALF, y0: 0, y1: maxTop }
      if (hash.query({ ...q, x0: q.x0 - CLEAR, x1: q.x1 + CLEAR, z0: q.z0 - CLEAR, z1: q.z1 + CLEAR }, deckOrPier)) { F.courtBoxClash++; continue }
      if (hash.query({ ...q, x0: q.x0 - JUMP_GAP, x1: q.x1 + JUMP_GAP, z0: q.z0 - JUMP_GAP, z1: q.z1 + JUMP_GAP }, bx => bx.kind === 'deck')) { F.courtReachClash++; continue }
      if (c.lined.length === 2) F.court2++
      if (c.lined.length >= 3) {
        F.court3++
        const lv = 'court3.lvl' + Math.round((Math.min(...c.lined) - MIN_Y) / STEP); F[lv] = (F[lv] ?? 0) + 1
        const h = c.lined[0]
        if (c.lined.every(y => eq(y, h)) && c.sloped === 0) { F.court3same++; const band = 'lvl' + Math.round((h - MIN_Y) / STEP); courtsPerTierBand[band] = (courtsPerTierBand[band] ?? 0) + 1 }
      }
      if (c.lined.length === 4) F.court4++
    }
  }
  // pier ties: same-lattice 4-neighbours, both closed toward each other (no link), arch band clear in 3D
  F.tiePairs = 0; F.tieOk = 0; F.tieDy0 = 0; F.tieDy1 = 0; F.tieDy2p = 0; F.tieClash = 0; F.tieLowWater = 0
  for (const p of tiles) {
    if (p.kind) continue
    for (const d of [0, 1] as Dir[]) { // N and E only, each pair once
      const q = (p.lat ? shAt : mainAt).get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
      if (!q || q.kind) continue
      if (arms(p).includes(d) || arms(q).includes(OPP[d] as Dir)) continue
      F.tiePairs++
      const dy = Math.round(Math.abs(p.y - q.y) / STEP)
      const crown = Math.min(p.y, q.y) + DECK_TOP - ARCH_DROP
      if (crown - ARCH_THICK < 3) { F.tieLowWater++; continue }
      const [pu, pv] = uv(p), [qu, qv] = uv(q)
      const box = {
        x0: Math.min(pu, qu) * HC + (DX[d] ? PIER : -3) - CLEAR, x1: Math.max(pu, qu) * HC - (DX[d] ? PIER : -3) + CLEAR,
        z0: Math.min(pv, qv) * HC + (DZ[d] ? PIER : -3) - CLEAR, z1: Math.max(pv, qv) * HC - (DZ[d] ? PIER : -3) + CLEAR,
        y0: crown - ARCH_THICK - CLEAR, y1: crown + CLEAR,
      }
      const pi = idx.get(p)!, qi = idx.get(q)!
      if (hash.query(box, bx => !((bx.owner === pi || bx.owner === qi) && bx.kind === 'pier'))) { F.tieClash++; continue }
      F.tieOk++
      const lowT = 'tieOk.tier' + (p.y <= q.y ? tierOf(p) : tierOf(q)); F[lowT] = (F[lowT] ?? 0) + 1
      if (dy === 0) F.tieDy0++; else if (dy === 1) F.tieDy1++; else F.tieDy2p++
    }
  }
  // lost links: same-lattice tiles two apart in line, empty middle column, both closed toward it, same flat height
  F.gapPairs = 0; F.gapPairsSameY = 0
  for (const p of tiles) {
    if (p.kind) continue
    for (const d of [0, 1] as Dir[]) {
      const at = p.lat ? shAt : mainAt
      if (at.has((p.x + DX[d]) + ',' + (p.z + DZ[d]))) continue
      const q = at.get((p.x + 2 * DX[d]) + ',' + (p.z + 2 * DZ[d]))
      if (!q || q.kind || arms(p).includes(d) || arms(q).includes(OPP[d] as Dir)) continue
      F.gapPairs++
      if (!isRamp(p) && !isRamp(q) && eq(p.y, q.y)) F.gapPairsSameY++
    }
  }
  // diagonal buttress: main tile + shifted tile on one of its corners
  F.diagPairs = 0
  for (const p of tiles) if (!p.lat && !p.kind) for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const s = shAt.get((p.x + ox) + ',' + (p.z + oz)); if (s) F.diagPairs++ }

  const sig = [...assigned].map(([i, v]) => `${tiles[i].lat ? 's' : 'm'}${tiles[i].x},${tiles[i].z},${r3(tiles[i].y)}=${v}`).sort().join(';')
  return { sig, seed, winning: res.winning, tiers: sh.stats.tiersBuilt, spawn: spawn ? `${spawn.type}@${spawn.x},${spawn.z} tier ${spawn.tier ?? 0}` : 'none', counts, probe, fillers: F, courtsByLevel: courtsPerTierBand }
}

const first = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 20)
const rows: any[] = []
for (let s = first; s < first + count; s++) {
  const t0 = Date.now()
  const r = analyze(s)
  if (!r) { console.log('seed', s, 'failed'); continue }
  rows.push(r)
  console.log(`seed ${s} (win ${r.winning}) tiers ${r.tiers} tiles ${r.counts.tiles} eligible ${r.counts.eligible} spawn ${r.spawn} · probe ${r.counts['probe.swapped']} (${r.counts['probe.share%']}%) · ${Date.now() - t0} ms`)
}
{
  const again = analyze(first)
  const same = !!again && rows.length > 0 && again.sig === rows[0].sig
  console.log(`determinism: seed ${first} re-run gives ${same ? 'the same' : 'a DIFFERENT'} assignment (${again?.sig.split(';').length ?? 0} swaps)`)
}
for (const r of rows) delete r.sig
// aggregate: min / mean / max per key
const agg = (get: (r: any) => Record<string, number>) => {
  const keys = new Set<string>(); rows.forEach(r => Object.keys(get(r)).forEach(k => keys.add(k)))
  const out: Record<string, string> = {}
  for (const k of keys) { const v = rows.map(r => get(r)[k] ?? 0); out[k] = `${Math.min(...v)} / ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} / ${Math.max(...v)}` }
  return out
}
const probeAgg: Record<string, string> = {}
for (const [type, v] of PROBE) {
  const k = type + ':' + v
  const q = rows.map(r => r.probe[k].quota), p = rows.map(r => r.probe[k].placed), c = rows.map(r => r.probe[k].candidates)
  const m = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)
  probeAgg[k] = `cand ${m(c)} · quota ${m(q)} · placed ${m(p)} (min ${Math.min(...p)}, shortfall seeds ${rows.filter(r => r.probe[k].placed < r.probe[k].quota).length})`
}
const summary = {
  config: { gridSize: CONFIG.gridSize, tiers: CONFIG.levels.count, cell: CONFIG.cellSize, step: STEP },
  seeds: rows.map(r => ({ seed: r.seed, winning: r.winning, tiers: r.tiers, spawn: r.spawn })),
  landmarkCounts: agg(r => r.counts),
  probe: probeAgg,
  fillerCounts: agg(r => r.fillers),
  courtsByLevel: agg(r => r.courtsByLevel),
  perSeed: rows,
}
console.log('\n=== landmark candidate counts (min / mean / max over seeds) ===')
for (const [k, v] of Object.entries(summary.landmarkCounts)) console.log(k.padEnd(26), v)
console.log('\n=== greedy probe ===')
for (const [k, v] of Object.entries(probeAgg)) console.log(k.padEnd(18), v)
console.log('\n=== filler candidate counts (min / mean / max) ===')
for (const [k, v] of Object.entries(summary.fillerCounts)) console.log(k.padEnd(16), v)
console.log('\ncourts (3+ lined sides, one height) by level:', JSON.stringify(summary.courtsByLevel))
// run from the project root (the compiled file lives in TEMP)
writeFileSync(join(process.cwd(), 'tilework', 'variants_plan', 'rules', 'site_counts.json'), JSON.stringify(summary, null, 1))
