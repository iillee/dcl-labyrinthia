/**
 * Detection and repair of deck ends that do not meet another walkable surface.
 * Used both by the offline prebuilder and by per-session orb-hut matching.
 */
import { MOSS_EDGES } from '../client/mossEdges'
import { towerVariantSuffix } from './towerHeights'
import { CB_KIND_ROOF, CB_KIND_TILE, CB_KIND_WALL, PrebuiltDay } from './prebuiltTypes'
import { CELL, MAZE_ORIGIN, SCENE_SIZE, STEP } from './generator'
import { computeUnderTileBoxes } from './underTileBoxes'
import { openingsAt, TileType } from './tiles'
import { intersectsAnyBuilding, overlapBuildings } from './buildingOverlap'
import { armColumnRect, clearBuildingArchitecture, columnRectsOverlap, ColumnArea, ColumnRect } from './buildingColumns'

const DX = [0, 1, 0, -1]
const DZ = [1, 0, -1, 0]
const mod = (n: number) => ((n % 4) + 4) % 4
const opp = (d: number) => (d + 2) % 4
const TILE = 'assets/models/tiles32_shortcol/tile32-'
const ALIGN: Record<string, number> = { turn: 0, cross: 0, 'fork-a': 1, 'fork-b': 2 }
const HC: Record<string, [number, number]> = { turn: [32, 32], cross: [32, 32], 'fork-a': [0, 32], 'fork-b': [0, 0] }
const MOSS_HANG: Record<string, number> = { 'drape-a': 5.6, 'drape-b': 7.2, 'tuft-a': 2.2, corner: 3.0 }

function rot(x: number, z: number, r: number): [number, number] {
  switch (mod(r)) {
    case 1: return [z, -x]
    case 2: return [-x, -z]
    case 3: return [-z, x]
    default: return [x, z]
  }
}

export interface DeckNode {
  city: boolean
  row: number[]
  original: number[]
  src: string
  cx: number
  cz: number
  y: number
  kind: 'flat' | 'ramp' | 'transition' | 'hut' | 'tower'
  group: string
  ports: Map<number, number>
  initialPorts: Set<number>
  transitionSide: number
  removed: boolean
  added: boolean
  hutX: number
  hutZ: number
  quadrant: number
}

interface End { n: DeckNode; d: number }

function shape(need: Iterable<number>): { type: TileType; r: number } | null {
  const set = new Set(need)
  for (const type of ['end', 'straight', 'turn', 'fork', 'cross'] as TileType[]) {
    for (let r = 0; r < 4; r++) {
      const o = openingsAt(type, r)
      if (o.size === set.size && [...o].every(d => set.has(d))) return { type, r }
    }
  }
  return null
}

function key(x: number, z: number): string {
  return Math.round(x) + ',' + Math.round(z)
}

export class DeckNetwork {
  nodes: DeckNode[] = []
  private cells = new Map<string, DeckNode[]>()
  private boxes: number[][]
  constructor(
    public day: PrebuiltDay,
    public strings: string[],
    boxes: number[][],
  ) {
    this.boxes = boxes
    for (const city of [false, true]) {
      const arr = city ? day.cb : day.lt
      const o = city ? 1 : 0
      for (let i = 0; i < arr.length; i += 10) {
        if (city && arr[i] !== CB_KIND_TILE) continue
        const row = arr.slice(i, i + 10)
        const src = strings[row[o]] ?? ''
        const x = row[o + 1], y = row[o + 2], z = row[o + 3]
        const r = mod(Math.round(row[o + 4] / 90)), s = row[o + 5]
        const hm = /\/(orb-hut-(bowl|peak)|tower05)-(turn|fork-a|fork-b|cross)(?:-(?:c84|c108|s132|s156))?(?:-groundtrim)?\.glb$/.exec(src)
        const tm = /\/tile32-(straight|cap|turn|fork|cross|ramp|transition-b)(?:-[\w-]+)?\.glb$/.exec(src)
        if (!hm && !tm) continue
        const ports = new Map<number, number>()
        let cx: number, cz: number
        let kind: DeckNode['kind']
        let group = '', hutX = 0, hutZ = 0, quadrant = 0, transitionSide = -1
        if (hm) {
          const v = hm[3]
          const c = rot(HC[v][0], HC[v][1], r)
          hutX = x + c[0] * s; hutZ = z + c[1] * s
          quadrant = mod(r - ALIGN[v])
          const off = rot(-16, -16, quadrant)
          cx = hutX + off[0] * s; cz = hutZ + off[1] * s
          kind = hm[1] === 'tower05' ? 'tower' : 'hut'
          group = hm[2] ?? ''
          // Canonical negative quadrant: fork-a opens west, fork-b opens south.
          if (v === 'fork-a' || v === 'cross') ports.set(mod(3 + quadrant), y + 0.5)
          if (v === 'fork-b' || v === 'cross') ports.set(mod(2 + quadrant), y + 0.5)
        } else {
          const type = tm![1]
          const c = rot(16, 16, r)
          cx = x + c[0] * s; cz = z + c[1] * s
          kind = type === 'ramp' ? 'ramp' : type === 'transition-b' ? 'transition' : 'flat'
          if (kind === 'transition') {
            ports.set(mod(2 + r), y + 0.5)
            transitionSide = mod(r)
          } else if (type === 'cap') {
            ports.set(mod(r), y + 0.5)
          } else {
            for (const d of openingsAt(type as TileType, r)) {
              ports.set(d, y + 0.5 + (kind === 'ramp' && d === r ? STEP : 0))
            }
          }
        }
        this.addNode({
          city, row, original: row.slice(), src, cx, cz, y, kind, group, ports,
          initialPorts: new Set(ports.keys()), transitionSide, removed: false, added: false,
          hutX, hutZ, quadrant,
        })
      }
    }
  }

  private spatial = new Map<number, DeckNode[]>()
  private nearBuffer: DeckNode[] = []
  private otherBuffer: DeckNode[] = []

  private near(x: number, z: number, radius: number, out: DeckNode[]): DeckNode[] {
    out.length = 0
    const x0 = Math.floor((x - radius) / 128), x1 = Math.floor((x + radius) / 128)
    const z0 = Math.floor((z - radius) / 128), z1 = Math.floor((z + radius) / 128)
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const list = this.spatial.get(gx * 10000 + gz)
      if (list) for (let i = 0; i < list.length; i++) out.push(list[i])
    }
    return out
  }

  private indexNode(n: DeckNode): void {
    const sk = Math.floor(n.cx / 128) * 10000 + Math.floor(n.cz / 128)
    const bucket = this.spatial.get(sk)
    if (bucket) bucket.push(n)
    else this.spatial.set(sk, [n])
  }

  private addNode(n: DeckNode): void {
    this.nodes.push(n)
    this.indexNode(n)
    const k = key(n.cx, n.cz)
    const list = this.cells.get(k)
    if (list) list.push(n)
    else this.cells.set(k, [n])
  }

  at(x: number, z: number): DeckNode[] {
    return (this.cells.get(key(x, z)) ?? []).filter(n => !n.removed)
  }

  edge(n: DeckNode, d: number): [number, number] {
    return [n.cx + DX[d] * CELL / 2, n.cz + DZ[d] * CELL / 2]
  }

  private armContains(n: DeckNode, d: number, x: number, z: number): boolean {
    const lx = x - n.cx, lz = z - n.cz
    const along = lx * DX[d] + lz * DZ[d]
    const across = Math.abs(-lx * DZ[d] + lz * DX[d])
    return along >= -10.05 && along <= CELL / 2 + 0.05 && across <= 10.05
  }

  /** Tiles touched by port d of node n, including cross-lattice side junctions. */
  links(n: DeckNode, d: number): DeckNode[] {
    const h = n.ports.get(d)
    if (h === undefined) return []
    return this.linksAt(n, d, h)
  }

  linksAt(n: DeckNode, d: number, h: number): DeckNode[] {
    const [ex, ez] = this.edge(n, d)
    const px = ex + DX[d] * 0.6, pz = ez + DZ[d] * 0.6
    const out: DeckNode[] = []
    const candidates = this.near(px, pz, 34, this.nearBuffer)
    for (let ci = 0; ci < candidates.length; ci++) {
      const m = candidates[ci]
      if (m === n || m.removed) continue
      if (Math.abs(m.cx - px) > 33 || Math.abs(m.cz - pz) > 33) continue
      let hit = false
      const back = opp(d)
      const bh = m.ports.get(back)
      if (bh !== undefined && Math.abs(bh - h) < 1.5) {
        const [mx, mz] = this.edge(m, back)
        if (Math.abs(mx - ex) < 2 && Math.abs(mz - ez) < 2) hit = true
      }
      if (!hit && m.kind !== 'ramp') {
        if (m.kind === 'hut' || m.kind === 'tower') {
          for (const [md, mh] of m.ports) {
            if (Math.abs(mh - h) < 1.5 && this.armContains(m, md, px, pz)) { hit = true; break }
          }
        } else if (Math.abs(m.y + 0.5 - h) < 1.5) {
          if (m.kind === 'transition') {
            const lx = px - m.cx, lz = pz - m.cz
            const td = m.transitionSide
            const along = lx * DX[td] + lz * DZ[td]
            const across = Math.abs(-lx * DZ[td] + lz * DX[td])
            hit = across <= 10.05 && along >= -32.05 && along <= 22.05
          } else {
            if (Math.abs(px - m.cx) <= 10.05 && Math.abs(pz - m.cz) <= 10.05) hit = true
            for (const md of m.ports.keys()) {
              if (this.armContains(m, md, px, pz)) { hit = true; break }
            }
          }
        }
      }
      if (hit) out.push(m)
    }
    return out
  }

  private platform(n: DeckNode, d: number): boolean {
    const h = n.ports.get(d)!
    const px = n.cx + DX[d] * (CELL / 2 + 0.6), pz = n.cz + DZ[d] * (CELL / 2 + 0.6)
    const day = this.day
    for (const city of [false, true]) {
      const arr = city ? day.cb : day.bw
      for (let i = 0; i < arr.length; i += 10) {
        if (city && arr[i] !== CB_KIND_ROOF) continue
        const o = city ? 1 : 0
        const s = arr[i + o + 5]
        if (Math.abs(arr[i + o + 2] + 0.25 * s - h) > 1.5) continue
        if (Math.abs(arr[i + o + 1] - px) <= 11 * s + 0.1 && Math.abs(arr[i + o + 3] - pz) <= 11 * s + 0.1) return true
      }
    }
    if (Math.abs(day.fb[1] - h) < 1.5 && Math.abs(day.fb[0] - px) <= 22.1 && Math.abs(day.fb[2] - pz) <= 22.1) return true
    return false
  }

  /** Cut a path at a closed wall and reconnect or cap the resulting ends.
   * The caller discards the whole network when the result is unacceptable. */
  changeWallPath(n: DeckNode, d: number, mode: 'reroute' | 'prune' | 'remove'): boolean {
    const editable = (m: DeckNode) => !m.removed && (m.kind === 'flat' || m.kind === 'ramp' || m.kind === 'transition') && !this.protectedTile(m)
    if (!editable(n)) return false
    const ends = new Map<DeckNode, Map<number, number>>()
    const addEnd = (m: DeckNode, k: number, h: number) => {
      if (!ends.has(m)) ends.set(m, new Map())
      ends.get(m)!.set(k, h)
    }

    if (mode === 'remove') {
      for (const [k, h] of n.ports) {
        for (const f of this.facing(n, k)) {
          if (!editable(f.n)) return false
          addEnd(f.n, f.d, f.n.ports.get(f.d) ?? h)
        }
      }
      n.removed = true
      n.ports.clear()
    } else {
      const h = n.ports.get(d)
      if (h === undefined || this.protectedArm(n, d)) return false
      const facing = this.facing(n, d)
      if (facing.some(f => !editable(f.n))) return false
      addEnd(n, d, h)
      for (const f of facing) addEnd(f.n, f.d, f.n.ports.get(f.d) ?? h)
    }

    // Remove both ends first so a new route cannot reconnect through the same wall.
    for (const [m, ports] of ends) for (const k of ports.keys()) m.ports.delete(k)

    for (const [m, ports] of ends) {
      if (m.removed) continue
      for (const [k, h] of ports) {
        if (mode !== 'prune' && m.kind === 'flat' && !m.ports.has(k)) {
          m.ports.set(k, h)
          if (this.route(m, k, null, 3, true) && !m.ports.has(k)) continue
          // A route may reconnect in the same direction if another tile is reachable that way.
          if (!m.ports.has(k) || this.connected(m, k)) continue
          m.ports.delete(k)
        }
      }
    }

    for (const [m] of ends) {
      if (m.removed) continue
      if (m.ports.size === 0) { m.removed = true; continue }
      if (m.ports.size === 1) {
        const [k, h] = [...m.ports.entries()][0]
        if (m.kind === 'transition') { m.removed = true; m.ports.clear(); continue }
        // Prefer removing a short dead-end branch back to a junction.
        const links = this.links(m, k)
        const owner = links.length === 1 ? links[0] : null
        if (mode !== 'reroute' && owner && owner.kind === 'flat' && owner.ports.size >= 3 && !this.protectedArm(owner, opp(k)) &&
            this.facing(m, k).length === 1) {
          n.removed = n.removed || m === n
          m.removed = true
          m.ports.clear()
          owner.ports.delete(opp(k))
          continue
        }
        if (m.kind === 'ramp') {
          m.y = Math.round((h - .5) * 1000) / 1000
          m.kind = 'flat'
          if (!m.city && !this.formerRamps.has(m)) this.day = { ...this.day, rc: Math.max(0, this.day.rc - 1) }
          this.formerRamps.add(m)
        }
        this.capped.set(m, k)
      }
    }
    for (const m of this.nodes) {
      if (!m.removed && m.ports.size === 1 && m.kind === 'flat') {
        const k = [...m.ports.keys()][0]
        if (!(m.initialPorts.size === 1 && m.initialPorts.has(k))) this.capped.set(m, k)
      }
    }
    this.capOpenEnds()
    return true
  }
  connected(n: DeckNode, d: number): boolean {
    return this.links(n, d).length > 0 || this.platform(n, d)
  }

  openEnds(): End[] {
    const out: End[] = []
    for (const n of this.nodes) {
      if (n.removed) continue
      for (const d of n.ports.keys()) if (!this.connected(n, d)) out.push({ n, d })
    }
    return out
  }

  /** Transition tiles that join the side of a particular arm. */
  private sideTransitions(n: DeckNode, d: number): DeckNode[] {
    const out: DeckNode[] = []
    for (const m of this.near(n.cx, n.cz, 100, this.otherBuffer)) {
      if (m.removed || m === n || m.kind !== 'transition') continue
      const td = m.transitionSide
      const x = m.cx + DX[td] * (CELL / 2 + 0.6), z = m.cz + DZ[td] * (CELL / 2 + 0.6)
      if (Math.abs(m.y + 0.5 - (n.ports.get(d) ?? -999)) < 1.5 && this.armContains(n, d, x, z)) out.push(m)
    }
    return out
  }

  private adjacent(n: DeckNode): DeckNode[] {
    const out = new Set<DeckNode>()
    for (const d of n.ports.keys()) for (const m of this.links(n, d)) out.add(m)
    if (n.kind === 'transition') {
      const td = n.transitionSide
      const x = n.cx + DX[td] * (CELL / 2 + 0.6), z = n.cz + DZ[td] * (CELL / 2 + 0.6)
      for (const m of this.near(x, z, 34, this.nearBuffer).slice()) {
        if (m.removed || m === n || Math.abs(m.cx - x) > 33 || Math.abs(m.cz - z) > 33) continue
        for (const [d, h] of m.ports) {
          if (Math.abs(h - n.y - 0.5) < 1.5 && this.armContains(m, d, x, z)) out.add(m)
        }
      }
    }
    if (n.kind === 'hut' || n.kind === 'tower') {
      for (const m of this.nodes) {
        if (!m.removed && m !== n && m.kind === n.kind && m.group === n.group &&
          Math.abs(m.hutX - n.hutX) < 0.1 && Math.abs(m.hutZ - n.hutZ) < 0.1 && Math.abs(m.y - n.y) < 0.1) out.add(m)
      }
    }
    for (const d of n.ports.keys()) for (const m of this.sideTransitions(n, d)) out.add(m)
    // Other transitions may end against this tile; exact links above are not always reciprocal.
    return [...out]
  }

  private cachedGraph: Map<DeckNode, Set<DeckNode>> | null = null
  private cachedGraphState: number[] = []
  private graphState: number[] = []

  private graph(): Map<DeckNode, Set<DeckNode>> {
    const state = this.graphState
    state.length = 0
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i]
      state.push(n.removed ? 1 : 0, n.cx, n.cz, n.y, n.ports.size)
      for (const [d, h] of n.ports) state.push(d, h)
    }
    const old = this.cachedGraphState
    let same = this.cachedGraph !== null && old.length === state.length
    if (same) for (let i = 0; i < state.length; i++) {
      if (old[i] !== state[i]) { same = false; break }
    }
    if (same) return this.cachedGraph!
    this.cachedGraphState = state
    this.graphState = old
    const g = new Map<DeckNode, Set<DeckNode>>()
    for (const n of this.nodes) if (!n.removed) g.set(n, new Set())
    for (const n of this.nodes) {
      if (n.removed) continue
      for (const m of this.adjacent(n)) {
        if (!g.has(m)) continue
        g.get(n)!.add(m); g.get(m)!.add(n)
      }
    }
    this.cachedGraph = g
    return g
  }

  /** Components after the hut arms are cut. Used to prefer repairs that restore lost routes. */
  private reachable(start: DeckNode): Set<DeckNode> {
    const g = this.graph()
    const seen = new Set<DeckNode>([start])
    const q = [start]
    for (let i = 0; i < q.length; i++) {
      for (const m of g.get(q[i]) ?? []) if (!seen.has(m)) { seen.add(m); q.push(m) }
    }
    return seen
  }

  private columnCache: ColumnArea[] | null = null

  refreshColumns(): void { this.columnCache = null }

  private capped = new Map<DeckNode, number>()
  private formerRamps = new Set<DeckNode>()

  /** Close remaining terminal branches with a deck cap matching the regular tiles. */
  capOpenEnds(): void {
    for (let pass = 0; pass < 4; pass++) {
      let progress = false
      for (const { n, d } of this.openEnds()) {
        if (n.removed || !n.ports.has(d) || this.connected(n, d)) continue
        if (n.kind === 'transition') {
          if (this.protectedTile(n)) continue
          n.removed = true
          n.ports.clear()
          progress = true
          continue
        }
        if (n.kind !== 'flat' && n.kind !== 'ramp') continue
        const rest = [...n.ports.keys()].filter(k => k !== d)

        if (n.kind === 'flat' && n.ports.size >= 3 && !this.protectedArm(n, d)) {
          n.ports.delete(d); progress = true; continue
        }
        if (rest.length === 0) {
          if (!this.protectedTile(n)) {
            n.removed = true; n.ports.clear(); progress = true
          }
          continue
        }
        const keep = rest.find(k => this.connected(n, k))
        if (keep === undefined) continue
        const h = n.ports.get(keep)!
        if (n.kind === 'ramp') {
          // Do not move a landmark carried by the ramp.
          if (this.landmarks().some(p => Math.abs(p[0] - n.cx) <= 12 && Math.abs(p[2] - n.cz) <= 32 &&
              p[1] >= n.y - 2 && p[1] <= n.y + STEP + 3)) continue
          n.y = Math.round((h - .5) * 1000) / 1000
          n.kind = 'flat'
          this.addedRamps.delete(n)
          if (!n.city && !this.formerRamps.has(n)) this.day = { ...this.day, rc: Math.max(0, this.day.rc - 1) }
          this.formerRamps.add(n)
        }
        // The cap retains the connected half and the central square of the tile.
        // Leave protected tiles unchanged if closing them would remove a landmark's support.
        if (this.landmarks().some(p => {
          const along = (p[0] - n.cx) * DX[keep] + (p[2] - n.cz) * DZ[keep]
          const across = Math.abs((p[0] - n.cx) * DZ[keep] - (p[2] - n.cz) * DX[keep])
          return Math.abs(p[1] - n.y) < 3 && along >= -32 && along < -10.5 && across <= 11
        })) continue
        if (rest.length === 1) {
          n.ports.clear()
          n.ports.set(keep, h)
          this.capped.set(n, keep)
          progress = true
        }
      }
      if (!progress) break
    }
  }

  private columnVersion = ''
  private buildingsCache: DeckNode[] | null = null

  private columns(): ColumnArea[] {
    if (!this.buildingsCache) this.buildingsCache = this.nodes.filter(n => n.kind === 'hut' || n.kind === 'tower')
    let version = ''
    for (const n of this.buildingsCache) {
      let mask = 0
      for (const d of n.ports.keys()) mask |= 1 << d
      version += String.fromCharCode(48 + mask)
    }
    if (this.columnCache && version === this.columnVersion) return this.columnCache
    this.columnVersion = version
    const out: ColumnArea[] = []
    const seen = new Set<string>()
    for (const n of this.nodes) {
      if (n.removed || (n.kind !== 'hut' && n.kind !== 'tower')) continue
      const k = key(n.hutX, n.hutZ) + ',' + n.y
      if (!seen.has(k)) {
        seen.add(k)
        out.push({ rect: [n.hutX - 42, n.hutZ - 42, n.hutX + 42, n.hutZ + 42], y: n.y, core: true })
      }
      for (const d of n.ports.keys()) {
        // Outward arms are centred on their quadrant, 32 m off the building centre.
        out.push({ rect: armColumnRect(n.cx, n.cz, d, 10, 32), y: n.y, core: false })
      }
    }
    this.columnCache = out
    return out
  }

  private reserved(rect: ColumnRect, y: number): boolean {
    for (const c of this.columns()) {
      if (!c.core && Math.abs(c.y - y) < 1) continue
      if (columnRectsOverlap(c.rect, rect)) return true
    }
    return false
  }

  private nodeIntrudes(n: DeckNode): boolean {
    // Transition arches extend beneath the adjoining walkway. Remove them where
    // that extension would enter a hut or tower arm, even at the same height.
    if (n.kind === 'transition') {
      const rect = armColumnRect(n.cx, n.cz, n.transitionSide, 0, 32)
      for (const c of this.columns()) {
        if (!c.core && columnRectsOverlap(c.rect, rect)) return true
      }
    }
    return this.reserved([n.cx - 10, n.cz - 10, n.cx + 10, n.cz + 10], n.y) ||
      (n.kind === 'ramp' && [...n.ports.keys()].some(d => this.reserved(armColumnRect(n.cx, n.cz, d), n.y))) ||
      (n.kind === 'transition' && (
        [...n.ports.keys()].some(d => this.reserved(armColumnRect(n.cx, n.cz, d), n.y)) ||
        this.reserved(armColumnRect(n.cx, n.cz, n.transitionSide, 0, 32), n.y)))
  }

  /** Arms along the upper rim of a cistern hold the water surface in place. */
  cisternArm(n: DeckNode, d: number): boolean {
    const cp = this.day.cp ?? []
    if (n.kind !== 'flat') return false
    const ex = n.cx + DX[d] * CELL / 2, ez = n.cz + DZ[d] * CELL / 2
    for (let i = 0; i < cp.length; i += 6) {
      if (Math.abs(n.y - (cp[i + 4] + 1.3)) > .6) continue
      const x = cp[i], z = cp[i + 1], sx = cp[i + 2], sz = cp[i + 3]
      if (DX[d] !== 0) {
        if (Math.abs(Math.abs(n.cz - z) - (sz / 2 + 10)) > .2) continue
        if (Math.min(Math.max(n.cx, ex), x + sx / 2) - Math.max(Math.min(n.cx, ex), x - sx / 2) > .1) return true
      } else {
        if (Math.abs(Math.abs(n.cx - x) - (sx / 2 + 10)) > .2) continue
        if (Math.min(Math.max(n.cz, ez), z + sz / 2) - Math.max(Math.min(n.cz, ez), z - sz / 2) > .1) return true
      }
    }
    return false
  }

  private clearBuildingsCache: ReturnType<typeof overlapBuildings> | null = null

  /** Remove ordinary decks from the columns under and above huts and towers, preserving bypasses. */
  clearBuildingDecks(): void {
    this.refreshColumns()
    const touched = new Set<DeckNode>()
    for (const n of [...this.nodes]) {
      if (n.removed || n.kind === 'hut' || n.kind === 'tower') continue
      const bad = [...n.ports.keys()].filter(d => this.reserved(armColumnRect(n.cx, n.cz, d), n.y))
      const whole = this.nodeIntrudes(n)
      if (!whole && !bad.length) continue

      // Keep cistern rims and paths through open space beneath buildings unless the
      // actual meshes intersect. Building interiors of approved huts remain unchanged.
      if (n.kind !== 'transition' || [...n.ports.keys()].length > 0) {
        this.clearBuildingsCache = this.clearBuildingsCache ?? overlapBuildings(this.day, this.strings)
        const o = n.city ? 1 : 0
        const raw = { src: n.src, x: n.row[o + 1], y: n.row[o + 2], z: n.row[o + 3], yaw: n.row[o + 4], s: n.row[o + 5] }
        const cistern = [...n.ports.keys()].some(d => this.cisternArm(n, d))
        const nearHut = this.clearBuildingsCache.some(b => b.src.includes('/orb-hut-') &&
          Math.abs(b.x - n.cx) < 128 && Math.abs(b.z - n.cz) < 128)
        if ((cistern || !nearHut) && !intersectsAnyBuilding(this.clearBuildingsCache, raw)) continue
      }

      for (const m of this.adjacent(n)) touched.add(m)
      const remaining = new Set(n.ports.keys())
      for (const d of bad) remaining.delete(d)
      if (whole || n.kind !== 'flat' || remaining.size < 2) {
        n.removed = true
        n.ports.clear()
      } else {
        for (const d of bad) n.ports.delete(d)
        touched.add(n)
      }
    }
    if (!touched.size) return

    // Remove neighbouring deck ends that now point directly into a reserved column.
    for (const n of touched) {
      if (n.removed) continue
      for (const d of [...n.ports.keys()]) {
        if (this.connected(n, d)) continue
        if (n.kind === 'flat' && n.ports.size >= 3 && !this.protectedArm(n, d)) {
          n.ports.delete(d)
        } else if (n.kind === 'hut' || n.kind === 'tower') {
          // Building arms cannot remain open after the adjoining tile is removed.
          n.ports.delete(d)
          if (n.kind === 'hut') this.hutChanged.add(n)
          else this.markTower(n)
        }
      }
    }
    this.refreshColumns()

    const ends: End[] = []
    for (const n of touched) {
      if (n.removed) continue
      for (const d of n.ports.keys()) if (!this.connected(n, d)) ends.push({ n, d })
    }
    // Prefer a connection back to the main routes before pruning a cut branch.
    for (const e of ends) {
      const { n, d } = e
      if (n.removed || !n.ports.has(d) || this.connected(n, d)) continue
      const own = this.reachable(n)
      let target: DeckNode | undefined
      let distance = Infinity
      for (const h of this.nodes) {
        if (h.removed || (h.kind !== 'hut' && h.kind !== 'tower') || own.has(h)) continue
        const dist = Math.hypot(h.cx - n.cx, h.cz - n.cz) + Math.abs(h.y - n.y)
        if (dist < distance) { distance = dist; target = h }
      }
      if (target) {
        const targets = this.nearestHutComponent(n, target)
        if (this.route(n, d, targets, 6)) continue
        if (own.size > 3 && this.bridgeComponents(n, target, d, false)) continue
      }
    }
    this.repair(ends)
    this.refreshColumns()
  }

  private changedTowers = new Set<DeckNode>()
  private markTower(n: DeckNode): void { this.changedTowers.add(n) }

  private heightOK(n: DeckNode, y: number): boolean {
    return n.kind === 'flat' && Math.abs(n.y - y) < 0.15
  }

  private freeCell(x: number, z: number, y: number): boolean {
    if (x < 32 || z < 32 || x > SCENE_SIZE - 32 || z > SCENE_SIZE - 32) return false
    if (this.reserved([x - 10, z - 10, x + 10, z + 10], y)) return false
    for (const n of this.at(x, z)) {
      if (n.kind === 'hut' || n.kind === 'tower') {
        if (Math.abs(n.y - y) < 64) return false
        continue
      }
      const top = n.y + (n.kind === 'ramp' ? STEP : 0)
      // Stack only well-separated decks; never put two nearby tiles in one column.
      if (y - top < 40 && n.y - y < 40) return false
    }
    for (let i = 0; i < this.day.cb.length; i += 10) {
      const a = this.day.cb
      if (a[i] === CB_KIND_TILE) continue
      const dx = Math.abs(a[i + 2] - x), dz = Math.abs(a[i + 4] - z)
      if (a[i] === CB_KIND_ROOF) {
        if (dx < 32 && dz < 32 && a[i + 3] > y - 4 && a[i + 3] < y + 12) return false
      } else if (a[i] === CB_KIND_WALL) {
        if (dx < 12 && dz < 12 && a[i + 3] > y - 12 && a[i + 3] < y + 12) return false
      }
    }
    for (let i = 0; i < this.day.bw.length; i += 10) {
      const a = this.day.bw
      if (Math.abs(a[i + 1] - x) < 32 && Math.abs(a[i + 3] - z) < 32 && Math.abs(a[i + 2] - y) < 12) return false
    }
    for (let i = 0; i < this.day.cp.length; i += 6) {
      const a = this.day.cp
      if (Math.abs(a[i] - x) < a[i + 2] / 2 + 8 && Math.abs(a[i + 1] - z) < a[i + 3] / 2 + 8 && y < a[i + 4] + 12 && y > a[i + 4] - 22) return false
    }
    return true
  }

  /** Avoid crossing a deck of the offset lattice at the same height. */
  private armFree(x: number, z: number, y: number, d: number): boolean {
    if (this.reserved(armColumnRect(x, z, d, 0, CELL), y)) return false
    const x0 = Math.min(x, x + DX[d] * 32) - (DX[d] ? 0 : 10)
    const x1 = Math.max(x, x + DX[d] * 32) + (DX[d] ? 0 : 10)
    const z0 = Math.min(z, z + DZ[d] * 32) - (DZ[d] ? 0 : 10)
    const z1 = Math.max(z, z + DZ[d] * 32) + (DZ[d] ? 0 : 10)
    for (const m of this.nodes) {
      if (m.removed || Math.abs(m.cx - x) > 80 || Math.abs(m.cz - z) > 80) continue
      const sameLattice = Math.abs(((m.cx - x) / CELL) - Math.round((m.cx - x) / CELL)) < 0.01 &&
        Math.abs(((m.cz - z) / CELL) - Math.round((m.cz - z) / CELL)) < 0.01
      if (sameLattice) continue
      for (const [md, mh] of m.ports) {
        if (Math.abs(mh - (y + 0.5)) > 8) continue
        const a0 = Math.min(m.cx, m.cx + DX[md] * 32) - (DX[md] ? 0 : 10)
        const a1 = Math.max(m.cx, m.cx + DX[md] * 32) + (DX[md] ? 0 : 10)
        const b0 = Math.min(m.cz, m.cz + DZ[md] * 32) - (DZ[md] ? 0 : 10)
        const b1 = Math.max(m.cz, m.cz + DZ[md] * 32) + (DZ[md] ? 0 : 10)
        if (x0 < a1 - 0.1 && x1 > a0 + 0.1 && z0 < b1 - 0.1 && z1 > b0 + 0.1) return false
      }
      if ((m.kind === 'hut' || m.kind === 'tower') && y >= m.y - 32 && y <= m.y + 60) {
        if (x0 < m.cx + 32 && x1 > m.cx - 32 && z0 < m.cz + 32 && z1 > m.cz - 32) return false
      }
    }
    return true
  }

  interner: { string: (s: string) => number; boxes: (src: string, y: number, scale: number) => number } | null = null

  private intern(s: string): number {
    if (this.interner) return this.interner.string(s)
    let i = this.strings.indexOf(s)
    if (i < 0) { i = this.strings.length; this.strings.push(s) }
    return i
  }

  private boxIndex(src: string, y: number, s: number): number {
    if (this.interner) return this.interner.boxes(src, y, s)
    const b = computeUnderTileBoxes(src, y, s)
    if (!b.length) return -1
    const k = b.join(',')
    for (let i = 0; i < this.boxes.length; i++) {
      if (this.boxes[i].length === b.length && this.boxes[i].join(',') === k) return i
    }
    this.boxes.push(b)
    return this.boxes.length - 1
  }

  private addFlat(template: DeckNode, x: number, z: number, y: number): DeckNode {
    const o = template.city ? 1 : 0
    const row = template.row.slice()
    const src = TILE + 'straight.glb'
    row[o] = this.intern(src)
    row[o + 2] = y
    if (!template.city) row[7] = 1
    else row[7] = (template.kind === 'hut' ? 1 : template.row[7])
    // New high decks remain visible with the structure they extend.
    const n: DeckNode = {
      city: template.city, row, original: [], src, cx: x, cz: z, y, kind: 'flat', group: '',
      ports: new Map(), initialPorts: new Set(), transitionSide: -1, removed: false, added: true,
      hutX: 0, hutZ: 0, quadrant: 0,
    }
    this.addNode(n)
    return n
  }

  /**
   * Route an open end to another flat tile. The original direction is preferred;
   * flat tiles may also redirect the removed branch through another side.
   */
  private route(n: DeckNode, d: number, targets: Set<DeckNode> | null, maxNew: number, redirect = true): boolean {
    const h = n.ports.get(d)
    if (h === undefined) return false
    const y = Math.round((h - 0.5) * 1000) / 1000
    const starts = [d]
    if (redirect && n.kind === 'flat') {
      for (let k = 1; k < 4; k++) {
        const sd = mod(d + k)
        if (!n.ports.has(sd)) starts.push(sd)
      }
    }
    interface P { x: number; z: number; incoming: number; path: Array<{ x: number; z: number; d: number }> }
    type Route = { start: number; path: P['path']; target: DeckNode; last: number } | null
    // Separate searches keep the existing direction unless another direction is strictly shorter.
    let best: Route = null
    for (const start of starts) {
      const queue: P[] = []
      const seen = new Set<string>()
      let found: Route = null
      const visit = (x: number, z: number, dir: number, path: P['path']): void => {
        if (found) return
        if (!this.armFree(x, z, y, dir)) return
        const nx = x + DX[dir] * CELL, nz = z + DZ[dir] * CELL
        const k = key(nx, nz)
        if (seen.has(k)) return
        seen.add(k)
        const existing = this.at(nx, nz).find(m => this.heightOK(m, y))
        if (existing) {
          if (existing === n) return
          if (existing.ports.has(opp(dir))) return
          if (targets && !targets.has(existing)) return
          found = { start, path, target: existing, last: dir }
          return
        }
        if (path.length >= maxNew) return
        if (!this.freeCell(nx, nz, y)) return
        queue.push({ x: nx, z: nz, incoming: dir, path: [...path, { x: nx, z: nz, d: dir }] })
      }
      const firstSeen = key(n.cx, n.cz)
      seen.add(firstSeen)
      visit(n.cx, n.cz, start, [])
      for (let i = 0; i < queue.length && !found; i++) {
        const p = queue[i]
        for (let dir = 0; dir < 4 && !found; dir++) {
          if (dir === opp(p.incoming)) continue
          visit(p.x, p.z, dir, p.path)
        }
      }
      if (found) {
        const f = found as NonNullable<Route>
        if (!best || f.path.length < best.path.length) best = f
        if (f.path.length === 0) break
      }
    }
    if (!best) return false
    n.ports.delete(d)
    n.ports.set(best.start, h)
    let prev = n
    for (const p of best.path) {
      const added = this.addFlat(n, p.x, p.z, y)
      added.ports.set(opp(p.d), h)
      if (prev !== n) {
        const dir = DX.findIndex((dx, k) => dx === Math.round((p.x - prev.cx) / CELL) && DZ[k] === Math.round((p.z - prev.cz) / CELL))
        prev.ports.set(dir, h)
      }
      prev = added
    }
    if (prev !== n) prev.ports.set(best.last, h)
    best.target.ports.set(opp(best.last), h)
    return true
  }

  /** True when a tile carries gameplay objects or supports a side-joining transition. */
  private protectedArm(n: DeckNode, d: number): boolean {
    if (this.sideTransitions(n, d).length || this.cisternArm(n, d)) return true
    const h = n.ports.get(d) ?? n.y + 0.5
    for (const p of this.landmarks()) {
      if (Math.abs(p[1] - h) > 2.5) continue
      const along = (p[0] - n.cx) * DX[d] + (p[2] - n.cz) * DZ[d]
      if (along > 8 && this.armContains(n, d, p[0], p[2])) return true
    }
    return false
  }

  private landmarkCache: Array<[number, number, number]> | null = null
  private landmarks(): Array<[number, number, number]> {
    if (this.landmarkCache) return this.landmarkCache
    const day = this.day
    const out: Array<[number, number, number]> = [[day.sp[0], day.sp[1], day.sp[2]]]
    for (const v of [day.ob.mB, day.ob.mO, day.ob.bB, day.ob.bO, day.ob.gB, day.ob.gO,
      ...day.ob.ex.flatMap(e => [e.b, e.o])]) {
      if (v) out.push([v[0], v[2], v[1]])
    }
    for (let i = 0; i < day.pd.length; i += 5) out.push([day.pd[i], day.pd[i + 1], day.pd[i + 2]])
    for (let i = 0; i < day.bm.length; i += 3) out.push([day.bm[i], day.bm[i + 2], day.bm[i + 1]])
    this.landmarkCache = out
    return out
  }

  private protectedTile(n: DeckNode): boolean {
    for (const d of n.ports.keys()) if (this.sideTransitions(n, d).length) return true
    for (const d of n.ports.keys()) if (this.cisternArm(n, d)) return true
    for (const p of this.landmarks()) {
      if (Math.abs(p[0] - n.cx) <= 32 && Math.abs(p[2] - n.cz) <= 32) {
        const top = n.y + (n.kind === 'ramp' ? STEP : 0)
        if (p[1] >= n.y - 2 && p[1] <= top + 3) {
          if (Math.abs(p[0] - n.cx) <= 11 && Math.abs(p[2] - n.cz) <= 11) return true
          for (const d of n.ports.keys()) if (this.armContains(n, d, p[0], p[2])) return true
        }
      }
    }
    return false
  }

  /** Remove a leaf chain only if the whole chain ends at a junction that can lose one arm. */
  private prune(n: DeckNode, d: number, allowRamps: boolean): boolean {
    const chain: DeckNode[] = []
    let cur = n
    let open = d
    for (let step = 0; step < 8; step++) {
      if (cur.removed || (cur.kind !== 'flat' && !(allowRamps && cur.kind === 'ramp'))) return false
      if (this.protectedTile(cur)) return false
      const rest = [...cur.ports.keys()].filter(k => k !== open)
      if (rest.length >= 2) {
        if (cur.kind !== 'flat' || this.protectedArm(cur, open)) return false
        for (const c of chain) { c.removed = true; c.ports.clear() }
        cur.ports.delete(open)
        return true
      }
      if (rest.length === 0) {
        chain.push(cur)
        for (const c of chain) c.removed = true
        for (const c of chain) c.ports.clear()
        return true
      }
      chain.push(cur)
      const nextD = rest[0]
      const links = this.links(cur, nextD)
      if (links.length !== 1) return false
      const next = links[0]
      const back = opp(nextD)
      const nh = next.ports.get(back)
      const [ax, az] = this.edge(cur, nextD)
      const [bx, bz] = this.edge(next, back)
      if (nh === undefined || Math.abs(ax - bx) > 2 || Math.abs(az - bz) > 2) {
        // The stub ends in a side junction (typically a transition tile): retain both sides.
        return false
      }
      if (next.kind === 'hut' || next.kind === 'tower' || next.kind === 'transition') return false
      if (chain.includes(next)) return false
      cur = next
      open = back
    }
    return false
  }

  private nearestHutComponent(n: DeckNode, preferred: DeckNode | undefined): Set<DeckNode> | null {
    if (preferred && !preferred.removed) return this.reachable(preferred)
    let best: DeckNode | undefined
    let dist = Infinity
    for (const m of this.nodes) {
      if (m.removed || m.kind !== 'hut') continue
      const dd = Math.hypot(m.cx - n.cx, m.cz - n.cz) + Math.abs(m.y - n.y) * 2
      if (dd < dist) { dist = dd; best = m }
    }
    return best ? this.reachable(best) : null
  }

  /** Build a bridge anywhere between a separated component and the hut's component. */
  private bridgeComponents(start: DeckNode, hut: DeckNode, openDir: number, ramps: boolean, fromHut = false): boolean {
    const own = fromHut ? new Set<DeckNode>([start]) : this.reachable(start), target = this.reachable(hut)
    if (!fromHut && own.has(hut)) return true
    interface B {
      prev: B | null
      x: number; z: number
      y: number
      entry: number
      node?: DeckNode
      rampDir?: number
      depth: number
    }
    const queue: B[] = []
    const seen = new Set<string>()
    const freeCache = new Map<string, boolean>()
    const armCache = new Map<string, boolean>()
    const y3 = (v: number) => Math.round(v * 1000) / 1000
    const free = (x: number, z: number, y: number) => {
      const k = key(x, z) + ',' + y3(y)
      if (!freeCache.has(k)) freeCache.set(k, this.freeCell(x, z, y))
      return freeCache.get(k)!
    }
    const arm = (x: number, z: number, y: number, d: number) => {
      const k = key(x, z) + ',' + y3(y) + ',' + d
      if (!armCache.has(k)) armCache.set(k, this.armFree(x, z, y, d))
      return armCache.get(k)!
    }

    // Prefer tiles near the hut to keep replacement bridges short.
    const starts = fromHut ? [start] : [...own].filter(n => n.kind === 'flat' || (n === start && n.kind === 'ramp'))
    starts.sort((a, b) => Math.hypot(a.cx - hut.hutX, a.cz - hut.hutZ) - Math.hypot(b.cx - hut.hutX, b.cz - hut.hutZ))
    for (const n of starts) queue.push({ prev: null, x: n.cx, z: n.cz, y: n.y, entry: -1, node: n, depth: 0 })

    let found: { from: B; dir: number; target: DeckNode; h: number } | null = null
    const minY = 10.948
    for (let qi = 0; qi < queue.length && !found; qi++) {
      const p = queue[qi]
      if (p.depth >= 10) continue
      for (let d = 0; d < 4 && !found; d++) {
        let h: number
        if (p.node) {
          const n = p.node
          if (fromHut) {
            if (d !== openDir) continue
            h = n.y + 0.5
          } else if (n.ports.has(d)) {
            if (n !== start || d !== openDir || this.connected(n, d)) continue
            h = n.ports.get(d)!
          } else {
            if (n.kind !== 'flat') continue
            h = n.y + 0.5
          }
        } else {
          if (d === opp(p.entry)) continue
          if (p.rampDir !== undefined && d !== p.rampDir) continue
          h = p.y + 0.5
        }
        const y = y3(h - 0.5)
        const nx = p.x + DX[d] * CELL, nz = p.z + DZ[d] * CELL
        if (Math.abs(nx - hut.hutX) > CELL * 7 || Math.abs(nz - hut.hutZ) > CELL * 7) continue
        if (!arm(p.x, p.z, y, d)) continue

        const existing = this.at(nx, nz).find(m => this.heightOK(m, y))
        if (existing) {
          if (!target.has(existing) || existing.ports.has(opp(d))) continue
          found = { from: p, dir: d, target: existing, h }
          break
        }

        if (queue.length > (ramps ? 3500 : 2200)) continue
        const flatKey = key(nx, nz) + ',' + y3(y)
        if (!seen.has(flatKey) && free(nx, nz, y)) {
          seen.add(flatKey)
          queue.push({ prev: p, x: nx, z: nz, y, entry: d, depth: p.depth + 1 })
        }
        if (ramps && p.rampDir === undefined) {
          for (const delta of [STEP, -STEP]) {
            const outY = y3(y + delta)
            if (outY < minY - 0.1 || outY > 275) continue
            if (Math.abs(outY - hut.y) > STEP * 2.1 && Math.abs(outY - start.y) > STEP * 2.1) continue
            const base = y3(Math.min(y, outY))
            const rk = key(nx, nz) + ',r,' + y3(y) + ',' + d + ',' + y3(outY)
            if (seen.has(rk) || !free(nx, nz, base)) continue
            if (!arm(nx, nz, outY, d)) continue
            seen.add(rk)
            queue.push({ prev: p, x: nx, z: nz, y: outY, entry: d, rampDir: d, depth: p.depth + 1 })
          }
        }
      }
    }
    if (!found) return false

    const chain: B[] = []
    for (let p: B | null = found.from; p; p = p.prev) chain.unshift(p)
    const first = chain[0].node!
    let prev = first
    let prevOut = 0
    for (let i = 1; i < chain.length; i++) {
      const b = chain[i]
      const d = b.entry
      const prevState = chain[i - 1]
      let entryH: number
      if (i === 1) {
        entryH = first.ports.has(d) ? first.ports.get(d)! : first.y + 0.5
      } else {
        entryH = prevState.y + 0.5
      }
      prev.ports.set(d, entryH)
      const outH = b.y + 0.5
      const base = y3(Math.min(entryH, outH) - 0.5)
      const added = this.addFlat(first, b.x, b.z, base)
      added.ports.set(opp(d), entryH)
      if (b.rampDir !== undefined) {
        added.kind = 'ramp'
        const up = outH > entryH ? d : opp(d)
        this.addedRamps.set(added, up)
      }
      added.ports.set(i + 1 < chain.length ? chain[i + 1].entry : found.dir, outH)
      prev = added
      prevOut = outH
    }
    if (chain.length === 1) first.ports.set(found.dir, found.h)
    void prevOut
    found.target.ports.set(opp(found.dir), found.h)
    return true
  }

  /** Snapshot routes before clearing building columns, so cut routes can be rebuilt. */
  originalRoutes(): DeckNode[][] {
    const seen = new Set<DeckNode>(), out: DeckNode[][] = []
    const g = this.graph()
    for (const n of this.nodes) {
      if (n.removed || seen.has(n)) continue
      const c = [n]; seen.add(n)
      for (let i = 0; i < c.length; i++) for (const m of g.get(c[i]) ?? []) {
        if (!seen.has(m)) { seen.add(m); c.push(m) }
      }
      out.push(c)
    }
    return out
  }

  /** Rebuild connections lost to reserved columns, using as many ramps as the height difference needs. */
  restoreOriginalRoutes(original: DeckNode[][]): void {
    for (const group of original) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const g = this.graph()
        const live = group.filter(n => !n.removed)
        if (!live.length) break
        const seen = new Set<DeckNode>()
        const parts: Set<DeckNode>[] = []
        for (const n of live) {
          if (seen.has(n)) continue
          const part = new Set<DeckNode>([n]), q = [n]
          seen.add(n)
          for (let i = 0; i < q.length; i++) for (const m of g.get(q[i]) ?? []) {
            if (!seen.has(m)) { seen.add(m); part.add(m); q.push(m) }
          }
          parts.push(part)
        }
        if (parts.length < 2) break
        const weight = (p: Set<DeckNode>) => p.size + 1000 * [...p].filter(n => n.kind === 'hut').length
        parts.sort((a, b) => weight(b) - weight(a))
        const main = parts[0]
        let built = false
        for (let i = 1; i < parts.length && !built; i++) {
          const part = parts[i]
          built = this.buildRampBridge(part, main)
          if (!built) built = this.buildRampBridge(main, part)
        }
        if (!built) break
      }
    }
  }

  private buildRampBridge(own: Set<DeckNode>, target: Set<DeckNode>): boolean {
    interface P {
      prev: P | null
      x: number; z: number; y: number
      dir: number
      base: number
      ramp: boolean
      node?: DeckNode
      depth: number
      cost: number
      score: number
    }
    const y3 = (v: number) => Math.round(v * 1000) / 1000
    const goals = [...target].filter(n => !n.removed && n.kind === 'flat')
    const starts = [...own].filter(n => !n.removed && n.kind === 'flat')
    if (!goals.length || !starts.length) return false
    const active = this.nodes.filter(n => !n.removed && (n.kind === 'flat' || n.kind === 'ramp'))
    const minY = Math.min(...active.map(n => n.y))
    const maxY = Math.max(...active.map(n => n.y))
    const bx = [...own, ...target].filter(n => !n.removed)
    const minX = Math.min(...bx.map(n => n.cx)) - 3 * CELL, maxX = Math.max(...bx.map(n => n.cx)) + 3 * CELL
    const minZ = Math.min(...bx.map(n => n.cz)) - 3 * CELL, maxZ = Math.max(...bx.map(n => n.cz)) + 3 * CELL

    // Distance field on each lattice makes the search head toward the nearest target.
    const heuristicCache = new Map<string, number>()
    const heuristic = (x: number, z: number, y: number) => {
      const k = key(x, z) + ',' + y3(y)
      let h = heuristicCache.get(k)
      if (h !== undefined) return h
      h = Infinity
      for (const n of goals) {
        const v = (Math.abs(n.cx - x) + Math.abs(n.cz - z)) / CELL + Math.abs(n.y - y) / STEP
        if (v < h) h = v
        if (h === 0) break
      }
      heuristicCache.set(k, h)
      return h
    }

    const heap: P[] = []
    const push = (p: P) => {
      heap.push(p)
      let i = heap.length - 1
      while (i > 0) {
        const a = (i - 1) >> 1
        if (heap[a].score <= p.score) break
        heap[i] = heap[a]; i = a
      }
      heap[i] = p
    }
    const pop = (): P => {
      const top = heap[0], last = heap.pop()!
      if (heap.length) {
        let i = 0
        while (true) {
          let c = i * 2 + 1
          if (c >= heap.length) break
          if (c + 1 < heap.length && heap[c + 1].score < heap[c].score) c++
          if (heap[c].score >= last.score) break
          heap[i] = heap[c]; i = c
        }
        heap[i] = last
      }
      return top
    }

    for (const n of starts) {
      // Starting from the playable route keeps new bridges in the level rather than the city.
      push({ prev: null, x: n.cx, z: n.cz, y: n.y, dir: -1, base: n.y, ramp: false, node: n,
        depth: 0, cost: n.city ? .4 : 0, score: heuristic(n.cx, n.cz, n.y) * 1.35 + (n.city ? .4 : 0) })
    }
    const best = new Map<string, number>()
    const freeCache = new Map<string, boolean>(), armCache = new Map<string, boolean>()
    const free = (x: number, z: number, y: number) => {
      const k = key(x, z) + ',' + y3(y)
      if (!freeCache.has(k)) freeCache.set(k, this.freeCell(x, z, y))
      return freeCache.get(k)!
    }
    const arm = (x: number, z: number, y: number, d: number) => {
      const k = key(x, z) + ',' + y3(y) + ',' + d
      if (!armCache.has(k)) armCache.set(k, this.armFree(x, z, y, d))
      return armCache.get(k)!
    }

    let found: { last: P; dir: number; target: DeckNode } | null = null
    let expanded = 0
    while (heap.length && expanded < 14000) {
      const p = pop()
      expanded++
      if (p.depth >= 24) continue
      for (let d = 0; d < 4; d++) {
        if (p.prev && d === opp(p.dir)) continue
        if (p.ramp && d !== p.dir) continue
        if (p.node && p.node.ports.has(d)) continue
        const nx = p.x + DX[d] * CELL, nz = p.z + DZ[d] * CELL
        if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue
        if (!arm(p.x, p.z, p.y, d)) continue
        const existing = this.at(nx, nz)
        const goal = existing.find(n => target.has(n) && this.heightOK(n, p.y) && !n.ports.has(opp(d)))
        if (goal && arm(nx, nz, p.y, opp(d))) {
          found = { last: p, dir: d, target: goal }
          break
        }
        for (const delta of [0, STEP, -STEP]) {
          const outY = y3(p.y + delta)
          if (outY < minY - .1 || outY > maxY + .1) continue
          const base = y3(Math.min(p.y, outY))
          if (delta) {
            // Allow a turn-free sequence of ramps, but don't weave repeatedly between heights.
            if (p.ramp && Math.sign(outY - p.y) !== Math.sign(p.y - (p.prev?.y ?? p.y))) continue
          }
          const state = key(nx, nz) + ',' + outY + ',' + (delta ? 'r' + d : 'f')
          const cost = p.cost + 1 + (delta ? .35 : 0) + (p.prev && d !== p.dir ? .08 : 0)
          if ((best.get(state) ?? Infinity) <= cost) continue
          if (!free(nx, nz, base)) continue
          if (delta) {
            if (!free(nx, nz, Math.max(p.y, outY))) continue
            if (!arm(nx, nz, outY, d)) continue
          }
          best.set(state, cost)
          push({ prev: p, x: nx, z: nz, y: outY, dir: d, base, ramp: delta !== 0,
            depth: p.depth + 1, cost, score: cost + 1.35 * heuristic(nx, nz, outY) })
        }
      }
      if (found) break
    }
    if (!found) return false
    const chain: P[] = []
    for (let p: P | null = found.last; p; p = p.prev) chain.unshift(p)
    const first = chain[0].node!
    const template = [...own].find(n => !n.removed && !n.city && n.kind === 'flat') ??
      [...target].find(n => !n.removed && !n.city && n.kind === 'flat') ?? first
    let prev = first
    for (let i = 1; i < chain.length; i++) {
      const b = chain[i], a = chain[i - 1]
      prev.ports.set(b.dir, a.y + .5)
      const added = this.addFlat(template, b.x, b.z, b.base)
      added.ports.set(opp(b.dir), a.y + .5)
      if (b.ramp) {
        added.kind = 'ramp'
        this.addedRamps.set(added, b.y > a.y ? b.dir : opp(b.dir))
      }
      prev = added
    }
    prev.ports.set(found.dir, found.last.y + .5)
    found.target.ports.set(opp(found.dir), found.last.y + .5)
    this.refreshColumns()
    return true
  }

  private addedRamps = new Map<DeckNode, number>()

  /** Repair specific open ends, or every open end in a freshly generated day. */
  repair(initial?: End[], huts?: Map<DeckNode, DeckNode>): void {
    const queue = initial ? initial.slice() : this.openEnds()
    for (const e of queue) {
      const { n, d } = e
      if (n.removed || !n.ports.has(d) || this.connected(n, d)) continue
      if (n.kind !== 'flat' && n.kind !== 'ramp') continue

      const hut = huts?.get(n)
      let own: Set<DeckNode> | null = null
      let target: Set<DeckNode> | null = null
      if (hut) {
        target = this.nearestHutComponent(n, hut)
        own = this.reachable(n)
      }
      const split = !!(own && target && hut && !own.has(hut))
      if (split && target) {
        if (this.route(n, d, target, 5)) continue
        const restored = this.restore?.get(n)
        let bridged = !!(hut && this.bridgeComponents(n, hut, d, false))
        if (!bridged && restored && restored()) continue
        if (!bridged && hut) bridged = this.bridgeComponents(n, hut, d, true)
        if (bridged) {
          if (!n.ports.has(d) || this.connected(n, d)) continue
          if (n.kind === 'flat' && n.ports.size >= 3 && !this.protectedArm(n, d)) {
            n.ports.delete(d)
            continue
          }
          if (this.prune(n, d, false)) continue
          if (this.route(n, d, null, 3)) continue
          // The disconnected component is now reconnected; remove remaining redundant access cautiously below.
        }
      }

      // A junction can drop an unnecessary branch without leaving another open end.
      if (n.kind === 'flat' && n.ports.size >= 3 && !this.protectedArm(n, d) && !split) {
        n.ports.delete(d)
        continue
      }

      // Extend or redirect a two-ended tile into nearby existing deck.
      if (this.route(n, d, null, 2)) continue

      if (this.prune(n, d, true)) continue

      if (n.kind === 'flat' && n.ports.size >= 3 && !this.protectedArm(n, d)) {
        n.ports.delete(d)
        continue
      }
      if (this.route(n, d, null, 6)) continue

      // Last resort for a protected leaf: redirect it if a longer path exists.
      if (split && this.route(n, d, null, 9)) continue
    }
  }

  /** Neighbour ports facing outward arms of a hut that are about to be removed. */
  facing(n: DeckNode, d: number): End[] {
    const [ex, ez] = this.edge(n, d)
    const out: End[] = []
    for (const m of this.links(n, d)) {
      const back = opp(d)
      if (!m.ports.has(back)) continue
      const [mx, mz] = this.edge(m, back)
      if (Math.abs(mx - ex) < 2 && Math.abs(mz - ez) < 2 && Math.abs(m.ports.get(back)! - n.ports.get(d)!) < 1.5) {
        out.push({ n: m, d: back })
      }
    }
    return out
  }

  hutConnections(group: 'bowl' | 'peak'): number {
    // Each bit identifies a quadrant and one of its two outward directions.
    let mask = 0
    for (const n of this.nodes) {
      if (n.removed || n.kind !== 'hut' || n.group !== group) continue
      for (const [bit, local] of [3, 2].entries()) {
        const d = mod(local + n.quadrant)
        if (!n.ports.has(d)) continue
        const real = this.links(n, d).some(m => m.kind === 'flat' || m.kind === 'ramp' || m.kind === 'transition' || m.kind === 'tower') || this.platform(n, d)
        if (real) mask |= 1 << (n.quadrant * 2 + bit)
      }
    }
    return mask
  }

  private mossOn(src: string, row: number[], city: boolean, m: number[]): readonly number[] | null {
    const o = city ? 1 : 0
    const x = row[o + 1], y = row[o + 2], z = row[o + 3], r = mod(Math.round(row[o + 4] / 90)), s = row[o + 5]
    const l = rot((m[1] - x) / s, (m[3] - z) / s, -r)
    const ly = (m[2] - y) / s
    const normal = rot(Math.sin(m[4] * Math.PI / 180), Math.cos(m[4] * Math.PI / 180), -r)
    for (const e of MOSS_EDGES[src] ?? []) {
      if (Math.abs(e[4] - ly) > 0.02) continue
      if (e[5] * normal[0] + e[6] * normal[1] < 0.98) continue
      const dx = e[2] - e[0], dz = e[3] - e[1], ll = dx * dx + dz * dz
      if (ll < 1e-8) continue
      const t = ((l[0] - e[0]) * dx + (l[1] - e[1]) * dz) / ll
      if (t < -0.01 || t > 1.01) continue
      if (Math.hypot(l[0] - (e[0] + dx * t), l[1] - (e[1] + dz * t)) < 0.06) return e
    }
    return null
  }

  write(): PrebuiltDay {
    const changed = this.nodes.filter(n => this.changedTowers.has(n) || this.capped.has(n) || n.added || n.removed ||
      n.ports.size !== n.initialPorts.size || [...n.ports.keys()].some(d => !n.initialPorts.has(d)) ||
      (n.kind === 'hut' && this.hutChanged.has(n)))
    if (!changed.length) return this.day

    const result: PrebuiltDay = {
      ...this.day, lt: [], cb: [], ms: this.day.ms.slice(), lapT: this.day.lapT.slice(),
    }
    const lap: number[][] = []
    for (let i = 0; i < this.day.lapT.length; i += 6) lap.push(this.day.lapT.slice(i, i + 6))
    this.originalLap = lap.map(l => l.slice())
    const lapRemoved = new Set<number>()
    const lapCenter = (l: number[]): [number, number] => [
      l[2] * CELL + MAZE_ORIGIN + CELL / 2 + ((l[5] & 1) ? CELL / 2 : 0),
      l[3] * CELL + MAZE_ORIGIN + CELL / 2 + ((l[5] & 1) ? CELL / 2 : 0),
    ]
    const mossChanges: Array<{ n: DeckNode; oldSrc: string }> = []

    const setFlat = (n: DeckNode, type: TileType, r: number) => {
      const o = n.city ? 1 : 0
      const src = TILE + (type === 'end' ? 'cap' : type) + '.glb'
      const c = rot(16, 16, r)
      n.src = src
      n.row[o] = this.intern(src)
      n.row[o + 1] = Math.round((n.cx - c[0] * 2) * 1000) / 1000
      n.row[o + 3] = Math.round((n.cz - c[1] * 2) * 1000) / 1000
      n.row[o + 4] = r * 90
      n.row[9] = this.boxIndex(src, n.y, 2)
    }

    const addedLevel: number[][] = []
    const addedCity: number[][] = []
    for (const n of changed) {
      if (n.kind === 'tower' && this.changedTowers.has(n)) {
        const a = n.ports.has(mod(3 + n.quadrant)), b = n.ports.has(mod(2 + n.quadrant))
        const v = a && b ? 'cross' : a ? 'fork-a' : b ? 'fork-b' : 'turn'
        const r = mod(n.quadrant + ALIGN[v])
        const o = n.city ? 1 : 0
        const c = rot(HC[v][0], HC[v][1], r)
        n.src = 'assets/models/infill/tower05-' + v + towerVariantSuffix(n.src) + '.glb'
        n.row[o] = this.intern(n.src)
        n.row[o + 1] = n.hutX - c[0] * n.row[o + 5]
        n.row[o + 3] = n.hutZ - c[1] * n.row[o + 5]
        n.row[o + 4] = r * 90
        this.updateLap(lap, lapCenter, n, v === 'turn' ? 'turn' : v === 'cross' ? 'cross' : 'fork', r, lapRemoved)
      } else if (n.kind === 'hut') {
        const a = n.ports.has(mod(3 + n.quadrant)), b = n.ports.has(mod(2 + n.quadrant))
        const v = a && b ? 'cross' : a ? 'fork-a' : b ? 'fork-b' : 'turn'
        this.setHut(n, v, n.quadrant)
        const sh = v === 'turn' ? 'turn' : v === 'cross' ? 'cross' : 'fork'
        const r = mod(n.quadrant + ALIGN[v])
        this.updateLap(lap, lapCenter, n, sh, r, lapRemoved)
      } else if (!n.removed) {
        const sh = this.addedRamps.has(n)
          ? { type: 'ramp' as TileType, r: this.addedRamps.get(n)! }
          : shape(n.ports.keys())
        if (!sh) throw new Error('Invalid deck tile shape at ' + n.cx + ',' + n.cz)
        if (this.addedRamps.has(n) && !n.city) result.rc++
        setFlat(n, sh.type, sh.r)
        n.row[n.city ? 3 : 2] = n.y
        if (n.added) {
          let lat = 0, gx = 0, gz = 0
          for (const l of [0, 1]) {
            const x = (n.cx - MAZE_ORIGIN - CELL / 2 - (l ? CELL / 2 : 0)) / CELL
            const z = (n.cz - MAZE_ORIGIN - CELL / 2 - (l ? CELL / 2 : 0)) / CELL
            if (Math.abs(x - Math.round(x)) < 0.01 && Math.abs(z - Math.round(z)) < 0.01) {
              lat = l; gx = Math.round(x); gz = Math.round(z); break
            }
          }
          const l = [this.intern(sh.type), sh.r, gx, gz, n.y, lat]
          ;(n.city ? addedCity : addedLevel).push(l)
        } else {
          if (this.formerRamps.has(n)) {
            const before = n.original[(n.city ? 3 : 2)]
            for (let i = 0; i < lap.length; i++) {
              if (lapRemoved.has(i)) continue
              const c0 = lapCenter(this.originalLap[i])
              if (Math.abs(c0[0] - n.cx) < 2 && Math.abs(c0[1] - n.cz) < 2 &&
                  Math.abs(this.originalLap[i][4] - before) < .15) {
                lap[i][0] = this.intern(sh.type)
                lap[i][1] = sh.r
                lap[i][4] = n.y
                break
              }
            }
          } else this.updateLap(lap, lapCenter, n, sh.type, sh.r, lapRemoved)
        }
      } else {
        this.updateLap(lap, lapCenter, n, 'turn', 0, lapRemoved)
        if (n.kind === 'ramp') result.rc = Math.max(0, result.rc - 1)
      }
      if (!n.added) mossChanges.push({ n, oldSrc: this.strings[n.original[n.city ? 1 : 0]] })
    }

    // Preserve rows that are not decks, and preserve the order of existing rows.
    for (const city of [false, true]) {
      const original = city ? this.day.cb : this.day.lt
      const out = city ? result.cb : result.lt
      const lookup = new Map<string, DeckNode[]>()
      for (const n of this.nodes) {
        if (n.city !== city || n.added) continue
        const k = n.original.join(',')
        const list = lookup.get(k)
        if (list) list.push(n); else lookup.set(k, [n])
      }
      for (let i = 0; i < original.length; i += 10) {
        const row = original.slice(i, i + 10)
        const list = (!city || row[0] === CB_KIND_TILE) ? lookup.get(row.join(',')) : undefined
        const n = list?.shift()
        if (!n) out.push(...row)
        else if (!n.removed) out.push(...n.row)
      }
      for (const n of this.nodes) if (n.city === city && n.added && !n.removed) out.push(...n.row)
    }

    const levelLap = lap.slice(0, this.day.tc).filter((_, i) => !lapRemoved.has(i))
    const cityLap = lap.slice(this.day.tc).filter((_, i) => !lapRemoved.has(i + this.day.tc))
    result.lt = result.lt.flat()
    result.cb = result.cb.flat()
    result.tc = levelLap.length + addedLevel.length
    result.lapT = [...levelLap, ...addedLevel, ...cityLap, ...addedCity].flat()

    const ms: number[] = []
    for (let i = 0; i < result.ms.length; i += 9) {
      const m = result.ms.slice(i, i + 9)
      let keep = true
      for (const ch of mossChanges) {
        const n = ch.n
        if (Math.abs(m[1] - n.cx) > 80 || Math.abs(m[3] - n.cz) > 80) continue
        const old = this.mossOn(ch.oldSrc, n.original, n.city, m)
        if (!old) continue
        if (n.removed) { keep = false; break }
        const next = this.mossOn(n.src, n.row, n.city, m)
        if (!next) { keep = false; break }
        if (next[7] < old[7]) {
          const hang = MOSS_HANG[this.strings[m[0]]] ?? 0
          if (hang > 0) {
            const max = Math.max(0, next[7] * 2 - 0.2) / hang
            if (m[6] > max) {
              if (max < 0.45) keep = false
              else m[6] = max
            }
          }
        }
        break
      }
      if (keep) ms.push(...m)
    }
    result.ms = ms

    // Remove decorative pier extensions belonging to deleted tiles.
    if (this.day.pr.length) {
      result.pr = []
      for (let i = 0; i < this.day.pr.length; i += 9) {
        const p = this.day.pr.slice(i, i + 9)
        const deleted = this.nodes.some(n => n.removed && Math.abs(n.cx - p[0]) < 0.1 && Math.abs(n.cz - p[2]) < 0.1)
        if (!deleted) result.pr.push(...p)
      }
    }
    return result
  }

  private updateLap(
    lap: number[][], center: (l: number[]) => [number, number], n: DeckNode,
    type: string, r: number, removed: Set<number>,
  ): void {
    // Original centre: rotating an entire hut changes its quarter centre.
    // A rotated building retains the same four physical quarter positions.
    // Update the gameplay record at the world position occupied by this quarter.
    const oldX = n.cx, oldZ = n.cz
    for (let i = 0; i < lap.length; i++) {
      const l = lap[i]
      const original = this.originalLap[i]
      if (removed.has(i) || Math.abs(original[4] - n.y) > 0.15) continue
      const c = center(original)
      if (Math.abs(c[0] - oldX) > 2 || Math.abs(c[1] - oldZ) > 2) continue
      if (n.removed) { removed.add(i); return }
      l[0] = this.intern(type)
      l[1] = r
      if (Math.abs(n.cx - oldX) > 0.1 || Math.abs(n.cz - oldZ) > 0.1) {
        const lat = l[5] & 1
        l[2] = Math.round((n.cx - MAZE_ORIGIN - CELL / 2 - (lat ? CELL / 2 : 0)) / CELL)
        l[3] = Math.round((n.cz - MAZE_ORIGIN - CELL / 2 - (lat ? CELL / 2 : 0)) / CELL)
      }
      return
    }
  }

  private originalLap: number[][] = []
  private hutChanged = new Set<DeckNode>()
  private originalCenter = new Map<DeckNode, [number, number]>()

  /** Reorient a whole hut around its centre, preserving each quarter's position within the building. */
  rotateHut(group: 'bowl' | 'peak', rotation: number): void {
    if (!mod(rotation)) return
    const nodes = this.nodes.filter(n => !n.removed && n.kind === 'hut' && n.group === group)
    for (const n of nodes) {
      const bucket = this.spatial.get(Math.floor(n.cx / 128) * 10000 + Math.floor(n.cz / 128))!
      bucket.splice(bucket.indexOf(n), 1)
      this.cells.get(key(n.cx, n.cz))!.splice(this.cells.get(key(n.cx, n.cz))!.indexOf(n), 1)
      this.originalCenter.set(n, [n.cx, n.cz])
    }
    const vports = nodes.map(n => ({ n, dirs: [...n.ports.keys()].map(d => mod(d - n.quadrant)) }))
    for (const { n, dirs } of vports) {
      n.quadrant = mod(n.quadrant + rotation)
      const off = rot(-32, -32, n.quadrant)
      n.cx = n.hutX + off[0]; n.cz = n.hutZ + off[1]
      n.ports = new Map(dirs.map(d => [mod(d + n.quadrant), n.y + 0.5]))
      this.hutChanged.add(n)
      this.indexNode(n)
      const k = key(n.cx, n.cz)
      const list = this.cells.get(k)
      if (list) list.push(n); else this.cells.set(k, [n])
    }
  }

  /** Set the final connections of a hut after choosing its orientation. */
  setHutConnections(group: 'bowl' | 'peak', mask: number): End[] {
    const ends: End[] = []
    for (const n of this.nodes) {
      if (n.removed || n.kind !== 'hut' || n.group !== group) continue
      for (const [bit, local] of [3, 2].entries()) {
        const d = mod(local + n.quadrant)
        const want = !!(mask & (1 << (n.quadrant * 2 + bit)))
        if (!want && n.ports.has(d)) n.ports.delete(d)
        else if (want && !n.ports.has(d)) {
          n.ports.set(d, n.y + 0.5)
        }
      }
    }
    return ends
  }

  private setHut(n: DeckNode, v: string, q: number): void {
    const o = n.city ? 1 : 0
    const trimmed = n.src.includes('-groundtrim')
    const src = 'assets/models/infill/orb-hut-' + n.group + '-' + v + (trimmed ? '-groundtrim' : '') + '.glb'
    const r = mod(q + ALIGN[v])
    const c = rot(HC[v][0], HC[v][1], r)
    n.src = src
    n.row[o] = this.intern(src)
    n.row[o + 1] = n.hutX - c[0] * n.row[o + 5]
    n.row[o + 3] = n.hutZ - c[1] * n.row[o + 5]
    n.row[o + 4] = r * 90
  }

  private restore = new Map<DeckNode, () => boolean>()

  prepareHut(group: 'bowl' | 'peak', mask: number, rotation: number): End[] {
    const own = this.nodes.filter(n => !n.removed && n.kind === 'hut' && n.group === group)
    if (own.length !== 4) return []
    const before: End[] = []
    for (const n of own) for (const d of n.ports.keys()) before.push(...this.facing(n, d))
    this.rotateHut(group, rotation)
    this.setHutConnections(group, mask)
    return before.filter(f => !this.connected(f.n, f.d))
  }

  private hutArm(group: 'bowl' | 'peak', worldDir: number, tangent: number): { n: DeckNode; d: number } | null {
    for (const n of this.nodes) {
      if (n.removed || n.kind !== 'hut' || n.group !== group) continue
      for (const local of [3, 2]) {
        const d = mod(local + n.quadrant)
        if (d !== worldDir) continue
        const lateral = DX[d] ? n.cz - n.hutZ : n.cx - n.hutX
        if (Math.sign(lateral) === tangent) return { n, d }
      }
    }
    return null
  }

  /** Restore a critical arm only when both ends can meet a real neighbouring deck. */
  private restoreArm(
    end: End, group: 'bowl' | 'peak', other: DeckNetwork, rotation: number,
  ): boolean {
    const dir = opp(end.d)
    const mine = this.nodes.find(n => n.kind === 'hut' && n.group === group)
    if (!mine) return false
    const edgeX = end.n.cx + DX[end.d] * CELL / 2
    const edgeZ = end.n.cz + DZ[end.d] * CELL / 2
    const lateral = DX[dir] ? edgeZ - mine.hutZ : edgeX - mine.hutX
    const arm = this.hutArm(group, dir, Math.sign(lateral))
    if (!arm) return false

    const otherGroup = group === 'bowl' ? 'peak' : 'bowl'
    const r = group === 'bowl' ? rotation : mod(-rotation)
    const vx = DX[dir] * 2 + (DX[dir] ? 0 : Math.sign(lateral))
    const vz = DZ[dir] * 2 + (DZ[dir] ? 0 : Math.sign(lateral))
    const ov = rot(vx, vz, r)
    const od = mod(dir + r)
    const ot = Math.sign(DX[od] ? ov[1] : ov[0])
    const oa = other.hutArm(otherGroup, od, ot)
    if (!oa) return false
    if (arm.n.ports.has(arm.d) || oa.n.ports.has(oa.d)) return false

    arm.n.ports.set(arm.d, arm.n.y + 0.5)
    if (!this.connected(end.n, end.d)) {
      arm.n.ports.delete(arm.d)
      return false
    }
    oa.n.ports.set(oa.d, oa.n.y + 0.5)
    if (other.connected(oa.n, oa.d)) {
      // Do not accidentally join an unexpected surface.
      oa.n.ports.delete(oa.d)
      arm.n.ports.delete(arm.d)
      return false
    }
    const ok = other.bridgeComponents(oa.n, oa.n, oa.d, false, true) ||
      other.bridgeComponents(oa.n, oa.n, oa.d, true, true)
    if (ok) return true
    oa.n.ports.delete(oa.d)
    arm.n.ports.delete(arm.d)
    return false
  }

  finishHut(group: 'bowl' | 'peak', ends: End[], other?: DeckNetwork, rotation = 0): void {
    const own = this.nodes.filter(n => !n.removed && n.kind === 'hut' && n.group === group)
    const huts = new Map<DeckNode, DeckNode>()
    this.restore.clear()
    for (const f of ends) {
      huts.set(f.n, own[0])
      if (other && other !== this) this.restore.set(f.n, () => this.restoreArm(f, group, other, rotation))
    }
    if (ends.length) this.repair(ends, huts)
    this.restore.clear()
  }

  applyHut(group: 'bowl' | 'peak', originalMask: number, mask: number, rotation: number): void {
    const ends = this.prepareHut(group, mask, rotation)
    this.finishHut(group, ends)
  }
}

function mapOriginalRoutes(net: DeckNetwork, original: DeckNode[][]): DeckNode[][] {
  return original.map(group => {
    const out: DeckNode[] = []
    for (const old of group) {
      if (old.removed) continue
      const current = net.at(old.cx, old.cz).find(n => Math.abs(n.y - old.y) < .2)
      if (current && !out.includes(current)) out.push(current)
    }
    return out
  })
}

export function restoreSerializedRoutes(net: DeckNetwork, original: DeckNode[][]): void {
  net.restoreOriginalRoutes(mapOriginalRoutes(net, original))
}

export function cleanPrebuiltDeckEnds(
  day: PrebuiltDay,
  strings: string[],
  boxes: number[][],
  interner: DeckNetwork['interner'] = null,
): PrebuiltDay {
  // Clear architecture first so removed walls do not obstruct the replacement deck routes.
  const cleared = clearBuildingArchitecture(day, strings)
  let net = new DeckNetwork(cleared, strings, boxes)
  net.interner = interner
  const original = net.originalRoutes()
  net.clearBuildingDecks()
  net.repair()
  net.capOpenEnds()
  // Serialize first so newly created routes can participate in the replacement bridges.
  let result = net.write()
  net = new DeckNetwork(result, strings, boxes)
  net.interner = interner

  const mapped = mapOriginalRoutes(net, original)
  net.restoreOriginalRoutes(mapped)
  net.capOpenEnds()
  result = net.write()
  return clearBuildingArchitecture(result, strings)
}
