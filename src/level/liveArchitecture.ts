/** Apply the same architecture rules to live-generated layouts as to prebuilt days. */
import { CONFIG } from '../config'
import { CELL, MAZE_ORIGIN, MIN_Y, STACK_DROP, STEP, Placed, ROT_OFFSET, TILE_SCALE } from './generator'
import { TILES, TileType } from './tiles'
import { CityPlan, CityWall } from './cityPlan'
import { PrebuiltDay } from './prebuiltTypes'
import { VerticalPrototypePlan } from './prototypeGen'
import { buildPrebuiltDay } from './serializeLevel'
import { computeUnderTileBoxes } from './underTileBoxes'
import { countCisternPillars } from './cisternPick'
import { quarterRotate, quarter } from './architectureMesh'

type Rows = number[][]
const split = (a: number[], n: number): Rows => {
  const out: Rows = []
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n))
  return out
}
const r3 = (v: number) => Math.round(v * 1000) / 1000

function center(row: number[], o: number, s = TILE_SCALE): [number, number] {
  const c = quarterRotate(16 * s, 16 * s, Math.round(row[o + 4] / 90))
  return [row[o + 1] + c[0], row[o + 3] + c[1]]
}
function grid(cx: number, cz: number, preferred?: { x: number; z: number; lat?: 1 }): { x: number; z: number; lat?: 1 } {
  if (preferred) {
    const off = preferred.lat ? CELL / 2 : 0
    if (Math.abs(preferred.x * CELL + CELL / 2 + MAZE_ORIGIN + off - cx) < 1 &&
        Math.abs(preferred.z * CELL + CELL / 2 + MAZE_ORIGIN + off - cz) < 1)
      return { x: preferred.x, z: preferred.z, ...(preferred.lat ? { lat: 1 as const } : {}) }
  }
  for (const l of [0, 1]) {
    const x = (cx - MAZE_ORIGIN - CELL / 2 - l * CELL / 2) / CELL
    const z = (cz - MAZE_ORIGIN - CELL / 2 - l * CELL / 2) / CELL
    if (Math.abs(x - Math.round(x)) < .02 && Math.abs(z - Math.round(z)) < .02)
      return { x: Math.round(x), z: Math.round(z), ...(l ? { lat: 1 as const } : {}) }
  }
  return { x: Math.round((cx - MAZE_ORIGIN - CELL / 2) / CELL), z: Math.round((cz - MAZE_ORIGIN - CELL / 2) / CELL) }
}
function tileType(src: string, previous?: TileType): TileType {
  const m = /tile32-(straight|cap|end|turn|fork|cross|ramp|transition-b)/.exec(src)
  if (m) {
    if (m[1] === 'cap') return previous && previous !== 'end' && previous !== 'ramp' ? previous : 'turn'
    if (m[1] === 'transition-b') return previous ?? 'straight'
    return m[1] as TileType
  }
  if (/tower05-|orb-hut-/.test(src)) {
    if (src.includes('-cross')) return 'cross'
    if (src.includes('-fork')) return 'fork'
    return 'turn'
  }
  return previous ?? 'straight'
}

export function finishLiveArchitecture(plan: VerticalPrototypePlan, city: CityPlan): CityPlan {
  if (!CONFIG.cityBuildings.enabled) return city
  const strings: string[] = [], boxes: number[][] = []
  const stringMap = new Map<string, number>(), boxMap = new Map<string, number>()
  const intern = (s: string): number => {
    const found = stringMap.get(s)
    if (found !== undefined) return found
    const i = strings.indexOf(s)
    if (i >= 0) { stringMap.set(s, i); return i }
    strings.push(s); stringMap.set(s, strings.length - 1)
    return strings.length - 1
  }
  const internBoxes = (src: string, y: number, scale: number): number => {
    const b = computeUnderTileBoxes(src, y, scale)
    if (!b.length) return -1
    const k = b.join(',')
    const found = boxMap.get(k)
    if (found !== undefined) return found
    let i = boxes.findIndex(v => v.join(',') === k)
    if (i < 0) { i = boxes.length; boxes.push(b) }
    boxMap.set(k, i)
    return i
  }
  let original: PrebuiltDay | undefined
  const final = buildPrebuiltDay(plan.seed, intern, internBoxes, {
    strings, boxes, capture: d => { original = { ...d, lt: d.lt.slice(), cb: d.cb.slice(), cw: d.cw.slice(), cp: d.cp.slice() } },
  }, { plan, city })
  if (!original) throw new Error('Live architecture did not capture its original layout')
  const before: PrebuiltDay = original

  const geometry = (row: number[], o: number): string =>
    [strings[row[o]], ...row.slice(o + 1, o + 6)].join(',')
  const location = (row: number[], o: number): string =>
    [row[o + 1], row[o + 2], row[o + 3], row[o + 4]].map(v => Math.round(v * 100)).join(',')

  /** Match unchanged pieces first, then pieces whose model or rotation changed in place. */
  function match(old: Rows, next: Rows, o: number, centers = false): Array<number> {
    const used = new Set<number>(), result = next.map(() => -1)
    const exact = new Map<string, number[]>()
    old.forEach((r, i) => {
      const k = geometry(r, o), l = exact.get(k)
      if (l) l.push(i); else exact.set(k, [i])
    })
    next.forEach((r, j) => {
      const l = exact.get(geometry(r, o))
      while (l && l.length) {
        const i = l.shift()!
        if (!used.has(i)) { used.add(i); result[j] = i; break }
      }
    })
    next.forEach((r, j) => {
      if (result[j] >= 0) return
      let best = -1
      for (let i = 0; i < old.length; i++) {
        if (used.has(i)) continue
        const a = old[i]
        if (centers) {
          const ac = center(a, o), bc = center(r, o)
          if (Math.abs(ac[0] - bc[0]) < 1 && Math.abs(ac[1] - bc[1]) < 1 && Math.abs(a[o + 2] - r[o + 2]) < 1) { best = i; break }
        } else if (location(a, o) === location(r, o)) { best = i; break }
      }
      if (best >= 0) { used.add(best); result[j] = best }
    })
    return result
  }

  function tileData<T extends Placed | CityPlan['tiles'][number]>(
    row: number[], o: number, prev: T | undefined, base: T,
  ): T {
    if (prev && geometry(row, o) === oldGeometry.get(prev)) return prev
    const src = strings[row[o]]
    const r = quarter(Math.round(row[o + 4] / 90))
    const s = row[o + 5]
    const [cx, cz] = center(row, o, s)
    const g = grid(cx, cz, prev)
    let type = tileType(src, prev?.type)
    if (Math.abs(TILE_SCALE * TILES[type].modelScale - s) > .01 && type === 'end') type = 'turn'
    const out = { ...base, ...prev, type, r, y: row[o + 2], x: g.x, z: g.z, model: src } as T
    if (g.lat) out.lat = 1
    else delete out.lat
    // Preserve the exact serialized pivot if a building uses a different footprint.
    const [dx, dz] = ROT_OFFSET[r]
    const x = out.x * CELL + dx + MAZE_ORIGIN + (out.lat ? CELL / 2 : 0)
    const z = out.z * CELL + dz + MAZE_ORIGIN + (out.lat ? CELL / 2 : 0)
    if (prev && Math.abs(x - row[o + 1]) > .1 || prev && Math.abs(z - row[o + 3]) > .1) {
      // Buildings that share a footprint keep their logical cell.
      out.x = prev.x; out.z = prev.z
      if (prev.lat) out.lat = 1; else delete out.lat
    }
    return out
  }
  const oldGeometry = new Map<object, string>()

  const oldLt = split(before.lt, 10), nextLt = split(final.lt, 10)
  plan.tiles.forEach((p, i) => { if (oldLt[i]) oldGeometry.set(p, geometry(oldLt[i], 0)) })
  const ltMatch = match(oldLt, nextLt, 0, true)
  const oldIndexToNew = new Map<number, number>()
  const newTiles = nextLt.map((row, j) => {
    const i = ltMatch[j]
    if (i >= 0) oldIndexToNew.set(i, j)
    const tier = row[6]
    return tileData<Placed>(row, 0, i >= 0 ? plan.tiles[i] : undefined, {
      type: 'straight', r: 0, x: 0, z: 0, y: row[2], order: plan.tiles.length + j, tier,
    })
  })

  const oldCb = split(before.cb, 10), nextCb = split(final.cb, 10)
  const groups = (rows: Rows, kind: number) => rows.filter(r => r[0] === kind)

  const oldWalls = groups(oldCb, 0), nextWalls = groups(nextCb, 0)
  const wallMatch = match(oldWalls, nextWalls, 1)
  const walls: CityWall[] = nextWalls.map((row, j) => {
    const prev = wallMatch[j] >= 0 ? city.walls[wallMatch[j]] : undefined
    const src = strings[row[1]]
    if (prev && geometry(oldWalls[wallMatch[j]], 1) === geometry(row, 1)) return prev
    return {
      ...prev, x: row[2], y: row[3], z: row[4], r: quarter(Math.round(row[5] / 90)),
      src, bottomY: row[9], shortened: src.includes('arch-infill-b'),
      owner: prev?.owner ?? 'building',
    }
  })

  const oldRoofs = groups(oldCb, 1), nextRoofs = groups(nextCb, 1)
  const roofMatch = match(oldRoofs, nextRoofs, 1)
  const roofs = nextRoofs.flatMap((row, j) => {
    const prev = roofMatch[j] >= 0 ? city.roofs[roofMatch[j]] : undefined
    return prev ? [prev.src === strings[row[1]] ? prev : { ...prev, src: strings[row[1]] }] : []
  })

  const oldCity = groups(oldCb, 2), nextCity = groups(nextCb, 2)
  city.tiles.forEach((p, i) => { if (oldCity[i]) oldGeometry.set(p, geometry(oldCity[i], 1)) })
  const cityMatch = match(oldCity, nextCity, 1, true)
  const tiles = nextCity.map((row, j) => {
    const i = cityMatch[j]
    const level = Math.round((row[3] + STACK_DROP - MIN_Y) / STEP)
    return tileData<CityPlan['tiles'][number]>(row, 1, i >= 0 ? city.tiles[i] : undefined, {
      type: 'straight', r: 0, x: 0, z: 0, y: row[3], level,
      role: strings[row[1]].includes('tile32-ramp') ? 'ramp' : 'bridge',
    })
  })

  const oldRuins = groups(oldCb, 3), nextRuins = groups(nextCb, 3)
  const ruinMatch = match(oldRuins, nextRuins, 1)
  const ruins = nextRuins.flatMap((_, j) => ruinMatch[j] >= 0 ? [city.ruins[ruinMatch[j]]] : [])

  const waterY = (c: CisternLike) => r3(c.walkTopY - (MIN_Y + .25 * TILE_SCALE - CONFIG.water.y))
  type CisternLike = CityPlan['pools'][number]
  const pools: CisternLike[] = city.pools.map(c => ({ ...c, pools: [], walls: [] }))
  for (const p of split(final.cp, 6)) {
    let best = -1, bestScore = -Infinity
    city.pools.forEach((c, i) => {
      if (Math.abs(waterY(c) - p[4]) > .05) return
      for (const q of c.pools) {
        const overlap = Math.max(0, Math.min(q.x + q.sx / 2, p[0] + p[2] / 2) - Math.max(q.x - q.sx / 2, p[0] - p[2] / 2)) *
          Math.max(0, Math.min(q.z + q.sz / 2, p[1] + p[3] / 2) - Math.max(q.z - q.sz / 2, p[1] - p[3] / 2))
        if (overlap > bestScore) { bestScore = overlap; best = i }
      }
    })
    if (best >= 0) pools[best].pools.push({ x: p[0], z: p[1], sx: p[2], sz: p[3] })
  }
  for (const w of split(final.cw, 7)) {
    const r = quarter(Math.round(w[4] / 90))
    const c = quarterRotate(-5 * w[5], 0, r)
    const cx = w[1] + c[0], cz = w[3] + c[1]
    let best = -1, bestScore = Infinity
    city.pools.forEach((pick, i) => {
      if (!pools[i].pools.length) return
      const existing = pick.walls.some(a => Math.abs(a.x - w[1]) < .01 && Math.abs(a.y - w[2]) < .01 && Math.abs(a.z - w[3]) < .01 && a.r === r)
      for (const p of pools[i].pools) {
        const dx = Math.max(0, Math.abs(cx - p.x) - p.sx / 2), dz = Math.max(0, Math.abs(cz - p.z) - p.sz / 2)
        const score = Math.hypot(dx, dz) + Math.abs(w[2] - (waterY(pick) + 1.3)) * 10 - (existing ? 1 : 0)
        if (score < bestScore) { bestScore = score; best = i }
      }
    })
    if (best >= 0) pools[best].walls.push({ x: w[1], y: w[2], z: w[3], r })
    else walls.push({
      x: w[1], y: w[2], z: w[3], r, src: strings[w[0]],
      bottomY: w[2] - 160.25 * w[5], shortened: false, owner: 'building',
    })
  }

  const kept = pools.filter(c => c.pools.length > 0)
  plan.tiles.splice(0, plan.tiles.length, ...newTiles)
  plan.ramps = final.rc
  const asPlaced: Placed[] = [...plan.tiles, ...tiles.map(t => ({
    type: t.type, r: t.r, x: t.x, z: t.z, y: t.y, order: 0, ...(t.lat ? { lat: 1 as const } : {}),
  }))]
  for (const c of kept) c.pillars = countCisternPillars(c.pools, c.walkTopY, asPlaced)
  city.walls.splice(0, city.walls.length, ...walls)
  city.roofs.splice(0, city.roofs.length, ...roofs)
  city.tiles.splice(0, city.tiles.length, ...tiles)
  city.ruins.splice(0, city.ruins.length, ...ruins)
  city.pools = kept
  city.upgrades = city.upgrades.flatMap(u => {
    const i = oldIndexToNew.get(u.index)
    return i === undefined ? [] : [{ ...u, index: i }]
  })
  city.stats.wallsShortened = walls.filter(w => w.shortened).length
  return city
}
