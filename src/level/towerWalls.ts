/** Prefer arch-infill walls in the grid bays between tower legs and beneath tower arms. */
import { PrebuiltDay, CB_FLAG_ALWAYS_VISIBLE, CB_FLAG_INVIS_COLLIDER, CB_FLAG_SUBMERGED_WALL, CB_KIND_WALL } from './prebuiltTypes'
import { buildingsOf, columnRotate } from './buildingColumns'
import { intersectsAnyBuilding, overlapBuildings } from './buildingOverlap'
import { auditPathWalls, doorwayClears, OPEN_DOOR, pathWalls, PathWall, wallBottom } from './pathDoors'
import { DeckNetwork, DeckNode } from './deckEnds'
import { cisternWallSet } from './cisternEnclosure'

const SOLID = 'assets/models/archinfill/arch-infill.glb'
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0]

export interface TowerBay {
  x: number; y: number; z: number
  r: number
  kind: 'core' | 'arm'
  towerX: number; towerZ: number
}

export function towerBays(day: PrebuiltDay, strings: string[], boxes: number[][] = [], network?: DeckNetwork): TowerBay[] {
  const out: TowerBay[] = []
  const add = (b: TowerBay) => {
    if (!out.some(a => Math.abs(a.x - b.x) < .1 && Math.abs(a.z - b.z) < .1 && Math.abs(a.y - b.y) < .5 && a.r % 2 === b.r % 2)) out.push(b)
  }
  for (const b of buildingsOf(day, strings)) {
    if (!b.src.includes('/tower05-')) continue
    for (const [dx, dz, r] of [[-32, 0, 2], [32, 0, 0], [0, -32, 1], [0, 32, 3]])
      add({ x: b.x + dx, y: b.y, z: b.z + dz, r, kind: 'core', towerX: b.x, towerZ: b.z })
  }
  const net = network ?? new DeckNetwork(day, strings, boxes)
  for (const n of net.nodes) {
    if (n.removed || n.kind !== 'tower') continue
    for (const d of n.ports.keys()) {
      // Continue beneath the outward arm, in line with the tower leg and the 32 m grid.
      const x = n.cx + DX[d] * 32, z = n.cz + DZ[d] * 32
      // Wall length runs along its local Z. For a north/south arm use r=0 or 2;
      // for an east/west arm use r=1 or 3.
      const r = d % 2 === 0 ? 0 : 1
      add({ x, y: n.y, z, r, kind: 'arm', towerX: n.hutX, towerZ: n.hutZ })
    }
  }
  return out
}

export function towerBayWall(bay: TowerBay, walls: readonly PathWall[]): PathWall | undefined {
  return walls.find(w => {
    if (w.r % 2 !== bay.r % 2 || Math.abs(w.cx - bay.x) > 2 || Math.abs(w.cz - bay.z) > 2) return false
    // Include a lower wall standing in the same vertical bay beneath the tower.
    return w.y <= bay.y + 1 && w.y >= bay.y - 180
  })
}

export function auditTowerBays(day: PrebuiltDay, strings: string[], boxes: number[][] = []): {
  total: number; filled: number; coreTotal: number; coreFilled: number; armTotal: number; armFilled: number
} {
  const bays = towerBays(day, strings, boxes), walls = pathWalls(day, strings)
  const out = { total: 0, filled: 0, coreTotal: 0, coreFilled: 0, armTotal: 0, armFilled: 0 }
  for (const b of bays) {
    const filled = towerBayWall(b, walls) ? 1 : 0
    out.total++; out.filled += filled
    if (b.kind === 'core') { out.coreTotal++; out.coreFilled += filled }
    else { out.armTotal++; out.armFilled += filled }
  }
  return out
}

function bayRow(b: TowerBay, src: number, day: PrebuiltDay): number[] {
  const offset = columnRotate(-10, 0, b.r)
  const x = b.x - offset[0], z = b.z - offset[1]
  const bottom = b.y - 160.25 * 2
  const sub = day.w.length > 0 && bottom < day.w[0]
  return [CB_KIND_WALL, src, x, b.y, z, b.r * 90, 2,
    CB_FLAG_INVIS_COLLIDER | CB_FLAG_ALWAYS_VISIBLE | (sub ? CB_FLAG_SUBMERGED_WALL : 0), 0, bottom]
}

function intervalGap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, b0 - a1, a0 - b1)
}

export function addTowerWalls(
  day: PrebuiltDay,
  strings: string[],
  boxes: number[][] = [],
  intern: (s: string) => number = s => {
    let i = strings.indexOf(s)
    if (i < 0) { i = strings.length; strings.push(s) }
    return i
  },
): PrebuiltDay {
  const net = new DeckNetwork(day, strings, boxes)
  const bays = towerBays(day, strings, boxes, net)
  if (!bays.length) return day
  const buildings = overlapBuildings(day, strings)
  let current: PrebuiltDay = { ...day, cb: day.cb.slice() }
  let added = 0

  for (const b of bays) {
    const walls = pathWalls(current, strings)
    if (towerBayWall(b, walls)) continue
    const hx = b.r % 2 === 0 ? 10 : 22, hz = b.r % 2 === 0 ? 22 : 10
    const x0 = b.x - hx, x1 = b.x + hx, z0 = b.z - hz, z1 = b.z + hz

    // Do not duplicate or cross an existing wall in the same area.
    const overlapsWall = walls.some(w => {
      const whx = (w.r % 2 === 0 ? 5 : 11) * w.s, whz = (w.r % 2 === 0 ? 11 : 5) * w.s
      if (Math.min(x1, w.cx + whx) - Math.max(x0, w.cx - whx) <= .2 ||
          Math.min(z1, w.cz + whz) - Math.max(z0, w.cz - whz) <= .2) return false
      return w.y > b.y - 320 && w.y - 320 < b.y
    })
    if (overlapsWall) continue

    // Keep cistern water, spawn and orb bowls clear.
    let blocked = Math.hypot(
      intervalGap(x0, x1, day.sp[0], day.sp[0]),
      intervalGap(z0, z1, day.sp[2], day.sp[2])) < 2 && day.sp[1] <= b.y
    for (let i = 0; !blocked && i < current.cp.length; i += 6) {
      const p = current.cp
      if (p[i + 4] > b.y + 5) continue
      if (Math.min(x1, p[i] + p[i + 2] / 2) - Math.max(x0, p[i] - p[i + 2] / 2) > .1 &&
          Math.min(z1, p[i + 1] + p[i + 3] / 2) - Math.max(z0, p[i + 1] - p[i + 3] / 2) > .1) blocked = true
    }
    const landmarks: Array<[number, number]> = [
      [day.fb[0], day.fb[2]],
      [day.ob.mB[0], day.ob.mB[1]], [day.ob.gB[0], day.ob.gB[1]],
      ...day.ob.ex.map(e => [e.b[0], e.b[1]] as [number, number]),
    ]
    if (day.ob.bB) landmarks.push([day.ob.bB[0], day.ob.bB[1]])
    if (!blocked) for (const [x, z] of landmarks) {
      if (Math.abs(x - b.x) < hx + 22 && Math.abs(z - b.z) < hz + 22) { blocked = true; break }
    }
    if (!blocked) for (const n of net.nodes as DeckNode[]) {
      if (n.removed || n.kind === 'tower' || n.kind === 'hut') continue
      if (n.y > b.y + 200) continue
      // Ordinary piers stand beneath each deck centre.
      if (Math.min(x1, n.cx + 10) - Math.max(x0, n.cx - 10) > 1 &&
          Math.min(z1, n.cz + 10) - Math.max(z0, n.cz - 10) > 1) { blocked = true; break }
    }
    if (blocked) continue

    let chosen: string | null = SOLID
    const probe = (src: string): PrebuiltDay => ({ ...current, cb: [...current.cb, ...bayRow(b, intern(src), current)] })
    let candidate = probe(SOLID)
    const index = current.cb.length
    let contacts = auditPathWalls({ ...candidate }, strings, boxes, net)
      .filter(c => c.wall.kind === 'cb' && c.wall.index === index)
    if (contacts.some(c => c.status === 'closed')) {
      chosen = OPEN_DOOR
      candidate = probe(OPEN_DOOR)
      contacts = auditPathWalls(candidate, strings, boxes, net).filter(c => c.wall.kind === 'cb' && c.wall.index === index)
      if (contacts.some(c => c.status === 'closed')) {
        chosen = null
        // Keep an upper panel when every conflicting path runs below it.
        const wall = contacts[0]?.wall
        if (wall) {
          const highest = Math.max(...contacts.map(c => Math.max(...c.heights)))
          const allowed = Math.floor((b.y - highest - 3) / 2 / 4) * 4
          if (allowed >= 20 && allowed <= 156) {
            const short = 'assets/models/archinfill/arch-infill-b' + Math.min(156, allowed) + '.glb'
            const trial = probe(short)
            const rest = auditPathWalls(trial, strings, boxes, net).filter(c => c.wall.kind === 'cb' && c.wall.index === index)
            if (!rest.some(c => c.status === 'closed')) chosen = short
          }
        }
      }
    }
    if (!chosen) continue
    const row = bayRow(b, intern(chosen), current)
    row[9] = Math.round((b.y + wallBottom(chosen) * 2) * 1000) / 1000
    const piece = { src: chosen, x: row[2], y: row[3], z: row[4], yaw: row[5], s: row[6] }
    if (intersectsAnyBuilding(buildings, piece)) continue
    current.cb.push(...row)
    added++
  }
  return added ? current : day
}

export function protectedCisternWalls(day: PrebuiltDay, strings: string[]): Set<string> {
  return cisternWallSet(day, strings)
}

void doorwayClears
