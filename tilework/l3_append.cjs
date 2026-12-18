const fs=require('fs');
fs.appendFileSync('src/level/keyOrb.ts', `

// --- Layer 3: green bowl, green orb, green beacon (Luke, Dec 17) -----------------------------------------
// Mirrors Layer 2. Before the 2nd drain, the Layer 3 pink zone is a flat tile and there is no green orb. Once the yellow orb
// rests in the yellow bowl (magenta still seated) and the draining water has dropped to the Layer 3 bowl top, the zone becomes
// the green bowl and the green orb (green beacon) appears on a dry Layer 3 tile. Picking the green orb up refills to Layer 3
// water but keeps Layer 3 active. If the yellow (or magenta) orb leaves its bowl, Layer 3 is deactivated again once the
// refilling water rises back above the green bowl top. The green orb in the green bowl drains a 3rd time
// (CONFIG.key.layer3.drainOnSeat) to the Layer 4 water.
let l3Zone: LevelVoid | null = null
let l3Spot: KeySpot | null = null
let l3Active = false
/** Layer 3 bowl top (world m), for the activation / deactivation water thresholds. */
let l3Top = 0

export interface Layer3Plan {
  zone: LevelVoid | null
  neighbors: number
  spot: KeySpot | null
  /** Water height after the magenta + yellow drains (Layer 3 water). */
  drainedWater: number
  note: string
}

/**
 * Pick the Layer 3 green bowl and the green orb spot for this level (pure, seeded). Needs a Layer 2 plan with bowl + spot.
 * Bowl: among the level's pink zones below the Layer 2 bowl, not the Layer 1 or Layer 2 bowl, above the Layer 3 water (bowl
 * floor dry). The pink-zone level 2 pick wins when it qualifies; otherwise the next qualifying pick down. Ties: most
 * same-level flat neighbours, then quality.
 * Spot: flat tile on the bowl's deck level (else within the Layer 3 band and below it), dry at Layer 3 water, walk-connected to
 * a tile framing the bowl, not in / next to a pink zone, not the magenta or yellow orb spot; nearest to the bowl.
 */
export function planLayer3(tiles: Placed[], seed: number, l2: Layer2Plan = planLayer2(tiles, seed)): Layer3Plan {
  const base = getBaseWaterLevelSafe(tiles)
  const drainedWater = Math.max(0, base - 2 * Math.max(0, CONFIG.water.drainLevels) * STEP)
  const out: Layer3Plan = { zone: null, neighbors: 0, spot: null, drainedWater, note: '' }
  if (!CONFIG.key.layer3.enabled || !CONFIG.key.layer2.enabled || !CONFIG.voids.enabled || !CONFIG.voids.perLevel || !tiles.length) { out.note = 'disabled'; return out }
  if (!l2.zone || !l2.spot) { out.note = 'no Layer 2 bowl / yellow orb'; return out }
  const picks = findLevelVoids(tiles, seed).picks
  const l1 = featuredPinkZone(picks) ?? (picks.length ? picks.reduce((a, b) => (b.walkTopY > a.walkTopY ? b : a), picks[0]) : null)
  const l2z = l2.zone
  const top = topDeckLevel(tiles)
  const band = CONFIG.voids.levelBands[2] ?? [4, 5]
  const bandLo = top - Math.max(band[0], band[1])
  const floorDrop = 0.75 * pinkScale()
  const cands = picks.filter(v => v !== l1 && v !== l2z && v.level > 1
    && v.walkTopY < l2z.walkTopY - STEP / 2
    && v.walkTopY - floorDrop > drainedWater + 0.05
    && lvlOfY(v.walkTopY - DECK_TOP) >= bandLo - 1)
  if (!cands.length) { out.note = 'no Layer 3 pink zone below Layer 2 and above the Layer 3 water'; return out }
  const nb = new Map<LevelVoid, number>()
  for (const v of cands) nb.set(v, sameLevelFlatNeighbors(tiles, v))
  const l3pick = cands.find(v => v.level === 2)
  let pool = l3pick ? [l3pick] : cands.filter(v => v.level === Math.min(...cands.map(c => c.level)))
  pool = [...pool].sort((a, b) => (nb.get(b)! - nb.get(a)!) || (b.quality - a.quality))
  const zone = pool[0]
  out.zone = zone
  out.neighbors = nb.get(zone)!
  out.spot = pickLayer3OrbSpot(tiles, seed, zone, picks, drainedWater, bandLo, top - Math.min(band[0], band[1]), l2.spot)
  out.note = out.spot ? '' : 'no dry reachable Layer 3 tile for the green orb'
  return out
}

function pickLayer3OrbSpot(tiles: Placed[], seed: number, zone: LevelVoid, picks: LevelVoid[], drainedWater: number, bandLo: number, bandHi: number, yellow: KeySpot | null): KeySpot | null {
  const cfg = CONFIG.key
  const zoneLvl = lvlOfY(zone.walkTopY - DECK_TOP)
  const pinks = picks.map(v => ({ x: v.center.x, z: v.center.z, sx: v.size.x, sz: v.size.z }))
  const magenta = magentaU.homeSpot
  const adj = walkAdjacency(tiles)
  // Flood from the tiles framing the bowl, over dry tiles only.
  const half = BOWL_HALF_NATIVE * pinkScale() + HALF
  const seen = new Set<Placed>()
  const stack: Placed[] = []
  for (const p of tiles) {
    const c = centreOf(p)
    if (Math.abs(c.x - zone.center.x) <= half + HALF && Math.abs(c.z - zone.center.z) <= half + HALF && Math.abs(p.y + DECK_TOP - zone.walkTopY) < STEP * 0.5 + 0.1) { seen.add(p); stack.push(p) }
  }
  while (stack.length) {
    const c = stack.pop()!
    for (const n of adj.get(c) ?? []) {
      if (seen.has(n)) continue
      if (n.y + DECK_TOP <= drainedWater + 0.05) continue
      seen.add(n); stack.push(n)
    }
  }
  const ok = (p: Placed, sameLevel: boolean, allowNextTo = false) => {
    if (!isFlat(p)) return false
    const deck = p.y + DECK_TOP
    if (deck <= drainedWater + 0.05) return false
    const l = lvlOfY(p.y)
    if (sameLevel ? l !== zoneLvl : l > bandHi) return false
    if (!seen.has(p)) return false
    const c = centreOf(p)
    if (pinks.some(b => Math.abs(c.x - b.x) < b.sx / 2 + (allowNextTo ? 0 : HALF) && Math.abs(c.z - b.z) < b.sz / 2 + (allowNextTo ? 0 : HALF))) return false
    if (magenta && Math.hypot(c.x - magenta.x, c.z - magenta.z) < CELL) return false
    if (yellow && Math.hypot(c.x - yellow.x, c.z - yellow.z) < CELL) return false
    return true
  }
  let list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, true))
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false))
  // Fallback: the tiles framing the bowl are reachable and dry, but count as "next to" a pink zone; allow them (never inside a pink zone).
  if (!list.length) list = tiles.map((p, i) => ({ p, i })).filter(c => ok(c.p, false, true))
  if (!list.length) return null
  // Nearest to the bowl (seeded tie-break).
  const rand = rng((seed * 2654435761) ^ 0x47524e33)
  const jitter = list.map(() => rand())
  let best = 0, bestD = Infinity
  list.forEach((c, k) => {
    const cc = centreOf(c.p)
    const d = Math.hypot(cc.x - zone.center.x, cc.z - zone.center.z) + jitter[k] * 0.01
    if (d < bestD) { bestD = d; best = k }
  })
  const { p, i } = list[best]
  const c = centreOf(p), deck = p.y + DECK_TOP
  return { tile: p, index: i, x: c.x, y: deck - (DECK_TOP - VISIBLE_TOP) + cfg.diameter / 2 + cfg.hover, z: c.z, deck, water: drainedWater, candidates: list.length }
}

function setupLayer3(tiles: Placed[], seed: number): void {
  l3Zone = null; l3Spot = null; l3Active = false
  try {
    const plan = planLayer3(tiles, seed)
    l3Zone = plan.zone
    l3Spot = plan.spot
    if (plan.zone) l3Top = plan.zone.walkTopY
    console.log('[Layer3] seed ' + seed + ': green bowl ' + (plan.zone ? 'pink-zone level ' + plan.zone.level + ' at (' + plan.zone.center.x.toFixed(1) + ', ' + plan.zone.walkTopY.toFixed(2) + ', ' + plan.zone.center.z.toFixed(1) + '), ' + plan.neighbors + ' same-level flat neighbours' : 'none')
      + ' | green orb ' + (plan.spot ? '(' + plan.spot.x.toFixed(1) + ', ' + plan.spot.deck.toFixed(2) + ', ' + plan.spot.z.toFixed(1) + '), ' + plan.spot.candidates + ' candidates' : 'none')
      + ' | Layer 3 water ' + plan.drainedWater.toFixed(2) + (plan.note ? ' | ' + plan.note : ''))
  } catch (err) { console.log('[Layer3] plan failed:', err) }
}

function resetLayer3(): void {
  l3Active = false
  greenBowl = null
  l3Zone = null
  l3Spot = null
  hideUnit(greenU)
  greenU.spot = null
  greenU.homeSpot = null
  greenU.restPos = null
  setLayer3Green(null, false)
  if (U === greenU) U = magentaU
}

function activateLayer3(): void {
  if (!l3Zone || l3Active) return
  l3Active = true
  greenBowl = { x: l3Zone.center.x, z: l3Zone.center.z, top: l3Zone.walkTopY }
  setLayer3Green({ x: l3Zone.center.x, z: l3Zone.center.z }, true)
  if (l3Spot) {
    const u = greenU
    if (u.orb === null) {
      u.orb = engine.addEntity()
      Transform.create(u.orb, {})
      MeshRenderer.setSphere(u.orb)
    }
    // hideUnit() scales the orb to 0 on reset / deactivate; restore its size on every activation (else invisible + not pickable).
    Transform.getMutable(u.orb).scale = { x: CONFIG.key.diameter, y: CONFIG.key.diameter, z: CONFIG.key.diameter }
    if (u.outlineEnt === null) { const prev = U; U = u; addOrbOutline(); U = prev }
    applyOrbMaterial(u)
    u.homeSpot = { ...l3Spot }
    u.restPos = null
    u.seated = false
    const prev = U
    U = u
    placeAtSpot(l3Spot)
    U = prev
    makeBeaconFor(u, l3Spot)
  }
  console.log('[Layer3] water down to Layer 3 (y ' + getWaterLevel().toFixed(2) + '): green bowl active at (' + l3Zone.center.x.toFixed(1) + ', ' + l3Zone.center.z.toFixed(1) + ')'
    + (l3Spot ? ', green orb at (' + l3Spot.x.toFixed(1) + ', ' + l3Spot.deck.toFixed(2) + ', ' + l3Spot.z.toFixed(1) + ')' : ', no green orb spot'))
}

function deactivateLayer3(): void {
  if (!l3Active) return
  l3Active = false
  greenBowl = null
  setLayer3Green(l3Zone ? { x: l3Zone.center.x, z: l3Zone.center.z } : null, false)
  const busy = U === greenU && (held || picking || dropping)
  if (!busy) {
    hideUnit(greenU)
    greenU.restPos = null
    if (l3Spot) greenU.spot = { ...l3Spot }
  }
  console.log('[Layer3] water back above Layer 3: green bowl inactive' + (busy ? ' (green orb still carried, hidden when put down)' : ', green orb and beacon hidden'))
}

/** Stage 2 holding: magenta seated and the yellow orb seated in the active yellow bowl (the 2nd drain is on). */
function layer2SeatedForLayer3(): boolean {
  return bowlHasOrb && l2Active && yellowBowl !== null && restingInOwnBowl(yellowU)
}

function updateLayer3(_dt: number): void {
  if (!CONFIG.key.layer3.enabled || !l3Zone) return
  const w = getWaterLevel()
  const s2 = layer2SeatedForLayer3()
  if (!l3Active && s2 && w <= l3Top + 0.05) activateLayer3()
  else if (l3Active && !s2 && w >= l3Top + 0.05) deactivateLayer3()
  else if (l3Active && !s2 && w >= getBaseWaterLevel() - Math.max(0, CONFIG.water.drainLevels) * STEP - 0.01) deactivateLayer3()
  const u = greenU
  if (!l3Active) {
    // Carried green orb after deactivation: hide it once it is no longer picked / carried / dropped.
    if (u.orb !== null && orbVisible(u) && !(U === u && (held || picking || dropping))) { hideUnit(u); u.restPos = null }
    return
  }
  // Green beacon off while seated in the green bowl, on again once it is out.
  const seated = restingInOwnBowl(u)
  if (seated !== u.seated) {
    u.seated = seated
    if (seated) hideBeacon(u)
    else if (!(U === u && (held || picking || dropping) && !CONFIG.key.pickup.beaconWhileHeld)) showBeacon(u)
    console.log('[Layer3] green orb ' + (seated ? 'resting in' : 'no longer in') + ' the green bowl')
  }
  // Rising water covering the resting green orb: back to its spawn spot.
  const rp = u.restPos ?? u.spot
  const busy = U === u && (held || picking || dropping)
  if (!seated && rp !== null && u.spot !== null && !busy && orbVisible(u) && rp.y < w + 0.05 && u.homeSpot !== null) {
    const prev = U
    U = u
    u.restPos = null
    placeAtSpot(u.homeSpot)
    U = prev
  }
  if (CONFIG.key.layer3.drainOnSeat) applyDrainStage()
}

/** True while the Layer 3 green bowl / orb are active. */
export function isLayer3Active(): boolean { return l3Active }
`);
console.log('appended');
