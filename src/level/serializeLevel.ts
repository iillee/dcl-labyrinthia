/**
 * Shared serialization for offline daily levels and live generation.
 *
 * Runs the exact same expedition + city + moss generators used at runtime for each
 * UTC daily seed in the configured window and writes a compact string-table JSON
 * to src/data/prebuiltLevels.json.
 *
 * Invoked via `npm run prebuild-levels` (scripts/run-prebuild.cjs).
 */
import { CONFIG, BEVY_TEST_Y_OFFSET } from '../config'
import { cleanPrebuiltDeckEnds } from '../level/deckEnds'
import { finishArchitecture } from '../level/finishArchitecture'
import { CELL, MAZE_ORIGIN, Placed, ROT_OFFSET, TILE_SCALE, MIN_Y } from '../level/generator'
import { TILES, TILESET } from '../level/tiles'
import { generateExpedition, generateVerticalPrototype, VerticalPrototypePlan } from '../level/prototypeGen'
import { cityObstacleBoxes, cityWallBox, CityPlan, CityTile, planCityBuildings } from '../level/cityPlan'
import { planMoss } from '../client/moss'
import { computeUnderTileBoxes } from '../level/underTileBoxes'
import { tileWalkBoxes, WalkBox } from '../level/walkBoxes'
import {
  BW_FLAG_INVIS_COLLIDER,
  CB_FLAG_ALWAYS_VISIBLE,
  CB_FLAG_INVIS_COLLIDER,
  CB_FLAG_SUBMERGED_WALL,
  CB_KIND_ROOF,
  CB_KIND_RUIN,
  CB_KIND_TILE,
  CB_KIND_WALL,
  LAPT_FLAG_HAS_KIND,
  LAPT_FLAG_SHIFTED,
  LT_FLAG_OWN_COLLIDER,
  LT_FLAG_VIS_COLLIDER,
  PREBUILT_FORMAT_VERSION,
  PrebuiltDay,
  PrebuiltTable,
} from '../level/prebuiltTypes'

const r3 = (v: number) => Math.round(v * 1000) / 1000
const r1 = (v: number) => Math.round(v * 10) / 10

const LITE_DEPTHS = [20, 45, 70, 100]
function modeledSrc(model: string, y: number): string {
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_shortcol/')
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  const base = model.replace('/tiles32/', '/tiles32_arch/').replace(/\.glb$/, '')
  if (CONFIG.masonry === 'modeled') return base + '.glb'
  const need = y / TILE_SCALE + 0.5
  const d = LITE_DEPTHS.find(v => v >= need) ?? 100
  return base + '-lite-d' + d + '.glb'
}

function catalogued(p: Placed): string | undefined {
  const list: readonly string[] | undefined = (CONFIG.dress.catalogue as Partial<Record<string, readonly string[]>>)[p.type]
  return p.variant && list?.includes(p.variant) ? p.variant : undefined
}

function cityTileSrc(t: CityTile): string {
  if (t.model) return t.model
  const model = TILES[t.type].model
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'plain') return model.replace('/tiles32/', '/tiles32_shortcol/')
  if (CONFIG.tileSet === 'tiles32' && CONFIG.masonry === 'hybrid') return model.replace('/tiles32/', '/tiles32_hybrid/')
  if (CONFIG.tileSet !== 'tiles32' || (CONFIG.masonry !== 'modeled' && CONFIG.masonry !== 'modeled-lite')) return model
  return model.replace('/tiles32/', '/tiles32_arch/')
}

function revealMinYForStage(waters: number[], stage: number): number {
  if (waters.length <= 2 || stage >= waters.length - 2) return -Infinity
  return waters[Math.min(waters.length - 1, stage + 1)] - 15
}

function revealStageForY(y: number, waters: number[]): number {
  for (let s = 0; s < waters.length; s++) {
    if (y >= revealMinYForStage(waters, s)) return s
  }
  return Math.max(0, waters.length - 1)
}

function cisternWaterY(c: { walkTopY: number }): number {
  // Match live cisterns (src/level/cisterns.ts): 1.80 m below the rim, level with the stage sea.
  return c.walkTopY - (MIN_Y + 0.25 * TILE_SCALE - CONFIG.water.y)
}

function computeFlyAnchors(plan: VerticalPrototypePlan, city: CityPlan, seed: number): number[] {
  const sceneSize = CONFIG.parcels * 16
  const margin = 120
  const clearance = 3.5
  let rng = (seed ^ 0x51f15e) >>> 0
  const rnd = () => {
    rng = (rng + 0x6d2b79f5) >>> 0
    let t = Math.imul(rng ^ (rng >>> 15), 1 | rng)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const seaY = plan.stageWaters[0]
  const seaBoxes: WalkBox[] = []
  for (const t of plan.tiles) {
    if (t.y < seaY - 12 || t.y > seaY + 25) continue
    for (const b of tileWalkBoxes(t)) seaBoxes.push(b)
  }
  for (const t of city.tiles) {
    if (t.y < seaY - 12 || t.y > seaY + 25) continue
    const placed: Placed = { type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}) }
    for (const b of tileWalkBoxes(placed)) seaBoxes.push(b)
  }
  for (const w of city.walls) {
    if (w.bottomY <= seaY && w.y >= seaY) seaBoxes.push(cityWallBox(w))
  }
  const poolRects = city.pools.map(c => ({
    rects: c.pools.map(p => ({ x0: p.x - p.sx / 2, x1: p.x + p.sx / 2, z0: p.z - p.sz / 2, z1: p.z + p.sz / 2 })),
    x0: Math.min(...c.pools.map(p => p.x - p.sx / 2)),
    x1: Math.max(...c.pools.map(p => p.x + p.sx / 2)),
    z0: Math.min(...c.pools.map(p => p.z - p.sz / 2)),
    z1: Math.max(...c.pools.map(p => p.z + p.sz / 2)),
  }))
  const inRects = (x: number, z: number, rects: Array<{ x0: number; x1: number; z0: number; z1: number }>) =>
    rects.some(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)
  const hitsSea = (x: number, z: number) =>
    seaBoxes.some(b => x >= b.x0 - clearance && x <= b.x1 + clearance && z >= b.z0 - clearance && z <= b.z1 + clearance)

  const out: number[] = []
  const cap = 240
  for (const pool of poolRects) {
    for (let i = 0; i < 12 && out.length / 2 < cap; i++) {
      const x = pool.x0 + rnd() * (pool.x1 - pool.x0)
      const z = pool.z0 + rnd() * (pool.z1 - pool.z0)
      if (!inRects(x, z, pool.rects)) continue
      out.push(r1(x), r1(z))
    }
  }
  for (let i = 0; i < 1500 && out.length / 2 < cap; i++) {
    const x = margin + rnd() * (sceneSize - 2 * margin)
    const z = margin + rnd() * (sceneSize - 2 * margin)
    if (hitsSea(x, z)) continue
    if (poolRects.some(p => inRects(x, z, p.rects))) continue
    out.push(r1(x), r1(z))
  }
  return out
}

export function buildPrebuiltDay(
  seed: number,
  intern: (s: string) => number,
  internBoxes: (src: string, y: number, scale: number) => number,
  tables?: { strings: string[]; boxes: number[][]; capture?: (day: PrebuiltDay) => void },
  existing?: { plan: VerticalPrototypePlan; city: CityPlan },
): PrebuiltDay {
  const plan = existing ? existing.plan : CONFIG.prototypeLayout.expedition ? generateExpedition(seed) : generateVerticalPrototype(seed)
  const city = existing ? existing.city : planCityBuildings(plan)
  const moss = planMoss(plan.tiles, city.tiles, seed, {
    roofs: city.roofs,
    walls: [...city.walls, ...city.pools.flatMap(c => c.walls)],
    ruins: city.ruins,
    caps: [
      ...Object.values(plan.bowls).map(b => ({ x: b.x, z: b.z, top: b.top })),
      ...(plan.extraLayers ?? []).map(el => ({ x: el.bowl.x, z: el.bowl.z, top: el.bowl.top })),
      ...(plan.courts ?? []).map(c => ({ x: c.x, z: c.z, top: c.top })),
    ],
  })

  const waters = plan.stageWaters.map(r3)

  for (const set of [CONFIG.infillTypologies.orbHutBowlTileSet, CONFIG.infillTypologies.orbHutPeakTileSet]) {
    for (const model of [set.turn, set.forkA, set.forkB, set.cross]) intern(model)
  }
  for (const type of ['turn', 'fork', 'cross', 'straight', 'ramp']) intern(type)
  for (const type of ['turn', 'fork', 'cross', 'straight', 'ramp', 'cap']) intern('assets/models/tiles32_shortcol/tile32-' + type + '.glb')
  intern('end')
  for (const type of ['turn', 'fork-a', 'fork-b', 'cross']) intern('assets/models/infill/tower05-' + type + '.glb')

  // 1. Level tiles + pier extension boxes
  const lt: number[] = []
  const pr: number[] = []
  const ownCollider = CONFIG.tileSet === 'tiles32'
  const tileFlags = ownCollider ? LT_FLAG_OWN_COLLIDER : LT_FLAG_VIS_COLLIDER
  const groundY = BEVY_TEST_Y_OFFSET
  for (const p of plan.tiles) {
    const [dx, dz] = ROT_OFFSET[p.r]
    const scale = TILE_SCALE * TILES[p.type].modelScale
    const x = r3(p.x * CELL + dx + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0))
    const y = r3(p.y)
    const z = r3(p.z * CELL + dz + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0))
    const variant = !p.kind && !p.model && p.type !== 'end' ? (CONFIG.tileVariants[p.type] ?? catalogued(p)) : undefined
    const baseSrc = modeledSrc(p.model ?? TILES[p.type].model, p.y)
    const src = variant ? `assets/models/tiles32_variants/tile32-${p.type}-${variant}.glb` : baseSrc
    const srcIdx = intern(src)
    const rs = revealStageForY(p.y, waters)
    const bsIdx = internBoxes(src, p.y, scale)
    lt.push(srcIdx, x, y, z, p.r * 90, r3(scale), p.tier ?? 0, tileFlags, rs, bsIdx)

    const pierBottom = p.y - TILESET.pierDepth * TILE_SCALE * TILES[p.type].modelScale
    if (pierBottom > groundY + 0.05) {
      const px = r3(p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0))
      const pz = r3(p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0))
      pr.push(px, r3((pierBottom + groundY) / 2), pz, r3(10 * TILE_SCALE), r3(pierBottom - groundY + 0.02), r3(10 * TILE_SCALE), p.tier ?? 0, srcIdx, rs)
    }
  }

  // 2. City buildings (walls, roofs, tiles, ruins)
  const cb: number[] = []
  const towerCenters = city.roofs.filter(r => r.typology === 'raisedPavilion').map(r => ({ x: r.x, z: r.z }))
  const nearTower = (x: number, z: number) => towerCenters.some(c => Math.abs(x - c.x) <= 48 && Math.abs(z - c.z) <= 48)

  for (const w of city.walls) {
    const always = nearTower(w.x, w.z)
    const sub = w.bottomY < plan.stageWaters[0]
    const flags = CB_FLAG_INVIS_COLLIDER | (always ? CB_FLAG_ALWAYS_VISIBLE : 0) | (sub ? CB_FLAG_SUBMERGED_WALL : 0)
    const rs = always ? 0 : revealStageForY(w.y, waters)
    cb.push(CB_KIND_WALL, intern(w.src), r3(w.x), r3(w.y), r3(w.z), w.r * 90, r3(TILE_SCALE), flags, rs, r3(w.bottomY))
  }
  for (const r of city.roofs) {
    const always = r.typology === 'raisedPavilion'
    const flags = (CONFIG.voids.pinkTileCollider ? CB_FLAG_INVIS_COLLIDER : 0) | (always ? CB_FLAG_ALWAYS_VISIBLE : 0)
    const rs = always ? 0 : revealStageForY(r.top, waters)
    cb.push(CB_KIND_ROOF, intern(r.src), r3(r.x), r3(r.top - 0.25 * TILE_SCALE), r3(r.z), CONFIG.voids.pinkTileRotation * 90, r3(TILE_SCALE), flags, rs, r3(r.bottomY))
  }
  for (const t of city.tiles) {
    const [dx, dz] = ROT_OFFSET[t.r]
    const scale = TILE_SCALE * TILES[t.type].modelScale
    const x = r3(t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0))
    const y = r3(t.y)
    const z = r3(t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0))
    const src = cityTileSrc(t)
    const isTower = !!(t.model && (t.model.includes('tower05') || t.model.includes('tower04') || t.model.includes('orb-hut-')))
    const flags = CB_FLAG_INVIS_COLLIDER | (isTower ? CB_FLAG_ALWAYS_VISIBLE : 0)
    const rs = isTower ? 0 : revealStageForY(t.y, waters)
    const bsIdx = internBoxes(src, t.y, scale)
    cb.push(CB_KIND_TILE, intern(src), x, y, z, t.r * 90, r3(scale), flags, rs, bsIdx)
  }
  for (const t of city.ruins) {
    const [dx, dz] = ROT_OFFSET[t.r]
    const x = r3(t.x * CELL + dx + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0))
    const y = r3(t.y)
    const z = r3(t.z * CELL + dz + MAZE_ORIGIN + (t.lat ? CELL / 2 : 0))
    const rs = revealStageForY(t.y, waters)
    cb.push(CB_KIND_RUIN, intern(t.src), x, y, z, t.r * 90, r3(TILE_SCALE), CB_FLAG_INVIS_COLLIDER, rs, -1)
  }

  // 3. Bowls + court flat tiles
  const bw: number[] = []
  const bowlScale = r3(TILE_SCALE * CONFIG.voids.pinkTileScale)
  const bowlYaw = CONFIG.voids.pinkTileRotation * 90
  const bowlFlags = CONFIG.voids.pinkTileCollider ? BW_FLAG_INVIS_COLLIDER : 0
  const pushBowl = (src: string, x: number, top: number, z: number, tint?: [number, number, number]) => {
    bw.push(
      intern(src), r3(x), r3(top - 0.25 * TILE_SCALE), r3(z), bowlYaw, bowlScale, bowlFlags,
      tint ? r3(tint[0]) : -1, tint ? r3(tint[1]) : -1, tint ? r3(tint[2]) : -1,
    )
  }
  const { magenta, blue, green, white } = plan.bowls
  pushBowl(CONFIG.pinkzone.magentaTileSrc, magenta.x, magenta.top, magenta.z)
  if (blue) pushBowl(CONFIG.key.layer2.yellowTileSrc, blue.x, blue.top, blue.z)
  pushBowl(CONFIG.key.layer3.greenTileSrc, green.x, green.top, green.z)
  for (const el of plan.extraLayers ?? []) {
    pushBowl(CONFIG.pinkzone.magentaTileSrc, el.bowl.x, el.bowl.top, el.bowl.z, el.color)
  }
  for (const c of plan.courts ?? []) {
    pushBowl(CONFIG.pinkzone.flatTileSrc, c.x, c.top, c.z)
  }

  // 4. Finish bowl + orb/bowl gameplay layout + court pedestals + fixed bridge lily pads
  const fb: [number, number, number, number, number] = [r3(white.x), r3(white.top), r3(white.z), white.deckLevel, waters.length - 1]
  const ob = {
    mB: [r3(magenta.x), r3(magenta.z), r3(magenta.top)] as [number, number, number],
    mO: [r3(plan.orbs.magenta.x), r3(plan.orbs.magenta.z), r3(plan.orbs.magenta.deck)] as [number, number, number],
    ...(blue && plan.orbs.blue ? {
      bB: [r3(blue.x), r3(blue.z), r3(blue.top)] as [number, number, number],
      bO: [r3(plan.orbs.blue.x), r3(plan.orbs.blue.z), r3(plan.orbs.blue.deck)] as [number, number, number],
    } : {}),
    gB: [r3(green.x), r3(green.z), r3(green.top)] as [number, number, number],
    gO: [r3(plan.orbs.green.x), r3(plan.orbs.green.z), r3(plan.orbs.green.deck)] as [number, number, number],
    ex: (plan.extraLayers ?? []).map((el, idx) => ({
      id: el.id,
      c: [r3(el.color[0]), r3(el.color[1]), r3(el.color[2])] as [number, number, number],
      b: [r3(el.bowl.x), r3(el.bowl.z), r3(el.bowl.top)] as [number, number, number],
      o: [r3(el.orb.x), r3(el.orb.z), r3(el.orb.deck)] as [number, number, number],
      st: el.layer - 1,
    })),
  }
  const pd: number[] = []
  for (const c of plan.courts ?? []) {
    pd.push(r3(c.x), r3(c.top), r3(c.z), c.layer, c.reward ? intern(c.reward) : -1)
  }
  const lp: number[] = []
  for (const p of plan.lilypads ?? []) {
    lp.push(r3(p.x), r3(p.z), r3(p.diameter), r3(p.yaw ?? 0), r3(p.yOffset ?? 0))
  }

  // 5. Cisterns (walls + pools)
  const cw: number[] = []
  const cp: number[] = []
  const cisternSrcIdx = intern(CONFIG.cisterns.src)
  for (const pick of city.pools) {
    const wy = r3(cisternWaterY(pick))
    const rs = revealStageForY(wy, waters)
    for (const w of pick.walls) {
      cw.push(cisternSrcIdx, r3(w.x), r3(w.y), r3(w.z), w.r * 90, r3(TILE_SCALE), rs)
    }
    for (const pool of pick.pools) {
      cp.push(r3(pool.x), r3(pool.z), r3(pool.sx), r3(pool.sz), wy, rs)
    }
  }

  // 6. Tower updraft beams
  const bm: number[] = []
  for (const r of city.roofs) {
    if (r.typology === 'raisedPavilion') bm.push(r3(r.x), r3(r.z), r3(r.top))
  }

  // 7. Moss drapes
  const ms: number[] = []
  for (const m of moss) {
    ms.push(intern(m.model), r3(m.x), r3(m.y), r3(m.z), r3(m.yaw), r3(m.sx), r3(m.sy), r3(m.sz), revealStageForY(m.y, waters))
  }

  // 8. Dragonfly anchor points
  const fp = computeFlyAnchors(plan, city, seed)

  // 9. City obstacle boxes for lilypads
  const co: number[] = []
  for (const b of cityObstacleBoxes(city)) {
    co.push(r3(b.x0), r3(b.x1), r3(b.z0), r3(b.z1))
  }

  // 10. Shoreline foam (waterLap) + ambient + keyOrb + lilypad + session tile inputs
  const lapT: number[] = []
  for (const p of plan.tiles) {
    const flags = (p.lat ? LAPT_FLAG_SHIFTED : 0) | (p.kind ? LAPT_FLAG_HAS_KIND : 0)
    lapT.push(intern(p.type), p.r, p.x, p.z, r3(p.y), flags)
  }
  for (const t of city.tiles) {
    const flags = t.lat ? LAPT_FLAG_SHIFTED : 0
    lapT.push(intern(t.type), t.r, t.x, t.z, r3(t.y), flags)
  }

  const day: PrebuiltDay = {
    s: seed,
    a: plan.attempt,
    sp: [r3(plan.spawn.x), r3(plan.spawn.y), r3(plan.spawn.z)],
    w: waters,
    tc: plan.tiles.length,
    rc: plan.ramps,
    rec: plan.recipe ? 1 : 0,
    lt, pr, cb, bw, fb, ob, pd, lp, cw, cp, bm, ms, fp, co, lapT,
  }
  if (!tables) return day
  tables.capture?.(day)
  const interner = { string: intern, boxes: internBoxes }
  const cleaned = cleanPrebuiltDeckEnds(day, tables.strings, tables.boxes, interner)
  return finishArchitecture(cleaned, tables.strings, tables.boxes, interner)

}

