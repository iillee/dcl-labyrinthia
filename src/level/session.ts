/**
 * session.ts — drives the level: seed → time-sliced generation → build → put the player on the spawn tile.
 *
 * - The level builds from CONFIG.seed immediately, with no server or network round-trip. If the synced
 *   SeedHolder is non-zero (someone pressed a seed button, or you joined after they did) that seed wins.
 * - Generation runs in slices (config.genBudgetMs per frame) so big grids do not freeze the scene.
 * - Falling more than config.fallRescue below the deck you last stood on (or below the lowest level) puts you back
 *   on the nearest tile centre at that deck's height; with no deck remembered, on the spawn tile.
 * Client-only module (uses ~system/RestrictedActions); index.ts loads it with a dynamic import.
 */
import { engine, Transform, inputSystem, InputAction, PointerEventType } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isOverviewActive } from '../client/overviewCamera'
import { movePlayerTo } from '~system/RestrictedActions'
import { getWadeSeconds, resetWade } from '../client/water'
import { setLilypadLevel } from '../client/lilypads'
import { syncEntity } from '@dcl/sdk/network'
import { CONFIG } from '../config'
import { SeedHolder, seedHolder } from './components'
import { GenJob, applyPlacedTiles, startGenJob, GRID_W, MIN_Y, BASE_Y, STEP, CELL, MAZE_ORIGIN, Placed, TILE_SCALE } from './generator'
import { buildLevel, installHoldFloor, isSpawnFloorReady, spawnPoint } from './render'
import { info, randomSeed } from './state'
import { startTierJob, TierJob } from './shift'
import type { GenResult } from './generator'

let job: GenJob | null = null
let tierJob: TierJob | null = null
let pendingMain: GenResult | null = null
let jobStarted = 0
let wantTeleport = false
let teleportTimer = 0
let lastRespawn = 0
let levelTiles: Placed[] = []
let sampleT = 0, prevY = 0
let stable: { x: number; y: number; z: number } | null = null

/** Deck height at a tile's centre (on its pier, always solid). */
const deckAt = (p: Placed) => p.y + 0.25 * TILE_SCALE + (p.type === 'ramp' ? STEP / 2 : 0)
/** Nearest tile centre to (x, z) whose deck is within 6 m of y (any deck if none), feet 1.5 m above it. */
function nearestDeck(x: number, y: number, z: number): { x: number; y: number; z: number } | null {
  let best: { x: number; y: number; z: number } | null = null, bestD = 1e18
  for (const pass of [6, 1e9]) {
    for (const p of levelTiles) {
      const dy = Math.abs(deckAt(p) - y)
      if (dy > pass) continue
      const cx = p.x * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0), cz = p.z * CELL + CELL / 2 + MAZE_ORIGIN + (p.lat ? CELL / 2 : 0)
      const d = (cx - x) ** 2 + (cz - z) ** 2 + dy * dy
      if (d < bestD) { bestD = d; best = { x: cx, y: deckAt(p) + 1.5, z: cz } }
    }
    if (best) return best
  }
  return best
}

function teleportToSpawn(): void {
  const s = spawnPoint()
  void movePlayerTo({
    newRelativePosition: Vector3.create(s.x, s.y, s.z),
    cameraTarget: Vector3.create(GRID_W * 16, s.y, GRID_W * 16),
  })
}

export function setupLevel(): void {
  console.log(`[Labyrinthia] client start, config seed ${CONFIG.seed}`)
  installHoldFloor()
  // Optional cross-client seed sync. Must never stop the local level from building.
  try {
    syncEntity(seedHolder, [SeedHolder.componentId], 3000)
  } catch (e) {
    console.error('[Labyrinthia] seed sync unavailable, running local-only:', e)
  }

  engine.addSystem((dt: number) => {
    // Key 1 = random new seed (E is the Dash now). While the overview camera is open, 1 / 2 / 3 are its zoom / rotate keys instead.
    if (!isOverviewActive() && inputSystem.isTriggered(InputAction.IA_ACTION_3, PointerEventType.PET_DOWN)) randomSeed()

    // Synced seed if set, otherwise the config seed (built right away, no waiting for the server).
    const synced = SeedHolder.get(seedHolder).seed
    const want = synced !== 0 ? synced : CONFIG.seed
    if (want !== info.requestedSeed) {
      info.requestedSeed = want
      info.status = 'generating'
      job = startGenJob(want)
      tierJob = null
      pendingMain = null
      jobStarted = Date.now()
    }

    if (job) {
      const res = job.step(CONFIG.genBudgetMs)
      if (job.dead) {
        job = null
        info.status = 'failed'
      } else if (res) {
        job = null
        if (res.winning === null) {
          info.status = 'failed'
          info.winningSeed = 0
          console.log(`[Level] no valid level from seed ${res.startSeed} (${res.slices} slices, ${res.ms} ms)`)
        } else {
          // main grid done → stack the upper tiers, also time-sliced
          pendingMain = res
          tierJob = startTierJob(res.tiles, res.winning)
        }
      }
    }

    if (tierJob && pendingMain) {
      const sh = tierJob.step(CONFIG.genBudgetMs)
      if (sh) {
        const res = pendingMain
        const shiftMs = tierJob.ms, tierSlices = tierJob.slices
        tierJob = null; pendingMain = null
        {
          applyPlacedTiles(sh.main, res.fallback)
          buildLevel(sh.tiles)
          levelTiles = sh.tiles
          setLilypadLevel(sh.tiles, res.winning ?? res.startSeed)
          stable = null
          const st = sh.stats
          const perTier = st.tiers.map(t => `T${t.tier} ${t.lattice === 'main' ? 'M' : 'S'}:${t.tiles}${t.tier ? `/${t.loops}L/${t.transA + t.transAMirror + t.transB}tr` : ''}`).join(' · ')
          info.shift = { on: CONFIG.shift.enabled, tiles: sh.tiles.length, ramps: st.ramps, under: st.under, a: st.transA, am: st.transAMirror, b: st.transB, ms: shiftMs, note: st.reason, tiers: st.tiersBuilt, perTier }
          console.log(`[Tiers] ${st.tiersBuilt}/${CONFIG.levels.count} tiers: ${perTier} · ${st.under} crossings · ${shiftMs} ms over ${tierSlices} slices${st.reason ? ' · ' + st.reason : ''}`)
          const lv: [number, number, number] = [0, 0, 0]
          for (const p of sh.main) {
            if (p.type === 'ramp') continue
            const l = Math.round((p.y - BASE_Y) / STEP)
            if (l >= -1 && l <= 1) lv[l + 1]++
          }
          Object.assign(info, {
            status: 'built', winningSeed: res.winning, tiles: res.tiles.length, ramps: res.tiles.filter(p => p.type === 'ramp').length,
            fallback: res.fallback, genMs: res.ms, slices: res.slices, levels: lv, totalMs: Date.now() - jobStarted,
          })
          console.log(`[Level] seed ${res.startSeed} → ${res.winning}: ${res.tiles.length} tiles, gen ${res.ms} ms over ${res.slices} slices`)
          wantTeleport = true
          teleportTimer = 0
        }
      }
    }

    // Put the player on the new spawn tile once its collider is in (or after a 6 s cap).
    if (wantTeleport) {
      teleportTimer += dt
      if (isSpawnFloorReady() || teleportTimer > 6) {
        wantTeleport = false
        teleportToSpawn()
      }
    }

    // Fell off the level.
    const t = Transform.getOrNull(engine.PlayerEntity)
    lastRespawn += dt
    if (t && !wantTeleport && info.status === 'built') {
      // Remember where you last stood still-ish on a deck (sampled 4× a second; a fall moves > 0.6 m per sample).
      sampleT += dt
      if (sampleT >= 0.25) {
        sampleT = 0
        if (Math.abs(t.position.y - prevY) < 0.6 && t.position.y > MIN_Y - 2) stable = { x: t.position.x, y: t.position.y, z: t.position.z }
        prevY = t.position.y
      }
      // Fell more than fallRescue below that deck, or below the lowest level: back onto the nearest tile centre at that height.
      const fellFar = stable !== null && t.position.y < stable.y - CONFIG.fallRescue
      const belowAll = t.position.y < MIN_Y - CONFIG.respawnDrop
      // Standing in the water above the optional sea bed (config.water.floorCollider) too long counts as fallen as well.
      const wadeStuck = CONFIG.water.floorCollider && getWadeSeconds() > CONFIG.water.wadeRescueS
      if (lastRespawn > 1 && (fellFar || belowAll || wadeStuck)) {
        lastRespawn = 0
        resetWade()
        const back = stable ? nearestDeck(stable.x, stable.y - 1.5, stable.z) : null
        if (back) {
          void movePlayerTo({ newRelativePosition: Vector3.create(back.x, back.y, back.z) })
          stable = back; prevY = back.y
        } else teleportToSpawn()
      }
    }
  }, 5, 'level-session')
}
