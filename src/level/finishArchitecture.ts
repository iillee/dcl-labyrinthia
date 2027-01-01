/** Final architecture pass shared by prebuilt levels, live generation and matched sessions. */
import { PrebuiltDay } from './prebuiltTypes'
import { DeckNetwork } from './deckEnds'
import { clearBuildingArchitecture } from './buildingColumns'
import { auditBuildingOverlaps, intersectsAnyBuilding, overlapBuildings } from './buildingOverlap'
import { auditPathWalls, fixPathDoors, PathDoorStats, PathWall, pathWalls } from './pathDoors'
import { addTowerWalls } from './towerWalls'
import { cisternWallSet, CisternRepairStats, repairCisterns } from './cisternEnclosure'
import { filterMoss } from './mossFilter'
import { fixVegetationSupport, revealFusedTowers } from './vegetationSupport'

export interface ArchitectureStats {
  paths: PathDoorStats
  cisterns: CisternRepairStats
}

export function newArchitectureStats(): ArchitectureStats {
  return {
    paths: { doors: 0, rerouted: 0, pruned: 0, removedTiles: 0, shortenedWalls: 0, removedWalls: 0, details: [] },
    cisterns: { restoredWalls: 0, solidifiedWalls: 0, removedPools: 0, clippedPools: 0 },
  }
}

export function finishArchitecture(
  day: PrebuiltDay,
  strings: string[],
  boxes: number[][] = [],
  interner: DeckNetwork['interner'] = null,
  stats: ArchitectureStats = newArchitectureStats(),
): PrebuiltDay {
  const intern = (s: string): number => {
    if (interner) return interner.string(s)
    let i = strings.indexOf(s)
    if (i < 0) { i = strings.length; strings.push(s) }
    return i
  }
  let current = clearBuildingArchitecture(day, strings)
  current = repairCisterns(current, strings, stats.cisterns)
  current = addTowerWalls(current, strings, boxes, intern)

  const cache = new WeakMap<PrebuiltDay, Set<string>>()
  const protectedWalls = (d: PrebuiltDay): Set<string> => {
    let p = cache.get(d)
    if (!p) { p = cisternWallSet(d, strings); cache.set(d, p) }
    return p
  }
  const buildings = overlapBuildings(current, strings)
  const options = {
    protectedWalls,
    interner,
    canPlace: (_d: PrebuiltDay, w: PathWall, src: string) =>
      !intersectsAnyBuilding(buildings, { src, x: w.x, y: w.y, z: w.z, yaw: w.r * 90, s: w.s }),
  }
  current = fixPathDoors(current, strings, boxes, intern, stats.paths, options)

  // If an unavoidable path still meets a containing wall, remove the water beside that
  // wall before converting the wall. Never open a doorway into remaining cistern water.
  for (let pass = 0; pass < 4; pass++) {
    const enclosed = cisternWallSet(current, strings)
    const conflicts = auditPathWalls(current, strings, boxes).filter(c => c.status === 'closed')
    if (!conflicts.length) break
    const walls = new Map<string, PathWall>()
    for (const c of conflicts) {
      const k = c.wall.kind + ':' + c.wall.index
      if (enclosed.has(k)) walls.set(k, c.wall)
    }
    if (!walls.size) break
    const cp: number[] = []
    for (let i = 0; i < current.cp.length; i += 6) {
      const p = current.cp.slice(i, i + 6)
      const remove = [...walls.values()].some(w =>
        Math.abs(w.y - (p[4] + 1.3)) < 3 &&
        Math.abs(w.cx - p[0]) <= p[2] / 2 + 21 &&
        Math.abs(w.cz - p[1]) <= p[3] / 2 + 21)
      if (remove) stats.cisterns.removedPools++
      else cp.push(...p)
    }
    current = { ...current, cp }
    // Convert former cistern walls into ordinary city walls without duplicating geometry.
    const remaining = cisternWallSet(current, strings)
    const cw: number[] = [], cb = current.cb.slice()
    for (let i = 0; i < current.cw.length; i += 7) {
      const a = current.cw.slice(i, i + 7)
      if (remaining.has('cw:' + i)) cw.push(...a)
      else cb.push(0, a[0], a[1], a[2], a[3], a[4], a[5], 1, a[6], a[2] - 160.25 * a[5])
    }
    current = { ...current, cw, cb }
    current = repairCisterns(current, strings, stats.cisterns)
    current = fixPathDoors(current, strings, boxes, intern, stats.paths, options)
  }

  current = repairCisterns(current, strings, stats.cisterns)
  if (auditBuildingOverlaps(current, strings).length) current = clearBuildingArchitecture(current, strings)
  current = revealFusedTowers(current, strings)
  return fixVegetationSupport(filterMoss(current, strings), strings)
}

export { pathWalls }
