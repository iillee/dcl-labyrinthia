/**
 * daily.ts — daily prize puzzle (Luke, Dec 17): one shared daily maze for everyone, personal orbs / water, fastest time wins.
 *
 * - Daily seed: derived from the UTC date (YYYYMMDD) with a fixed integer hash, so every client computes the same start
 *   seed. The generator's retry loops (generateWithRetry: startSeed, +1, ...; peak retry: winning + 1) are deterministic,
 *   so every client lands on the same final (winning) seed and therefore the same maze, orbs, bowls, win gate and lilypads.
 * - Run timer: armed when the level is built and the player has been put on the spawn tile; starts on the first real
 *   movement after that; stops when the player enters the win gate (winGate.ts); resets on Retry Daily.
 * - Best time: kept in memory for this session only (SDK7 scenes have no localStorage), per UTC date.
 * - onDailyFinish(): single hook for a future server-side leaderboard (no networking here).
 * Client-only module.
 */
import { engine, Transform, inputSystem, InputAction } from '@dcl/sdk/ecs'
import { CONFIG } from '../config'
import { info } from './state'
import { getPlayer } from '@dcl/sdk/players'
import { isDebugDrainRun } from '../shared/debugDrain' // TEMP debug drain

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface DailyDate { key: string; ymd: number; label: string }

/** UTC calendar date (optionally CONFIG.daily.overrideDate = 'YYYY-MM-DD' for testing). */
export function getDailyDate(now: Date = new Date()): DailyDate {
  const ov = (CONFIG.daily.overrideDate || '').trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ov)
  let y: number, mo: number, d: number
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3] }
  else { y = now.getUTCFullYear(); mo = now.getUTCMonth() + 1; d = now.getUTCDate() }
  const pad = (n: number) => (n < 10 ? '0' : '') + n
  return { key: y + '-' + pad(mo) + '-' + pad(d), ymd: y * 10000 + mo * 100 + d, label: MONTHS[mo - 1] + ' ' + d }
}

import { dailySeedFor } from './dailySeed'
export { dailySeedFor }

// Practice is a client-only override. Never change the shared SeedHolder.
let practiceSeed = 0
export function getPracticeSeed(): number { return practiceSeed }
export function dailyEnabled(): boolean { return CONFIG.daily.enabled && !CONFIG.daily.freePlay }
export function isDailyMode(): boolean { return dailyEnabled() && !practiceSeed }

// The date is locked for the whole run: it only moves on in restartCurrentSeed (restart, reroll, back to daily), so UTC
// midnight never swaps the maze under someone who is playing.
let currentDate: DailyDate = getDailyDate()
/** The daily start seed for the locked daily date (overrideSeed wins when > 0). */
export function getDailySeed(): number {
  if (CONFIG.daily.overrideSeed > 0) return Math.floor(CONFIG.daily.overrideSeed)
  if (!Number.isFinite(currentDate.ymd) || currentDate.ymd <= 0) {
    console.error('[Boot] invalid UTC date for daily seed, falling back to CONFIG.seed=' + CONFIG.seed)
    return CONFIG.seed
  }
  return dailySeedFor(currentDate.ymd)
}
export function getDailyDateInfo(): DailyDate { return currentDate }

/** Seed maze test: the run is a numbered maze, not a day. Its times are kept under its own key and never count as daily times. */
const MAZE_NUMBER = CONFIG.seedMaze.enabled ? CONFIG.seedMaze.maze : 0
export function mazeRunLabel(): string | null { return MAZE_NUMBER ? 'Maze ' + MAZE_NUMBER : null }
function runKey(): string { return MAZE_NUMBER ? 'seed-maze-' + MAZE_NUMBER : currentDate.key }

// ─── Retry Daily ─────────────────────────────────────────────────────────────
let restartNonce = 0
export function getRestartNonce(): number { return restartNonce }
export function restartCurrentSeed(): void {
  currentDate = getDailyDate()
  restartNonce++
  resetRunTimer()
}

export function rerollSeed(): void {
  const current = practiceSeed || info.winningSeed || info.requestedSeed || CONFIG.seed
  const daily = dailyEnabled() ? getDailySeed() : 0
  let next = 1 + Math.floor(Math.random() * 999999)
  while (next === current || next === daily) next = next % 999999 + 1
  practiceSeed = next
  restartCurrentSeed()
}

export function returnToDaily(): void {
  practiceSeed = 0
  restartCurrentSeed()
}

export function activeSeed(synced: number): number {
  return practiceSeed || (isDailyMode() ? getDailySeed() : (synced || CONFIG.seed))
}

// ─── Run timer ───────────────────────────────────────────────────────────────
type TimerState = 'idle' | 'armed' | 'running' | 'finished'
let tState: TimerState = 'idle'
let startMs = 0
let finalMs = 0
let spawnPos: { x: number; y: number; z: number } | null = null
let bestDateKey = ''
let bestMs: number | null = null
let lastRunNewBest = false
let lastRunMs: number | null = null

function resetRunTimer(): void {
  tState = 'idle'
  startMs = 0
  finalMs = 0
  spawnPos = null
  lastRunNewBest = false
  lastRunMs = null
}

/** session.ts: level built; wait until the spawn teleport has happened and the player is on the spawn tile. */
export function onLevelBuilt(): void {
  tState = 'idle'
  startMs = 0
  finalMs = 0
  spawnPos = null
  lastRunNewBest = false
  lastRunMs = null
  pendingArm = true
}
let pendingArm = false

/** session.ts: the player was just moved to the spawn tile. */
export function onSpawnTeleport(pos: { x: number; y: number; z: number }): void {
  if (!pendingArm) return
  pendingArm = false
  spawnPos = { x: pos.x, y: pos.y, z: pos.z }
  tState = 'armed'
}

const MOVE_KEYS = [InputAction.IA_FORWARD, InputAction.IA_BACKWARD, InputAction.IA_LEFT, InputAction.IA_RIGHT]

function timerSystem(): void {
  if (tState !== 'armed' || spawnPos === null) return
  if (info.status !== 'built') return
  const t = Transform.getOrNull(engine.PlayerEntity)
  if (!t) return
  const dx = t.position.x - spawnPos.x, dz = t.position.z - spawnPos.z
  const moved = Math.hypot(dx, dz) > 0.6
  const pressed = MOVE_KEYS.some(k => inputSystem.isPressed(k))
  // Start once the player has actually left the spawn spot, or presses a move key while standing on it.
  if (moved || pressed) {
    tState = 'running'
    startMs = Date.now()
    console.log('[Daily] timer started (' + (moved ? 'left spawn' : 'move key') + ')')
  }
}

export function getRunElapsedMs(): number {
  if (tState === 'running') return Date.now() - startMs
  if (tState === 'finished') return finalMs
  return 0
}
export function getTimerState(): TimerState { return tState }

/** Intermediate acts keep the original run timer going; start it here only if it has not started yet. */
export function startRunTimerForAct(): void {
  if (isDebugDrainRun()) return
  if (tState === 'idle' || tState === 'armed') {
    tState = 'running'
    startMs = Date.now()
    pendingArm = false
  }
}

/** winGate.ts: the player completed the final win gate. Stops the timer and records the finish. */
export function onWinGateEntered(): void {
  if (isDebugDrainRun()) return // TEMP debug drain: never record a finish or leaderboard time.
  if (tState === 'finished') return
  // The timer never started, so there is no real time: show the finish, but never record it as 0:00.00.
  if (tState !== 'running') {
    console.log('[Daily] finish without a running timer (' + tState + '): not recorded')
    tState = 'finished'
    finalMs = 0
    lastRunMs = null
    lastRunNewBest = false
    return
  }
  finalMs = Date.now() - startMs
  tState = 'finished'
  lastRunMs = finalMs
  if (!isDailyMode()) return
  const dateKey = runKey()
  if (bestDateKey !== dateKey) { bestDateKey = dateKey; bestMs = null }
  lastRunNewBest = bestMs === null || finalMs < bestMs
  if (lastRunNewBest) bestMs = finalMs
  const seed = info.winningSeed || info.requestedSeed
  console.log('[Daily] finished ' + dateKey + ' seed ' + seed + ' in ' + formatTime(finalMs) + (lastRunNewBest ? ' (new best)' : ''))
  if (!MAZE_NUMBER) onDailyFinish({ dateKey, seed, timeMs: finalMs })
  recordLocalDailyTime({ dateKey, seed, timeMs: finalMs })
}

export interface DailyFinish { dateKey: string; seed: number; timeMs: number }
/**
 * Server-ready hook: called once per finished daily run with the UTC date key, the final (winning) seed and the run time.
 * Later a server submission / leaderboard write goes here. Local only for now.
 */
export function onDailyFinish(result: DailyFinish): void {
  console.log('[Daily] onDailyFinish ' + JSON.stringify(result))
}

/** Seed maze: the server's time for the run that just finished is the official one; it differs by a few hundredths. */
export function settleRun(ms: number): void {
  if (tState !== 'finished' || lastRunMs === null) return
  if (bestMs === lastRunMs) bestMs = ms
  lastRunMs = finalMs = ms
}
/** Seed maze: the player's best finish from earlier visits, as saved by the server. */
export function setSavedBest(ms: number): void {
  if (bestDateKey !== runKey()) { bestDateKey = runKey(); bestMs = null }
  if (bestMs === null || ms < bestMs) bestMs = ms
}

export function getLastRunMs(): number | null { return lastRunMs }
export function wasLastRunNewBest(): boolean { return lastRunNewBest }
export function getBestMs(): number | null { return bestDateKey === runKey() ? bestMs : null }

/** ms -> M:SS.cc */
export function formatTime(ms: number): string {
  const cs = Math.floor(ms / 10)
  const m = Math.floor(cs / 6000)
  const s = Math.floor((cs % 6000) / 100)
  const c = cs % 100
  return m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c
}

let started = false
export function setupDaily(): void {
  if (started) return
  started = true
  currentDate = getDailyDate()
  engine.addSystem(timerSystem, 6, 'daily-timer')
}

// ─── Daily leaderboard (Luke, Dec 17) ────────────────────────────────────────
export interface DailyLeaderboardEntry {
  name: string
  timeMs: number
  /** Wallet / user id, when the server board provides it. */
  address?: string
  /** This client's own player (name shown in gold, as on Cryocene's board). */
  isLocal?: boolean
}
let lbDateKey = ""
let lbLocalBestMs: number | null = null
let lbServer: { dateKey: string; entries: DailyLeaderboardEntry[] } | null = null
let lbOpen = false

function localPlayerName(): string {
  try {
    const n = getPlayer()?.name
    return n && n.trim() ? n.trim() : 'You'
  } catch { return 'You' }
}

/** Called from onDailyFinish: keep this player's best finished time for the UTC date. */
function recordLocalDailyTime(result: DailyFinish): void {
  if (lbDateKey !== result.dateKey) { lbDateKey = result.dateKey; lbLocalBestMs = null }
  if (lbLocalBestMs === null || result.timeMs < lbLocalBestMs) lbLocalBestMs = result.timeMs
}

/**
 * Server hook: replace the board with the authoritative daily leaderboard for a UTC date key (default: the locked daily date).
 * Pass null to drop the server board and fall back to this player's own recorded time.
 */
export function setDailyLeaderboardEntries(entries: DailyLeaderboardEntry[] | null, dateKey: string = runKey()): void {
  lbServer = entries ? { dateKey, entries: entries.map(e => ({ ...e })) } : null
}

/** Board for the locked daily date, fastest first. Only real recorded times: never placeholder players. */
export function getDailyLeaderboardEntries(): DailyLeaderboardEntry[] {
  const today = runKey()
  let rows: DailyLeaderboardEntry[] = []
  if (lbServer && lbServer.dateKey === today) {
    rows = lbServer.entries.map(e => ({ ...e }))
  } else if (lbLocalBestMs !== null && lbDateKey === today) {
    rows = [{ name: localPlayerName(), timeMs: lbLocalBestMs, isLocal: true }]
  }
  return rows.sort((a, b) => a.timeMs - b.timeMs)
}

export function isDailyLeaderboardOpen(): boolean { return lbOpen }
export function closeDailyLeaderboard(): void { lbOpen = false }
export function toggleDailyLeaderboard(): void { lbOpen = !lbOpen }
