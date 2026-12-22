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
import { isOverviewActive, exitOverview } from '../client/overviewCamera'
import { movePlayerTo } from '~system/RestrictedActions'
import { getWadeSeconds, resetWade } from '../client/water'
import { setLilypadLevel } from '../client/lilypads'
import { syncEntity } from '@dcl/sdk/network'
import { CONFIG } from '../config'
import { SeedHolder, seedHolder } from './components'
import { GenJob, applyPlacedTiles, startGenJob, GRID_W, MIN_Y, BASE_Y, STEP, CELL, MAZE_ORIGIN, Placed, TILE_SCALE } from './generator'
import { buildLevel, installHoldFloor, isSpawnFloorReady, spawnPoint } from './render'
import { info, randomSeed, setPreparedSeed } from './state'
import { isDailyMode, getDailySeed, getDailyDateInfo, getRestartNonce, setupDaily, onLevelBuilt, onSpawnTeleport } from './daily'
import { startTierJob, TierJob, ShiftResult } from './shift'
import { startPeakJob, PeakJob } from './peak'
import { dressLevel } from './dress'
import { findVoids } from './voids'
import { findLevelVoids, logLevelVoids, LevelVoid } from './levelVoids'
import { showVoidMarkers, clearVoidMarkers } from './voidMarkers'
import { pickLayer1Spawn, PinkBox } from './spawn'
import { layerWaterLevel, drainStageWaters, BOWL_DRY_CLEARANCE, WAVE_CREST } from './waterLevel'
import { planLayer2, planLayer3, pickKeySpot } from './keyOrb'
import { placeKeyOrb, clearKeyOrb, orbCenterY } from './keyOrb'
import { placeWinBowl, clearWinGate, pickWinBowlVoid } from './winGate'
import { setWaterLevel, setWaterStageTargets } from '../client/water'
import { buildPrototypeLayout, prototypeEnabled } from './prototypeLayout'
import type { GenResult } from './generator'

let job: GenJob | null = null
let tierJob: TierJob | null = null
let peakJob: PeakJob | null = null
let peakShift: ShiftResult | null = null
let pendingMain: GenResult | null = null
let jobStarted = 0
/** Daily mode: last seen Retry Daily counter (daily.ts). */
let seenNonce = 0
let wantTeleport = false
/** Screen mask (screenMaskUi.tsx): counts spawn teleports after a level build, so the mask knows the player is back at Layer 1. */
let spawnTeleportSerial = 0
export function getSpawnTeleportSerial(): number { return spawnTeleportSerial }
let teleportTimer = 0
let lastRespawn = 0
let levelTiles: Placed[] = []
/** Layer 1 spawn for the current level (spawn.ts); null = old fixed spawn. */
let layer1Spawn: { x: number; y: number; z: number } | null = null
let spawnFocus: { x: number; z: number; deck: number } | null = null
let sampleT = 0, prevY = 0

// ─── Preloaded next seed (Dec 17) ─────────────────────────────────────────────
// Once a level is built, pick the next random seed and generate it (main grid + tiers) in the background with the
// same time-sliced jobs, keeping only the tile data (no entities). The die / key 1 then request that seed, and the
// swap skips generation. Only the normal path is preloaded (CONFIG.peak retry off).
interface Preloaded { startSeed: number; res: GenResult; shift: ShiftResult }
let preSeed = 0
let preGen: GenJob | null = null
let preMain: GenResult | null = null
let preTier: TierJob | null = null
let preReady: Preloaded | null = null
let preWanted = false

function dropPreload(): void {
  preSeed = 0; preGen = null; preMain = null; preTier = null; preReady = null
  setPreparedSeed(0)
}

function startPreload(): void {
  dropPreload()
  preSeed = 1 + Math.floor(Math.random() * 999999)
  preGen = startGenJob(preSeed)
  setPreparedSeed(preSeed)
}

function stepPreload(): void {
  if (preReady || !preSeed) return
  if (preGen) {
    const res = preGen.step(CONFIG.genBudgetMs)
    if (preGen.dead) { dropPreload(); return }
    if (!res) return
    preGen = null
    if (res.winning === null) { dropPreload(); preWanted = true; return }
    preMain = res
    preTier = startTierJob(res.tiles, res.winning)
  }
  if (preTier && preMain) {
    const sh = preTier.step(CONFIG.genBudgetMs)
    if (!sh) return
    const tierMs = preTier.ms
    preTier = null
    preReady = { startSeed: preSeed, res: preMain, shift: sh }
    preMain = null
    console.log('[Preload] next seed ' + preSeed + ' ready (gen ' + preReady.res.ms + ' ms + tiers ' + tierMs + ' ms, computed ahead)')
  }
}
let stable: { x: number; y: number; z: number } | null = null

/** White-bowl seed skip (Luke, Dec 17) + water-stage check (LAB-71, Luke, Dec 18): a seed whose finished level (main grid +
 *  tiers) fails any of these is skipped and the next seed is tried, like the generator's own rejected seeds:
 *   - no real empty low-layer hole below Stage 2 water for the white bowl (Tier 1 enclosed or Tier 2 relaxed, see winGate.ts),
 *     or that hole's bowl floor not dry at Stage 3 (1.58 m + wave crests);
 *   - findLevelVoids did not place all 3 layer bowls inside their water-stage bounds (Magenta dry at Stage 0; Yellow submerged
 *     at Stage 0 and dry at Stage 1; Green submerged at Stage 1 and dry at Stage 2);
 *   - no magenta orb spot, or no yellow / green bowl + orb spot (planLayer2 / planLayer3), where the yellow orb must be
 *     submerged at Stage 0 and dry at Stage 1, and the green orb submerged at Stage 1 and dry at Stage 2.
 *  Used by every path (normal, preloaded, peak, daily) at the one build point below.
 *  Deterministic: same start seed → same final seed on every client. */
let whiteSkips = 0
let whiteSkipFrom = 0
function whiteHoleCheck(tiles: Placed[], seed: number): { ok: boolean; tier: number; y: number | null; stage2: number; why: string } {
  const why: string[] = []
  const sw = drainStageWaters(tiles)
  let marks: Array<{ center: { x: number; z: number } }> = []
  try {
    if (CONFIG.voids.enabled && CONFIG.voids.perLevel) {
      const lv = findLevelVoids(tiles, seed, CONFIG.voids)
      marks = lv.picks
      if (lv.missing.length) why.push('layer bowl(s) missing: ' + lv.missing.map(i => i + 1).join('/'))
      for (const v of lv.picks) {
        const li = v.level
        if (li > 0 && !(v.walkTopY < sw[li - 1])) why.push('layer ' + (li + 1) + ' bowl not submerged at stage ' + (li - 1))
        if (!(v.walkTopY > sw[li] + BOWL_DRY_CLEARANCE)) why.push('layer ' + (li + 1) + ' bowl not dry at stage ' + li)
      }
    } else {
      marks = CONFIG.voids.enabled ? findVoids(tiles, seed, CONFIG.voids) : []
    }
  } catch (e) {
    console.error('[WinBowl] void lookup for seed check failed:', e)
  }
  const p = pickWinBowlVoid(tiles, seed, marks)
  const whiteOk = !!p.voidPick && (p.tier === 1 || p.tier === 2) && p.voidPick.walkTopY < p.stage2WaterY
  if (!whiteOk) why.push('no real low-layer hole for the white bowl below Stage 2 water (' + p.stage2WaterY.toFixed(2) + ' m)')
  else if (!(p.voidPick!.walkTopY > sw[3] + BOWL_DRY_CLEARANCE)) why.push('white bowl not dry at stage 3')
  if (CONFIG.key.enabled && CONFIG.voids.enabled && CONFIG.voids.perLevel) {
    try {
      const m = pickKeySpot(tiles, seed)
      if (!m) why.push('no magenta orb spot')
      else if (!(m.deck > sw[0] + WAVE_CREST)) why.push('magenta orb not dry at stage 0')
      if (CONFIG.key.layer2.enabled) {
        const l2 = planLayer2(tiles, seed)
        if (!l2.zone) why.push('no yellow bowl')
        if (!l2.spot) why.push('no yellow orb spot' + (l2.note ? ' (' + l2.note + ')' : ''))
        else if (!(l2.spot.deck < sw[0] && l2.spot.deck > sw[1] + WAVE_CREST)) why.push('yellow orb outside stage 0/1 water bounds')
        if (CONFIG.key.layer3.enabled) {
          const l3 = planLayer3(tiles, seed, l2)
          if (!l3.zone) why.push('no green bowl')
          if (!l3.spot) why.push('no green orb spot' + (l3.note ? ' (' + l3.note + ')' : ''))
          else if (!(l3.spot.deck < sw[1] && l3.spot.deck > sw[2] + WAVE_CREST)) why.push('green orb outside stage 1/2 water bounds')
        }
      }
    } catch (e) {
      console.error('[WinBowl] orb plan for seed check failed:', e)
    }
  }
  return { ok: why.length === 0, tier: p.tier, y: p.voidPick ? p.voidPick.walkTopY : null, stage2: p.stage2WaterY, why: why.join('; ') }
}

/** Key 1: reset behind the sliding screen mask (screenMaskUi.tsx). Falls back to a direct reset if the UI module fails. */
function maskedResetFromKey(): void {
  import('../client/screenMaskUi').then(m => m.requestMaskedReset('key')).catch(() => randomSeed())
}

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

/** Drowning respawn (client/drown.ts): same teleport as the spawn on load. */
export function teleportPlayerToSpawn(): void { teleportToSpawn() }

function teleportToSpawn(): void {
  if (spawnFocus) exitOverview()
  const s = layer1Spawn ?? spawnPoint()
  void movePlayerTo({
    newRelativePosition: Vector3.create(s.x, s.y, s.z),
    cameraTarget: spawnFocus ? Vector3.create(spawnFocus.x, orbCenterY(spawnFocus.deck), spawnFocus.z) : Vector3.create(GRID_W * 16, s.y, GRID_W * 16),
  })
}

/** Pink zones: one void per level (CONFIG.voids.perLevel) or the plain greedy pick; drawn by voidMarkers.ts. */
let lastVoidMarks: Array<{ center: { x: number; z: number } }> = []
function placeVoids(tiles: Placed[], seed: number): PinkBox | null {
  lastVoidMarks = []
  const cfg = CONFIG.voids
  if (!cfg.enabled) { clearVoidMarkers(); return null }
  let layer1: PinkBox | null = null
  try {
    const t0 = Date.now()
    let marks: LevelVoid[] | ReturnType<typeof findVoids>
    if (cfg.perLevel) {
      const r = findLevelVoids(tiles, seed, cfg)
      logLevelVoids(seed, r, Date.now() - t0)
      marks = r.picks
      const pz = r.picks.find(v => v.level === 0)
      if (pz) layer1 = { x: pz.center.x, z: pz.center.z, sx: pz.size.x, sz: pz.size.z }
    } else {
      marks = findVoids(tiles, seed, cfg)
      console.log(`[Voids] seed ${seed}: ${marks.length} voids (plain pick) · ${Date.now() - t0} ms`)
    }
    lastVoidMarks = marks
    showVoidMarkers(marks)
  } catch (e) {
    console.error('[Voids] failed:', e)
    clearVoidMarkers()
  }
  return layer1
}

/** Water under the CONFIG.water.underDeck deck for this seed (src/level/waterLevel.ts), or the fixed CONFIG.water.y. */
function placeWater(tiles: Placed[], seed: number): void {
  try {
    setWaterStageTargets(null)
    const w = layerWaterLevel(tiles)
    setWaterLevel(w.y)
    console.log('[Water] seed ' + seed + ': y ' + w.y.toFixed(2) + ' · gap ' + w.gap.toFixed(2) + ' m · ' + w.note)
  } catch (e) {
    console.error('[Water] level failed:', e)
  }
}

/** Spawn on a Layer 1 tile near the Layer 1 pink zone (src/level/spawn.ts). */
function chooseSpawn(tiles: Placed[], seed: number, pink: PinkBox | null): void {
  layer1Spawn = null
  spawnFocus = null
  try {
    const t0 = Date.now()
    const s = pickLayer1Spawn(tiles, seed, pink)
    if (!s) return
    layer1Spawn = s.pos
    console.log('[Spawn] seed ' + seed + ': Layer 1, deck L' + s.deckLevel + ' (top L' + s.topDeckLevel + ') at (' + s.pos.x.toFixed(1) + ', ' + s.pos.y.toFixed(1) + ', ' + s.pos.z.toFixed(1) + ')'
      + (s.pink ? ' · ' + s.pinkDist.toFixed(1) + ' m from the Layer 1 pink zone, ' + s.idealDist.toFixed(1) + ' m from the ideal spot' : '') + ' · ' + s.note + ' · ' + (Date.now() - t0) + ' ms')
  } catch (e) {
    console.error('[Spawn] failed, using the old spawn:', e)
  }
}

/** Prototype mode: same spawn teleport + fall rescue as the normal frame (preload skipped). */
function prototypeFrame(dt: number): void {
    // Put the player on the new spawn tile once its collider is in (or after a 6 s cap).
    if (wantTeleport) {
      teleportTimer += dt
      if (isSpawnFloorReady() || teleportTimer > 6) {
        wantTeleport = false
        teleportToSpawn()
        spawnTeleportSerial++
        onSpawnTeleport(layer1Spawn ?? spawnPoint())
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
      // Below the lowest level (actually fell out of the world): back onto the nearest tile centre at that height.
      const belowAll = t.position.y < MIN_Y - CONFIG.respawnDrop
      // Standing in the water above the optional sea bed (config.water.floorCollider) too long counts as fallen as well.
      const wadeStuck = CONFIG.water.floorCollider && getWadeSeconds() > CONFIG.water.wadeRescueS
      if (lastRespawn > 1 && (belowAll || wadeStuck)) {
        lastRespawn = 0
        resetWade()
        if (belowAll) console.log('[Rescue] belowAll triggered at y=' + t.position.y.toFixed(2) + ' (threshold=' + (MIN_Y - CONFIG.respawnDrop).toFixed(2) + ')')
        const back = stable ? nearestDeck(stable.x, stable.y - 1.5, stable.z) : null
        if (back) {
          void movePlayerTo({ newRelativePosition: Vector3.create(back.x, back.y, back.z) })
          stable = back; prevY = back.y
        } else teleportToSpawn()
      }
    }
}

export function setupLevel(): void {
  console.log(`[Labyrinthia] client start, config seed ${CONFIG.seed}`)
  installHoldFloor()
  setupDaily()
  // Optional cross-client seed sync. Must never stop the local level from building.
  try {
    syncEntity(seedHolder, [SeedHolder.componentId], 3000)
  } catch (e) {
    console.error('[Labyrinthia] seed sync unavailable, running local-only:', e)
  }

  engine.addSystem((dt: number) => {
    // Key 1 reseed hotkey disabled for deployed daily build (overview camera still uses 1/2/3 when open).

    // Synced seed if set, otherwise the config seed (built right away, no waiting for the server).
    // Hand-placed prototype (LAB-74): fixed arena instead of the generator. Built once; seed buttons / daily restarts rebuild it.
    if (prototypeEnabled()) {
      const syncedP = SeedHolder.get(seedHolder).seed
      const dailyP = isDailyMode()
      const wantP = dailyP ? getDailySeed() : (syncedP > 0 ? syncedP : CONFIG.seed)
      const nonceP = dailyP ? getRestartNonce() : 0
      if (info.status !== 'built' || wantP !== info.winningSeed || nonceP !== seenNonce) {
        seenNonce = nonceP
        info.requestedSeed = wantP
        clearVoidMarkers()
        clearKeyOrb()
        clearWinGate()
        job = null; tierJob = null; peakJob = null; pendingMain = null; peakShift = null
        try {
          const pb = buildPrototypeLayout(wantP)
          levelTiles = pb.tiles
          layer1Spawn = pb.spawn
          spawnFocus = pb.plan.orbs.magenta
          stable = null
          Object.assign(info, { status: 'built', winningSeed: wantP, tiles: pb.tiles.length, ramps: pb.ramps, fallback: false })
        } catch (e) {
          console.error('[Prototype] build failed:', e)
          info.status = 'failed'
        }
        onLevelBuilt()
        wantTeleport = true
        teleportTimer = 0
      }
      prototypeFrame(dt)
      return
    }
    const synced = SeedHolder.get(seedHolder).seed
    // Daily mode (Luke, Dec 17): the UTC-date seed, ignoring the synced seed so nobody's old reroll changes today's maze.
    const daily = isDailyMode()
    const want = daily ? getDailySeed() : synced !== 0 ? synced : CONFIG.seed
    const nonce = daily ? getRestartNonce() : 0
    if (want !== info.requestedSeed || nonce !== seenNonce) {
      if (nonce !== seenNonce && want === info.requestedSeed) console.log('[Daily] restarting seed ' + want)
      seenNonce = nonce
      info.requestedSeed = want
      info.status = 'generating'
      clearVoidMarkers()
      clearKeyOrb()
      clearWinGate()
      peakJob = null
      peakShift = null
      whiteSkips = 0
      if (preReady && preReady.startSeed === want) {
        // Preloaded: skip generation, build from the stored result.
        pendingMain = preReady.res
        peakShift = preReady.shift
        job = null
        tierJob = null
        dropPreload()
        console.log('[Preload] seed ' + want + ' was ready, skipping generation')
      } else if (preSeed === want && (preGen || preTier)) {
        // Still being preloaded: carry on with that job instead of starting again.
        job = preGen
        tierJob = preTier
        pendingMain = preMain
        dropPreload()
        console.log('[Preload] seed ' + want + ' partly ready, continuing it')
      } else if (CONFIG.peak.enabled && CONFIG.peak.retry) {
        // dense peak: main generator + tiers + Layer 1 check, retrying seeds (src/level/peak.ts)
        peakJob = startPeakJob(want)
        job = null
        tierJob = null
        pendingMain = null
      } else {
        job = startGenJob(want)
        tierJob = null
        pendingMain = null
      }
      jobStarted = Date.now()
    }

    if (peakJob) {
      const pl = peakJob.step(CONFIG.genBudgetMs)
      if (pl) {
        peakJob = null
        if (!pl.res || !pl.shift || pl.winning === null) {
          info.status = 'failed'
          info.winningSeed = 0
          console.log('[Level] no valid level from seed ' + pl.startSeed)
        } else {
          const c = pl.check
          console.log('[Peak] seed ' + pl.startSeed + ' → ' + pl.winning + ': ' + pl.tries + ' seed(s) tried, ' + pl.rejected + ' rejected'
            + (c ? ' · Layer 1 pieces ' + c.pieces + ' ' + JSON.stringify(c.sizes) + ', top flat ' + c.topFlat + (c.ok ? '' : ' · KEPT BEST, failed: ' + c.reason) : '') + ' · ' + pl.ms + ' ms')
          pendingMain = pl.res
          peakShift = pl.shift
        }
      }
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

    if ((tierJob || peakShift) && pendingMain) {
      const sh = peakShift ?? tierJob!.step(CONFIG.genBudgetMs)
      if (sh) {
        const res = pendingMain
        const wSeed = res.winning ?? res.startSeed
        const wc = whiteHoleCheck(sh.tiles, wSeed)
        if (!wc.ok && whiteSkips < CONFIG.gen.maxSeedAttempts) {
          if (whiteSkips === 0) whiteSkipFrom = res.startSeed
          whiteSkips++
          console.log('[WinBowl] seed ' + wSeed + ': ' + wc.why + ' → skipping to seed ' + (wSeed + 1))
          tierJob = null; pendingMain = null; peakShift = null
          job = startGenJob(wSeed + 1)
          return
        }
        if (whiteSkips > 0) console.log('[WinBowl] seed ' + whiteSkipFrom + ' → ' + wSeed + ': ' + whiteSkips + ' seed(s) skipped (white bowl / water-stage checks)' + (wc.ok ? '' : ' · KEPT, still no hole'))
        whiteSkips = 0
        const shiftMs = tierJob ? tierJob.ms : 0, tierSlices = tierJob ? tierJob.slices : 0
        tierJob = null; pendingMain = null; peakShift = null
        {
          applyPlacedTiles(sh.main, res.fallback)
          if (CONFIG.dress.enabled) {
            const t0 = Date.now()
            const ds = dressLevel(sh.tiles, res.winning ?? res.startSeed)
            const ms = Date.now() - t0
            const by = Object.entries(ds.byVariant).map(([k, n]) => `${k} ${n}`).join(', ')
            info.dress = { on: true, swapped: ds.swapped, eligible: ds.eligible, byVariant: by, ms }
            console.log(`[Dress] ${ds.swapped}/${ds.eligible} swapped (${Math.round(100 * ds.swapped / Math.max(1, ds.eligible))}%)${by ? ': ' + by : ''} · ${ms} ms`)
          } else info.dress = { on: false, swapped: 0, eligible: 0, byVariant: '', ms: 0 }
          buildLevel(sh.tiles)
          levelTiles = sh.tiles
          chooseSpawn(sh.tiles, res.winning ?? res.startSeed, placeVoids(sh.tiles, res.winning ?? res.startSeed))
          placeWater(sh.tiles, res.winning ?? res.startSeed)
          setLilypadLevel(sh.tiles, res.winning ?? res.startSeed)
          placeKeyOrb(sh.tiles, res.winning ?? res.startSeed)
          placeWinBowl(sh.tiles, res.winning ?? res.startSeed, lastVoidMarks)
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
          console.log(`[Level] seed ${res.startSeed} → ${res.winning}: ${res.tiles.length} tiles, gen ${res.ms} ms over ${res.slices} slices · built ${Date.now() - jobStarted} ms after the request`)
          if (daily) {
            const dd = getDailyDateInfo()
            console.log('[Daily] ' + dd.key + ' seed ' + res.startSeed + ' (final ' + (res.winning ?? res.startSeed) + ')')
          }
          onLevelBuilt()
          if (!daily && !(CONFIG.peak.enabled && CONFIG.peak.retry)) preWanted = true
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
        spawnTeleportSerial++
        onSpawnTeleport(layer1Spawn ?? spawnPoint())
      }
    }

    // Preload the next seed while nothing else is generating.
    if (preWanted && info.status === 'built' && !job && !tierJob && !peakJob && !pendingMain) { preWanted = false; startPreload() }
    if (preSeed && !preReady && !job && !tierJob && !peakJob && info.status === 'built') stepPreload()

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
      // Below the lowest level (actually fell out of the world): back onto the nearest tile centre at that height.
      const belowAll = t.position.y < MIN_Y - CONFIG.respawnDrop
      // Standing in the water above the optional sea bed (config.water.floorCollider) too long counts as fallen as well.
      const wadeStuck = CONFIG.water.floorCollider && getWadeSeconds() > CONFIG.water.wadeRescueS
      if (lastRespawn > 1 && (belowAll || wadeStuck)) {
        lastRespawn = 0
        resetWade()
        if (belowAll) console.log('[Rescue] belowAll triggered at y=' + t.position.y.toFixed(2) + ' (threshold=' + (MIN_Y - CONFIG.respawnDrop).toFixed(2) + ')')
        const back = stable ? nearestDeck(stable.x, stable.y - 1.5, stable.z) : null
        if (back) {
          void movePlayerTo({ newRelativePosition: Vector3.create(back.x, back.y, back.z) })
          stable = back; prevY = back.y
        } else teleportToSpawn()
      }
    }
  }, 5, 'level-session')
}
