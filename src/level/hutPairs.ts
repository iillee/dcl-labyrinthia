import { finishArchitecture } from './finishArchitecture'
/**
 * Matching orb huts at both ends of each teleport.
 * The acts are consecutive daily levels, so the same stored day can be paired with
 * different days depending on the day the player starts. Pairing therefore happens
 * per session, without mutating the saved table.
 */
import { CB_KIND_TILE, PrebuiltDay, PrebuiltTable } from './prebuiltTypes'
import { DeckNetwork, restoreSerializedRoutes } from './deckEnds'
import { clearBuildingArchitecture } from './buildingColumns'

export type HutVariant = 'turn' | 'fork-a' | 'fork-b' | 'cross'
type Group = 'bowl' | 'peak'

const ALIGN: Record<HutVariant, number> = { turn: 0, cross: 0, 'fork-a': 1, 'fork-b': 2 }
const CENTER: Record<HutVariant, [number, number]> = {
  turn: [32, 32], cross: [32, 32], 'fork-a': [0, 32], 'fork-b': [0, 0],
}
/** Outward deck connections in canonical quadrant coordinates. */
const CONNECT: Record<HutVariant, [boolean, boolean]> = {
  turn: [false, false], 'fork-a': [true, false], 'fork-b': [false, true], cross: [true, true],
}


const mod = (n: number) => ((n % 4) + 4) % 4
function rotate(x: number, z: number, r: number): [number, number] {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

export interface HutPiece {
  city: boolean
  i: number
  group: Group
  variant: HutVariant
  quadrant: number
  x: number; y: number; z: number
  r: number
  scale: number
  cx: number; cz: number
  src: string
}

export function parseHut(src: string): { group: Group; variant: HutVariant } | null {
  const m = /\/orb-hut-(bowl|peak)-(turn|fork-a|fork-b|cross)(?:-groundtrim)?\.glb$/.exec(src)
  return m ? { group: m[1] as Group, variant: m[2] as HutVariant } : null
}

export function hutPieces(day: PrebuiltDay, strings: readonly string[], group: Group): HutPiece[] {
  const out: HutPiece[] = []
  const scan = (arr: number[], city: boolean) => {
    for (let i = 0; i < arr.length; i += 10) {
      if (city && arr[i] !== CB_KIND_TILE) continue
      const o = city ? 1 : 0
      const src = strings[arr[i + o]] ?? ''
      const h = parseHut(src)
      if (!h || h.group !== group) continue
      const x = arr[i + o + 1], y = arr[i + o + 2], z = arr[i + o + 3]
      const r = mod(Math.round(arr[i + o + 4] / 90)), scale = arr[i + o + 5]
      const c = CENTER[h.variant]
      const p = rotate(c[0], c[1], r)
      out.push({ city, i, group, variant: h.variant, quadrant: mod(r - ALIGN[h.variant]),
        x, y, z, r, scale, cx: x + p[0] * scale, cz: z + p[1] * scale, src })
    }
  }
  scan(day.lt, false); scan(day.cb, true)
  return out
}

/** Keep only arms that meet a real neighbouring deck at both ends of the teleport. */
export function matchedVariants(a: HutPiece[], b: HutPiece[]): HutVariant[] {
  const out: HutVariant[] = []
  for (let q = 0; q < 4; q++) {
    const pa = a.find(p => p.quadrant === q), pb = b.find(p => p.quadrant === q)
    const first = !!pa && !!pb && CONNECT[pa.variant][0] && CONNECT[pb.variant][0]
    const second = !!pa && !!pb && CONNECT[pa.variant][1] && CONNECT[pb.variant][1]
    out.push(first && second ? 'cross' : first ? 'fork-a' : second ? 'fork-b' : 'turn')
  }
  return out
}

function shiftMask(mask: number, r: number): number {
  let out = 0
  for (let q = 0; q < 4; q++) out |= ((mask >> (q * 2)) & 3) << (mod(q + r) * 2)
  return out
}

function count(mask: number): number {
  let n = 0
  for (let i = 0; i < 8; i++) if (mask & (1 << i)) n++
  return n
}

export interface HutMatch {
  bottom: number
  peak: number
  rotation: number
}

/** Choose shared connections; rotate the peak building only if the unrotated ends share none. */
export function chooseHutMatch(bottom: DeckNetwork, peak: DeckNetwork): HutMatch {
  const a = bottom.hutConnections('bowl'), b = peak.hutConnections('peak')
  let rotation = 0
  let best = a & b
  if (!best) {
    for (let r = 1; r < 4; r++) {
      const common = a & shiftMask(b, -r)
      if (count(common) > count(best)) { best = common; rotation = r }
    }
  }
  return { bottom: best, peak: shiftMask(best, rotation), rotation }
}

export function matchDayHuts(
  day: PrebuiltDay,
  other: PrebuiltDay | undefined,
  group: Group,
  strings: string[],
  boxes: number[][] = [],
): PrebuiltDay {
  if (!other) return day
  const own = new DeckNetwork(day, strings, boxes)
  const linked = new DeckNetwork(other, strings, boxes)
  const m = group === 'bowl' ? chooseHutMatch(own, linked) : chooseHutMatch(linked, own)
  if (group === 'bowl') own.applyHut('bowl', own.hutConnections('bowl'), m.bottom, 0)
  else own.applyHut('peak', own.hutConnections('peak'), m.peak, m.rotation)
  return own.write()
}

export function matchSessionHuts(
  days: Array<PrebuiltDay | undefined>,
  table: PrebuiltTable,
): Array<PrebuiltDay | undefined> {
  const three = days.length === 3 && days.every(Boolean)
  const network = days.map(d => d ? new DeckNetwork(d, table.strings, table.boxSets) : undefined)
  const originalRoutes = network.map(n => n ? n.originalRoutes() : [])
  const pairs: Array<{ bottom: DeckNetwork; peak: DeckNetwork; m: HutMatch }> = []
  if (three) {
    for (let k = 0; k < 3; k++) {
      const bottom = network[k]!, peak = network[(k + 1) % 3]!
      pairs.push({ bottom, peak, m: chooseHutMatch(bottom, peak) })
    }
  } else {
    // A single-act fallback teleports within the same level.
    for (const n of network) if (n) pairs.push({ bottom: n, peak: n, m: chooseHutMatch(n, n) })
  }
  // Set every paired hut first so a restored arm can only be created at both ends.
  const repairs: Array<() => void> = []
  for (const { bottom, peak, m } of pairs) {
    const be = bottom.prepareHut('bowl', m.bottom, 0)
    const pe = peak.prepareHut('peak', m.peak, m.rotation)
    if (bottom === peak) {
      repairs.push(() => {
        bottom.finishHut('bowl', be)
        peak.finishHut('peak', pe.filter(e => !peak.connected(e.n, e.d)))
      })
    } else {
      repairs.push(() => bottom.finishHut('bowl', be, peak, m.rotation))
      repairs.push(() => peak.finishHut('peak', pe.filter(e => !peak.connected(e.n, e.d)), bottom, m.rotation))
    }
  }
  for (const repair of repairs) repair()
  return network.map((n, index) => {
    if (!n) return undefined
    const written = n.write()
    const matched = clearBuildingArchitecture(written, table.strings)
    const check = new DeckNetwork(matched, table.strings, table.boxSets)
    check.capOpenEnds()
    if (written !== days[index]) restoreSerializedRoutes(check, originalRoutes[index])
    check.capOpenEnds()
    return finishArchitecture(check.write(), table.strings, table.boxSets)
  })
}
