import { CONFIG } from '../src/config'
async function main() {
  const { generateWithRetry, getPlacedTilesInOrder, STEP, MIN_Y } = await import('../src/level/generator')
  const { addShiftedLayer } = await import('../src/level/shift')
  const { dressLevel } = await import('../src/level/dress')
  const { layerWaterLevel } = await import('../src/level/waterLevel')
  const { planLayer2, planLayer3, pickKeySpot } = await import('../src/level/keyOrb')
  const { findLevelVoids } = await import('../src/level/levelVoids')
  const N = Number(process.argv[2] ?? 60)
  let l2ok = 0, l3ok = 0, l3zone = 0, gen = 0
  const waters: Record<string, number> = {}
  const notes: Record<string, number> = {}
  for (let s = 1; s <= N; s++) {
    let win: number | null = null
    try { win = generateWithRetry(s, 20) } catch {}
    if (win === null) { console.log('seed', s, 'gen failed'); continue }
    const sh = addShiftedLayer(getPlacedTilesInOrder(), win)
    if (CONFIG.dress.enabled) dressLevel(sh.tiles, win)
    const tiles = sh.tiles
    gen++
    const base = layerWaterLevel(tiles).y
    const d = Math.max(0, CONFIG.water.drainLevels) * STEP
    const w = [0, 1, 2, 3].map(st => Math.max(0, base - Math.min(st * d, Math.max(0, base))))
    const key = w.map(x => x.toFixed(2)).join(' / ')
    waters[key] = (waters[key] ?? 0) + 1
    const p2 = planLayer2(tiles, win)
    const p3 = planLayer3(tiles, win, p2)
    if (p2.zone && p2.spot) l2ok++
    if (p3.zone) l3zone++
    const ok = !!(p2.zone && p2.spot && p3.zone && p3.spot)
    if (ok) l3ok++
    if (p3.note) notes[p3.note] = (notes[p3.note] ?? 0) + 1
    const picks = findLevelVoids(tiles, win).picks
    const lv = (z: any) => z ? 'L' + z.level + '@' + z.walkTopY.toFixed(1) + 'm' : '-'
    const l1 = picks.find((v: any) => v.level === 0)
    console.log(`seed ${s}${win !== s ? '->' + win : ''}: top water ${key} | L1 ${lv(l1)} | L2 ${lv(p2.zone)} yOrb ${p2.spot ? p2.spot.deck.toFixed(1) : '-'} | L3 ${lv(p3.zone)} gOrb ${p3.spot ? p3.spot.deck.toFixed(1) : '-'} ${ok ? 'OK' : 'MISS ' + p3.note}`)
  }
  console.log(`generated ${gen}/${N}; Layer2 bowl+spot ${l2ok}; Layer3 bowl ${l3zone}; Layer3 bowl+walk-connected spot ${l3ok}`)
  console.log('water stages:', JSON.stringify(waters))
  console.log('notes:', JSON.stringify(notes))
}
main().catch(e => { console.error(e); process.exit(1) })
