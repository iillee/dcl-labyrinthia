/**
 * layout.ts - the seed maze in use (design/seed-maze.md). Pure data and maths, no engine.
 *
 * The seeds are the upper parts of finished daily levels, picked by scripts/make-seed-mazes.ts into
 * src/data/seedMazes.json. A gate sits on a plain tile that is at the same spot and height in both of its seeds, so going
 * through it swaps the world and leaves the player where they stand.
 */
import { CONFIG } from '../config'
import data from '../data/seedMazes.json'
import { buildingFromPiece } from '../level/buildingCentre'
import type { Placed } from '../level/generator'
import { PORTAL_PEDESTAL_TOP } from '../level/bowlPortalState'
import { steps } from '../level/expedition'
import { readTiles } from './tileRows'

export type SeedId = 1 | 2 | 3 | 4
export const SEED_IDS: readonly SeedId[] = [1, 2, 3, 4]
type Spot = [number, number, number]

export interface SeedMazeTable {
  strings: string[]
  /** Invisible collider boxes under a tile, as in prebuiltLevels.json. */
  boxSets: number[][]
  mazes: {
    /** Daily seeds the four levels come from. */
    days: number[]
    spawn: Spot
    /** Water height at the start and after each orb. It is the same in all seeds. */
    waters: number[]
    light: Spot
    /** Orbs in the order they are needed: [seed, x, y, z]. */
    orbs: number[][]
    /** The middle of each orb's bowl, at rim height. All are in S1. */
    bowls: Spot[]
    gates: { id: string; at: Spot }[]
    /** parts: rows of 8 [src, x, y, z, yaw, scale, solid, boxSet]. floors: deck centres of the flat tiles.
     *  pools: cistern water, rows of 5 [x, z, sizeX, sizeZ, y]. plants: rows of 8 [model, x, y, z, yaw, sx, sy, sz].
     *  tiles: see tileRows.ts. flies: open water for dragonflies, [x, z]. lifts: updraft towers, rows of 4 [x, z, deck, height]. */
    seeds: { parts: number[]; floors: number[]; pools: number[]; plants: number[]; tiles: number[]; flies: number[]; lifts: number[] }[]
  }[]
}
export const MAZE_COUNT = data.mazes.length
const maze = data.mazes[(((Math.round(CONFIG.seedMaze.maze) - 1) % MAZE_COUNT) + MAZE_COUNT) % MAZE_COUNT]

export const SPAWN = { x: maze.spawn[0], y: maze.spawn[1], z: maze.spawn[2] }
/** The exit in S1: a white d20 with a white beacon, on a podium like the gates. y = top of the roof the podium stands on. Under water until the last orb is in its bowl. */
export const LIGHT = { x: maze.light[0], y: maze.light[1], z: maze.light[2] }
export function touchesLight(x: number, y: number, z: number): boolean { return Math.hypot(x - LIGHT.x, z - LIGHT.z) < 2 && y > LIGHT.y && y < LIGHT.y + PAD_TOP + 4 }
export const ORBS = maze.orbs.map(([seed, x, y, z]) => ({ seed: seed as SeedId, x, y, z }))
export const BOWLS = maze.bowls.map(([x, y, z]) => ({ x, y, z }))
export const BOWL_SEED: SeedId = 1
export const BOWL_SRC = CONFIG.pinkzone.magentaTileSrc
/** In the bowl or on its rim. The bowl is 12 m in radius and 1.6 m deep. */
export function overBowl(i: number, x: number, y: number, z: number): boolean { return Math.hypot(x - BOWLS[i].x, z - BOWLS[i].z) < 13 && Math.abs(y - BOWLS[i].y) < 3 }
export const WATERS = maze.waters
/** Feet below this = fell off: back to the last safe deck. 15 m under the seed's lowest deck. Until the last drop of the water a fall ends in it. */
export function fallY(seed: SeedId): number { return Math.min(...maze.seeds[seed - 1].floors.filter((_, i) => i % 3 === 1)) - 15 }

export interface Gate { id: string; seeds: readonly [SeedId, SeedId]; x: number; y: number; z: number }
/** y = top of the roof the gate's podium stands on. */
export const GATES: readonly Gate[] = maze.gates.map(g => {
  const [a, b] = g.id.split('-').map(Number) as SeedId[]
  return { id: g.id, seeds: [a, b] as const, x: g.at[0], y: g.at[1], z: g.at[2] }
})
export function otherSeed(g: Gate, from: SeedId): SeedId { return g.seeds[0] === from ? g.seeds[1] : g.seeds[0] }

export interface Part { src: string; x: number; y: number; z: number; yaw: number; scale: number; solid: boolean; boxes: number[] }
/** Every model of a seed: tiles, towers, walls, roofs. */
export function partsFor(seed: SeedId): Part[] {
  const p = maze.seeds[seed - 1].parts, out: Part[] = []
  for (let i = 0; i < p.length; i += 8) out.push({ src: data.strings[p[i]], x: p[i + 1], y: p[i + 2], z: p[i + 3], yaw: p[i + 4], scale: p[i + 5], solid: p[i + 6] === 1, boxes: p[i + 7] < 0 ? [] : data.boxSets[p[i + 7]] })
  return out
}
const WALL = 'assets/models/archinfill/arch-infill.glb'
/** Model metres that the short walls of scripts/cut-walls.cjs keep below their origin. */
export const WALL_CUTS: readonly number[] = [12, 32, 54, 80, 100]
/** The sea is solid 3.1 m under its surface (LAYERED_WATER in client/water.ts), so nothing below this is ever seen or touched. */
export const NEVER_SEEN_Y = Math.min(...WATERS) - 6
/** The shortest copy of a carved wall that still reaches below the lowest sea. Other models stay as they are. */
export function wallSrc(p: Part): string {
  if (p.src !== WALL) return p.src
  const cut = WALL_CUTS.find(c => p.y - c * p.scale < NEVER_SEEN_Y)
  return cut === undefined ? WALL : WALL.replace('.glb', '-cut' + cut + '.glb')
}
export interface Pool { x: number; z: number; sx: number; sz: number; y: number }
/** Cistern water of a seed; its walls are among the parts. */
export function poolsFor(seed: SeedId): Pool[] {
  const p = maze.seeds[seed - 1].pools, out: Pool[] = []
  for (let i = 0; i < p.length; i += 5) out.push({ x: p[i], z: p[i + 1], sx: p[i + 2], sz: p[i + 3], y: p[i + 4] })
  return out
}
export interface Lift { x: number; z: number; deck: number; height: number; small: boolean }
/** From a hut's deck to its roof, in every hut model. */
const HUT_ROOF = 58.8
/** The huts among these parts. */
export function hutLifts(p: readonly number[]): Lift[] {
  const out: Lift[] = []
  for (let i = 0; i < p.length; i += 8) {
    const src = data.strings[p[i]], b = src.includes('/orb-hut-') ? buildingFromPiece(src, p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]) : null
    if (b && !out.some(o => Math.hypot(o.x - b.x, o.z - b.z) < 1 && Math.abs(o.deck - b.y - 0.5) < 1)) out.push({ x: b.x, z: b.z, deck: b.y + 0.5, height: HUT_ROOF, small: true })
  }
  return out
}
/** The updrafts of a seed, in every tower and every hut (Luke): middle of the hole, deck top, height above it. */
export function liftsFor(seed: SeedId): Lift[] {
  const p = maze.seeds[seed - 1].lifts
  return [...Array.from({ length: p.length / 4 }, (_, i) => ({ x: p[i * 4], z: p[i * 4 + 1], deck: p[i * 4 + 2], height: p[i * 4 + 3], small: false })), ...hutLifts(maze.seeds[seed - 1].parts)]
}
export const tilesFor = (seed: SeedId): Placed[] => readTiles(maze.seeds[seed - 1].tiles)
export const fliesFor = (seed: SeedId): number[] => maze.seeds[seed - 1].flies
export interface Plant { model: string; x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number }
/** Hanging plants. */
export function plantsFor(seed: SeedId): Plant[] {
  const p = maze.seeds[seed - 1].plants, out: Plant[] = []
  for (let i = 0; i < p.length; i += 8) out.push({ model: data.strings[p[i]], x: p[i + 1], y: p[i + 2], z: p[i + 3], yaw: p[i + 4], sx: p[i + 5], sy: p[i + 6], sz: p[i + 7] })
  return out
}
/** Centre of the flat tile under a player who stands at this point, if any. */
export function floorUnder(seed: SeedId, x: number, y: number, z: number): { x: number; y: number; z: number } | null {
  const f = maze.seeds[seed - 1].floors
  for (let i = 0; i < f.length; i += 3) if (Math.abs(y - f[i + 1]) < 0.3 && Math.abs(x - f[i]) < 30 && Math.abs(z - f[i + 2]) < 30) return { x: f[i], y: f[i + 1], z: f[i + 2] }
  return null
}

/** Centre of the nearest dry flat tile below a point, for an orb that fell in the water. */
export function deckBelow(seed: SeedId, x: number, y: number, z: number, water: number): { x: number; y: number; z: number } | null {
  const f = maze.seeds[seed - 1].floors
  let best: { x: number; y: number; z: number } | null = null
  for (let i = 0; i < f.length; i += 3) if (f[i + 1] <= y && f[i + 1] > water + 0.1 && Math.abs(x - f[i]) < 32 && Math.abs(z - f[i + 2]) < 32 && (!best || f[i + 1] > best.y)) best = { x: f[i], y: f[i + 1], z: f[i + 2] }
  return best
}

// Gate shape and jump trigger: the daily game's d20 podium, three low steps an avatar can walk up.
export const PAD_STEPS = steps
export const PAD_TOP = PORTAL_PEDESTAL_TOP
export const D20_HOVER = 2.9
/** In the air, close to the d20. Wide enough that a run or a dash across the podium counts (Luke: it felt hard to trigger). */
export const GATE_REACH = 2.6
export function jumpsIntoGate(dx: number, dz: number, rise: number): boolean {
  return Math.hypot(dx, dz) < GATE_REACH && rise >= 0.4 && rise < D20_HOVER + 1.5
}
/** The same anywhere on the way from the last frame to this one (x, z, rise relative to the podium). */
export function passesGate(a: readonly number[], b: readonly number[]): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.5))
  for (let i = 1; i <= n; i++) if (jumpsIntoGate(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n)) return true
  return false
}
/** Landed again, or moved away: the gate may fire again. */
export function clearOfGate(dx: number, dz: number, rise: number): boolean {
  return Math.hypot(dx, dz) > GATE_REACH + 0.6 || rise < 0.25
}
