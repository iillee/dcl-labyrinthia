/** Tri totals + column-bulge clip check for the modelled-masonry tiles: npx tsx tilework/arch-check.ts <first> <count> */
import { readFileSync } from 'fs'
async function main() {
  const { CONFIG } = await import('../src/config')
  const { generateWithRetry, getPlacedTilesInOrder, STEP, TILE_SCALE, CELL } = await import('../src/level/generator')
  const { addShiftedLayer } = await import('../src/level/shift')
  const { openingsAt, TILES, TILESET } = await import('../src/level/tiles')
  type P = ReturnType<typeof getPlacedTilesInOrder>[number]
  const from = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 5)
  const recs: any[] = readFileSync('tilework/arch_all_out/gen_log.txt', 'utf8').split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l))
  const rec = (file: string) => recs.find(r => r.file === file)
  const SC = TILE_SCALE
  const DEPTHS = [20, 45, 70, 100]
  const liteFile = (base: string, y: number) => { const need = y / SC + 0.5; const d = DEPTHS.find(d => d >= need) ?? 100; return base + '-lite-d' + d + '.glb' }
  type Box = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; tag?: string }
  const rotBox = (b: Box, r: number, mirror: boolean): Box => {
    let pts = [[b.x0, b.z0], [b.x1, b.z1]].map(([x, z]) => [mirror ? -x : x, z])
    for (let k = 0; k < r; k++) pts = pts.map(([x, z]) => [z, -x])
    return { x0: Math.min(pts[0][0], pts[1][0]), x1: Math.max(pts[0][0], pts[1][0]), z0: Math.min(pts[0][1], pts[1][1]), z1: Math.max(pts[0][1], pts[1][1]), y0: b.y0, y1: b.y1, tag: b.tag }
  }
  const deck = (z: number) => 0.25 + (STEP / SC) * (z + 16) / 32
  function localBoxes(p: P, drop: number, pier: number, ring: number): Box[] {
    // arm boxes widen sideways by 'ring' (voussoirs/impost), arch undersides drop by 'drop', pier widens by 'pier' (column blocks)
    const armN = (outerTop = 0.25, outerBot = -4.05): Box[] => [
      { x0: -5 - ring, x1: 5 + ring, z0: 5, z1: 11, y0: -13.75 - drop, y1: 0.25 },
      { x0: -5 - ring, x1: 5 + ring, z0: 11, z1: 16, y0: outerBot - drop, y1: outerTop },
    ]
    const centre: Box = { x0: -5 - pier, x1: 5 + pier, z0: -5 - pier, z1: 5 + pier, y0: Math.min(-TILESET.pierDepth, -p.y / SC), y1: 0.25 }
    if (p.kind === 'transition-b') return [centre, ...armN().map(b => rotBox(b, 2, false)), armN()[0], { x0: -5, x1: 5, z0: 11, z1: 16, y0: -4.05 - drop, y1: -2.75, tag: 'notch' }]
    if (p.kind === 'transition-a') return [centre, ...armN().map(b => rotBox(b, 2, false)), ...armN(),
      { x0: -5, x1: 5, z0: 16, z1: 21, y0: -2.75, y1: 0.25 }, { x0: 5, x1: 11, z0: 11, z1: 21, y0: -13.75 - drop, y1: 0.25 }]
    if (p.type === 'ramp') return [
      { ...centre, y1: deck(5) },
      { x0: -5 - ring, x1: 5 + ring, z0: 5, z1: 11, y0: deck(5) - 13.75 - drop, y1: deck(11) }, { x0: -5 - ring, x1: 5 + ring, z0: 11, z1: 16, y0: deck(11) - 4.05 - drop, y1: deck(16) },
      { x0: -5 - ring, x1: 5 + ring, z0: -11, z1: -5, y0: deck(-11) - 13.75 - drop, y1: deck(-5) }, { x0: -5 - ring, x1: 5 + ring, z0: -16, z1: -11, y0: deck(-16) - 4.05 - drop, y1: deck(-11) },
    ].map(b => rotBox(b, p.r, false))
    const out = [centre]
    for (const d of openingsAt(p.type, p.r)) out.push(...armN().map(b => rotBox(b, d, false)))
    return out
  }
  const worldBoxes = (p: P, drop: number, pier: number, ring: number): Box[] => {
    const cx = CELL * p.x + CELL / 2 + (p.lat ? CELL / 2 : 0), cz = CELL * p.z + CELL / 2 + (p.lat ? CELL / 2 : 0)
    const raw = p.kind ? localBoxes(p, drop, pier, ring).map(b => rotBox(b, p.r, !!p.mirror)) : localBoxes(p, drop, pier, ring)
    return raw.map(b => ({ x0: b.x0 * SC + cx, x1: b.x1 * SC + cx, z0: b.z0 * SC + cz, z1: b.z1 * SC + cz, y0: b.y0 * SC + p.y, y1: b.y1 * SC + p.y, tag: b.tag }))
  }
  const hit = (a: Box, b: Box) => a.x0 < b.x1 - 0.02 && b.x0 < a.x1 - 0.02 && a.z0 < b.z1 - 0.02 && b.z0 < a.z1 - 0.02 && a.y0 < b.y1 - 0.02 && b.y0 < a.y1 - 0.02
  const overlaps = (tiles: P[], drop: number, pier: number, ring: number) => {
    const boxes = tiles.map(p => worldBoxes(p, drop, pier, ring)); let n = 0; const ex: string[] = []
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      let h = false
      for (const a of boxes[i]) { for (const b of boxes[j]) if (hit(a, b) && a.tag !== 'notch' && b.tag !== 'notch') { h = true; break } if (h) break }
      if (h) { n++; if (ex.length < 3) ex.push((tiles[i].kind ?? tiles[i].type) + '@' + tiles[i].x + ',' + tiles[i].z + ',' + tiles[i].y.toFixed(1) + ' x ' + (tiles[j].kind ?? tiles[j].type) + '@' + tiles[j].x + ',' + tiles[j].z + ',' + tiles[j].y.toFixed(1)) }
    }
    return { n, ex }
  }
  let sum = { none: 0, full: 0, lite: 0, tiles: 0 }
  for (let s = from; s < from + count; s++) {
    const win = generateWithRetry(s, 20); if (!win) continue
    const res = addShiftedLayer(getPlacedTilesInOrder(), win)
    const tiles = res.tiles
    let none = 0, full = 0, lite = 0, coll = 0
    for (const p of tiles) {
      const base = (p.model ?? TILES[p.type].model).split('/').pop()!.replace(/\.glb$/, '')
      const f = rec(base + '.glb'), l = rec(liteFile(base, p.y))
      if (!f || !l) { console.log('missing rec', base); continue }
      none += f.base[0] + f.base[1]; full += f.body + f.outline; lite += l.body + l.outline; coll += f.collider
    }
    const o0 = overlaps(tiles, 0, 0, 0), o1 = overlaps(tiles, 1.5, 0.8, 0), o2 = overlaps(tiles, 1.5, 0, 1.4), o3 = overlaps(tiles, 1.5, 0.8, 0.05), o4 = overlaps(tiles, 1.5, 0, 0.3)
    console.log('seed ' + s + ': tiles ' + tiles.length + ', tiers ' + res.stats.tiersBuilt + ' | rendered tris none ' + none + ', FULL ' + full + ', LITE ' + lite + ' (collider ' + coll + ') | overlapping tile pairs: live ' + o0.n + ', column bulge 0.8 only ' + o1.n + ' (' + o1.ex.join('; ') + '), ring 1.4 only ' + o2.n + ', ring 0.3 only ' + o4.n)
    sum.none += none; sum.full += full; sum.lite += lite; sum.tiles += tiles.length
  }
  console.log('avg per seed: tiles ' + (sum.tiles / count).toFixed(0) + ', none ' + (sum.none / count).toFixed(0) + ', FULL ' + (sum.full / count).toFixed(0) + ', LITE ' + (sum.lite / count).toFixed(0))
}
main()
