/**
 * Headless check of the shifted lattice + transitions (src/level/shift.ts), independent of its search code.
 *   npx tsx scripts/shift-test.ts [first] [count]
 * Per seed: main generator → addShiftedLayer, then
 *   1. sockets: every opening (main, shifted, transition) lands on a matching opening at the same height;
 *   2. connectivity: every tile reachable from the main spawn tile;
 *   3. overlap: tiles as boxes (pier, deck/arch per arm, measured soffit depths) — no two tiles' boxes
 *      intersect. Exempt by design: the transition-b arch-top notch vs the two shifted tiles it sits under.
 */
import { CONFIG } from '../src/config'

async function main() {
  const { generateWithRetry, getPlacedTilesInOrder, STEP, BASE_Y, TILE_SCALE, CELL } = await import('../src/level/generator')
  const { addShiftedLayer, mainEdge, shiftEdge } = await import('../src/level/shift')
  const { openingsAt, highDirAt, rotDir, OPP, DX, DZ, S, TILESET } = await import('../src/level/tiles')
  type P = ReturnType<typeof getPlacedTilesInOrder>[number]
  const from = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 100)
  const r3 = (y: number) => Math.round(y * 1000) / 1000
  const eq = (a: number, b: number) => Math.abs(a - b) < 0.01
  const edgeY = (p: P, d: number) => r3(p.y + (highDirAt(p.type, p.r) === d ? STEP : 0))
  type Box = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; tag?: string }
  // canonical boxes in tile-local metres (cell centre origin, Y relative to tile y)
  const rotBox = (b: Box, r: number, mirror: boolean): Box => {
    let pts = [[b.x0, b.z0], [b.x1, b.z1]].map(([x, z]) => [mirror ? -x : x, z])
    for (let k = 0; k < r; k++) pts = pts.map(([x, z]) => [z, -x])
    return { x0: Math.min(pts[0][0], pts[1][0]), x1: Math.max(pts[0][0], pts[1][0]), z0: Math.min(pts[0][1], pts[1][1]), z1: Math.max(pts[0][1], pts[1][1]), y0: b.y0, y1: b.y1, tag: b.tag }
  }
  const armN = (outerTop = 0.25, outerBot = -4.05): Box[] => [
    { x0: -5, x1: 5, z0: 5, z1: 11, y0: -13.75, y1: 0.25 },
    { x0: -5, x1: 5, z0: 11, z1: 16, y0: outerBot, y1: outerTop },
  ]
  const SC = TILE_SCALE // boxes below are in native tile units (32-unit cells), scaled by SC in worldBoxes
  const deck = (z: number) => 0.25 + (STEP / SC) * (z + 16) / 32
  function localBoxes(p: P): Box[] {
    // pier: GLB goes 100 m down, render.ts extends it with a box to the ground → model it to world y = 0
    const centre: Box = { x0: -5, x1: 5, z0: -5, z1: 5, y0: Math.min(-TILESET.pierDepth, -p.y / SC), y1: 0.25 }
    if (p.kind === 'transition-b') return [centre, ...armN().map(b => rotBox(b, 2, false)), armN()[0], { x0: -5, x1: 5, z0: 11, z1: 16, y0: -4.05, y1: -2.75, tag: 'notch' }]
    if (p.kind === 'transition-a') return [centre, ...armN().map(b => rotBox(b, 2, false)), ...armN(),
      { x0: -5, x1: 5, z0: 16, z1: 21, y0: -2.75, y1: 0.25 }, { x0: 5, x1: 11, z0: 11, z1: 21, y0: -13.75, y1: 0.25 }]
    if (p.type === 'ramp') return [
      { ...centre, y1: deck(5) },
      { x0: -5, x1: 5, z0: 5, z1: 11, y0: deck(5) - 13.75, y1: deck(11) }, { x0: -5, x1: 5, z0: 11, z1: 16, y0: deck(11) - 4.05, y1: deck(16) },
      { x0: -5, x1: 5, z0: -11, z1: -5, y0: deck(-11) - 13.75, y1: deck(-5) }, { x0: -5, x1: 5, z0: -16, z1: -11, y0: deck(-16) - 4.05, y1: deck(-11) },
    ].map(b => rotBox(b, p.r, false))
    const out = [centre]
    for (const d of openingsAt(p.type, p.r)) out.push(...armN().map(b => rotBox(b, d, false)))
    return out
  }
  const worldBoxes = (p: P): Box[] => {
    const cx = CELL * p.x + CELL / 2 + (p.lat ? CELL / 2 : 0), cz = CELL * p.z + CELL / 2 + (p.lat ? CELL / 2 : 0)
    const raw = p.kind ? localBoxes(p).map(b => rotBox(b, p.r, !!p.mirror)) : localBoxes(p)
    return raw.map(b => ({ x0: b.x0 * SC + cx, x1: b.x1 * SC + cx, z0: b.z0 * SC + cz, z1: b.z1 * SC + cz, y0: b.y0 * SC + p.y, y1: b.y1 * SC + p.y, tag: b.tag }))
  }
  const hit = (a: Box, b: Box) => a.x0 < b.x1 - 0.02 && b.x0 < a.x1 - 0.02 && a.z0 < b.z1 - 0.02 && b.z0 < a.z1 - 0.02 && a.y0 < b.y1 - 0.02 && b.y0 < a.y1 - 0.02

  let built = 0, shiftedOk = 0, problems = 0, trA = 0, trAm = 0, trB = 0, under = 0, sTiles = 0, maxMs = 0, totMs = 0, allTiles = 0, maxTiles = 0, minHead = 1e9, maxTop = 0
  const tierHist: Record<number, number> = {}
  let maxFoot = 0, footSum = 0
  const failKinds: Record<string, number> = { unmatched: 0, unreachable: 0, overlap: 0, headroom: 0, column: 0 }
  for (let s = from; s < from + count; s++) {
    const win = generateWithRetry(s, 20)
    if (win === null) { console.log('seed', s, 'main generator failed'); problems++; continue }
    built++
    const t0 = Date.now()
    const res = addShiftedLayer(getPlacedTilesInOrder(), win)
    maxMs = Math.max(maxMs, Date.now() - t0); totMs += Date.now() - t0
    const st = res.stats
    tierHist[st.tiersBuilt] = (tierHist[st.tiersBuilt] ?? 0) + 1
    allTiles += res.tiles.length; maxTiles = Math.max(maxTiles, res.tiles.length)
    { const xs = res.tiles.map(p => CELL * p.x + (p.lat ? CELL : CELL / 2)), zs = res.tiles.map(p => CELL * p.z + (p.lat ? CELL : CELL / 2)); const w = Math.max(...xs) - Math.min(...xs) + CELL, d = Math.max(...zs) - Math.min(...zs) + CELL; maxFoot = Math.max(maxFoot, w, d); footSum += w * d / 256 }
    for (const p of res.tiles) maxTop = Math.max(maxTop, p.y + (p.type === 'ramp' ? STEP : 0))
    if (count <= 10 || st.tiersBuilt < CONFIG.levels.count) console.log('seed', s, 'tiers', st.tiersBuilt, st.reason)
    if (!st.ok) continue
    shiftedOk++; trA += st.transA; trAm += st.transAMirror; trB += st.transB; under += st.under; sTiles += st.shifted
    const tiles = res.tiles
    const errs: string[] = []
    const mainAt = new Map<string, P>(), shAt = new Map<string, P>()
    for (const p of tiles) { const m = p.lat ? shAt : mainAt; if (m.has(p.x + ',' + p.z)) errs.push('column used twice ' + (p.lat ? 'S' : 'M') + ' ' + p.x + ',' + p.z); m.set(p.x + ',' + p.z, p) }
    // headroom at crossing points: arms of the two lattices (plus transition sockets) never share a height
    const cross = new Map<string, Array<{ h: number; lat: number; ramp: boolean }>>()
    for (const p of tiles) {
      const ds = p.kind ? [rotDir(S, p.r)] : [...openingsAt(p.type, p.r)]
      for (const d of ds) { const k = p.lat ? shiftEdge(p.x, p.z, d) : mainEdge(p.x, p.z, d); const l = cross.get(k) ?? []; l.push({ h: p.kind ? p.y : edgeY(p, d), lat: p.lat ? 1 : 0, ramp: p.type === 'ramp' }); cross.set(k, l) }
    }
    for (const [k, l] of cross) for (const a of l) for (const b of l) {
      if (a.lat !== 0 || b.lat !== 1) continue
      const head = Math.abs(a.h - b.h) - 4.02 * SC - (a.ramp || b.ramp ? 1.68 * SC : 0)
      if (Math.abs(a.h - b.h) < STEP - 0.01) errs.push('headroom: crossing ' + k + ' at ' + a.h + ' / ' + b.h)
      else minHead = Math.min(minHead, head)
    }
    const adj = new Map<P, Set<P>>(); tiles.forEach(p => adj.set(p, new Set()))
    const link = (a: P, b: P) => { adj.get(a)!.add(b); adj.get(b)!.add(a) }
    const isT = (p?: P) => !!p && !!p.kind
    for (const p of tiles) {
      if (p.kind) {
        const sd = rotDir(S, p.r), f = OPP[sd]
        const n = mainAt.get((p.x + DX[sd]) + ',' + (p.z + DZ[sd]))
        if (!n || isT(n) || !openingsAt(n.type, n.r).has(OPP[sd]) || !eq(edgeY(n, OPP[sd]), p.y)) errs.push('transition socket unmatched at ' + p.x + ',' + p.z)
        else link(p, n)
        const corner = (side: number) => { const ox = DX[f] + DX[side], oz = DZ[f] + DZ[side]; return shAt.get((p.x + (ox > 0 ? 0 : -1)) + ',' + (p.z + (oz > 0 ? 0 : -1))) }
        const right = rotDir(f, 1), left = rotDir(f, 3)
        if (p.kind === 'transition-b') {
          const R = corner(right), L = corner(left)
          if (!R || !L || R.type === 'ramp' || L.type === 'ramp' || !eq(R.y, p.y) || !eq(L.y, p.y) || !openingsAt(R.type, R.r).has(left) || !openingsAt(L.type, L.r).has(right)) errs.push('transition-b blue side unmatched')
          else { link(p, R); link(p, L) }
        } else {
          const T = p.mirror ? corner(left) : corner(right), side = p.mirror ? right : left
          if (!T || T.type === 'ramp' || !eq(T.y, p.y) || !(T.extra ?? []).includes(side) || openingsAt(T.type, T.r).has(side)) errs.push('transition-a blue side unmatched')
          else link(p, T)
        }
        continue
      }
      const at = p.lat ? shAt : mainAt
      for (const d of openingsAt(p.type, p.r)) {
        const q = at.get((p.x + DX[d]) + ',' + (p.z + DZ[d]))
        if (q && !isT(q) && openingsAt(q.type, q.r).has(OPP[d]) && eq(edgeY(q, OPP[d]), edgeY(p, d))) { link(p, q); continue }
        if (!p.lat && q && isT(q) && rotDir(S, q.r) === OPP[d] && eq(q.y, edgeY(p, d))) continue
        errs.push((p.lat ? 'shifted' : 'main') + ' opening unmatched ' + p.type + ' at ' + p.x + ',' + p.z + ' dir ' + d)
      }
      for (const d of p.extra ?? []) {
        const key = shiftEdge(p.x, p.z, d)
        const tr = tiles.find(t => t.kind === 'transition-a' && mainEdge(t.x, t.z, OPP[rotDir(S, t.r)]) === key)
        if (!tr) errs.push('extra opening without transition-a at ' + p.x + ',' + p.z)
      }
    }
    // connectivity from the first main tile (spawn base)
    const start = tiles.find(p => !p.lat && !p.kind && p.order === 0) ?? tiles[0]
    const seen = new Set<P>([start]); const q = [start]
    while (q.length) for (const n of adj.get(q.pop()!)!) if (!seen.has(n)) { seen.add(n); q.push(n) }
    if (seen.size !== tiles.length) errs.push('unreachable tiles: ' + (tiles.length - seen.size))
    // overlap
    const boxes = tiles.map(worldBoxes)
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      const A = tiles[i], B = tiles[j]
      for (const a of boxes[i]) for (const b of boxes[j]) {
        if (!hit(a, b)) continue
        const notch = (a.tag === 'notch' && B.lat && adj.get(A)!.has(B)) || (b.tag === 'notch' && A.lat && adj.get(B)!.has(A))
        if (notch) continue
        errs.push('overlap ' + (A.kind ?? A.type) + (A.lat ? '(shift)' : '') + '@' + A.x + ',' + A.z + ',' + A.y + ' × ' + (B.kind ?? B.type) + (B.lat ? '(shift)' : '') + '@' + B.x + ',' + B.z + ',' + B.y)
      }
    }
    if (errs.length) {
      problems++; console.log('seed', s, 'FAIL', [...new Set(errs)].slice(0, 6).join(' | '))
      for (const e of errs) { const k = e.startsWith('overlap') ? 'overlap' : e.startsWith('headroom') ? 'headroom' : e.startsWith('unreachable') ? 'unreachable' : e.startsWith('column') ? 'column' : 'unmatched'; failKinds[k]++ }
    }
  }
  console.log('seeds ' + from + '..' + (from + count - 1) + ': main built ' + built + '/' + count + ', shifted layer ' + shiftedOk + '/' + built +
    ', checks failed ' + problems + ', avg shifted tiles ' + (sTiles / Math.max(1, shiftedOk)).toFixed(1) + ', avg crossings ' + (under / Math.max(1, shiftedOk)).toFixed(1) +
    ', transitions a/a-mirror/b ' + trA + '/' + trAm + '/' + trB + ', max shift ms ' + maxMs)
  console.log('tiers reached (seeds): ' + Object.keys(tierHist).sort().map(k => k + ' tiers: ' + tierHist[Number(k)]).join(', '))
  console.log('failures by kind (error lines): ' + JSON.stringify(failKinds) + ', min crossing headroom ' + minHead.toFixed(2) + ' m, highest deck ' + maxTop.toFixed(1) + ' m')
  console.log('footprint: largest side ' + maxFoot + ' m (' + (maxFoot / 16) + ' parcels), avg bounding area ' + (footSum / Math.max(1, built)).toFixed(0) + ' parcels; scene ' + CONFIG.parcels + '×' + CONFIG.parcels)
  console.log('tiles per level: avg ' + (allTiles / Math.max(1, built)).toFixed(1) + ', max ' + maxTiles + '; tier step ms avg ' + (totMs / Math.max(1, built)).toFixed(0) + ', max ' + maxMs)
  process.exit(problems ? 1 : 0)
}
main()
