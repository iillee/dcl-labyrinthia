/**
 * board.ts - the leaderboard on the player's side: tells the server about the run (boardServer.ts keeps the time), and holds
 * what the panel, the message after a drain and the win screen show. Until the server answers it shows only this player's
 * own runs of this visit, and says so.
 */
import { getPlayer } from '@dcl/sdk/players'
import { CONFIG } from '../config'
import { getRestartNonce, getRunElapsedMs, getTimerState, isDailyLeaderboardOpen, settleRun, setSavedBest } from '../level/daily'
import { room, RunReply } from './net'
import { keepBest, ordinal, Score } from './score'

const DRAINS = CONFIG.seedMaze.orbs.length
/** Ask again when no answer came; how often an open panel is refreshed; how long the message after a drain stays. */
const RESEND_S = 3, REFRESH_S = 5, NOTE_S = 6

/** What the server has still to confirm, oldest first. Only the first one is under way. */
const queue: { run: number; step: number }[] = []
let run = 0, nonce = -1, sinceSend = 0, sinceAsk = RESEND_S, asking = true, wasOpen = false, counts = true
let server: { rows: Score[]; mine: Score | null; place: number; total: number } | null = null
const local = new Map<string, Score>()
let note: { step: number; text: string; rest: string; left: number } | null = null
let finishPlace = ''

const me = () => getPlayer()?.userId?.toLowerCase() ?? 'me'
const myName = () => getPlayer()?.name?.trim() || 'You'
/** 9:12 */
const clock = (ms: number) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')

function send(): void {
  const q = queue[0]
  if (!q || !room.isReady()) return
  sinceSend = 0
  void room.send('mazeRun', { run: q.run, step: q.step, ago: q.step === 0 && q.run === run ? Math.round(getRunElapsedMs()) : 0, name: myName() })
}
function push(step: number): void {
  if (!run || !counts) return
  queue.push({ run, step })
  if (queue.length === 1) send()
}
/** This run, so far, kept for when there is no server. */
function keepLocal(drains: number, finished: boolean): void {
  const ms = Math.round(getRunElapsedMs())
  if (ms > 0) keepBest(local, { address: me(), name: myName(), drains, finished, ms })
}

/** An orb went into its bowl: the water goes down to the next depth. */
export function boardDrain(count: number): void {
  if (getTimerState() !== 'running') return
  begin()
  keepLocal(count, false)
  note = { step: count, text: 'Depth ' + count + '  ·  ' + clock(getRunElapsedMs()), rest: counts ? '' : '  ·  this run is not saved', left: NOTE_S }
  push(count)
}
/** The white d20 was reached. The timer has just stopped. */
export function boardFinish(): void {
  if (!run || getTimerState() !== 'finished') return
  note = null
  keepLocal(DRAINS, true)
  push(DRAINS + 1)
  run = 0
}
function begin(): void {
  if (run && nonce === getRestartNonce()) return
  run = 1 + Math.floor(Math.random() * 2e9)
  nonce = getRestartNonce()
  counts = true
  finishPlace = ''
  push(0)
}

export function boardSystem(dt: number): void {
  const state = getTimerState()
  if (state === 'running') begin()
  else if (state !== 'finished') { run = 0; note = null; finishPlace = '' }
  if (note && (note.left -= dt) <= 0) note = null
  sinceSend += dt
  if (queue.length && sinceSend >= RESEND_S) send()
  const open = isDailyLeaderboardOpen()
  if (open && (!wasOpen || sinceAsk >= REFRESH_S)) asking = true
  if (asking && (sinceAsk >= RESEND_S || (open && !wasOpen)) && room.isReady()) { sinceAsk = 0; void room.send('mazeBoardGet', { open }) }
  wasOpen = open
  sinceAsk += dt
}

export function setupBoard(): void {
  room.onMessage('mazeBoard', d => {
    asking = false
    server = { rows: d.rows.map(r => ({ ...r })), mine: d.mine[0] ? { ...d.mine[0] } : null, place: d.place, total: d.total }
    if (server.mine?.finished) setSavedBest(server.mine.ms)
  })
  room.onMessage('mazeRunReply', d => {
    const q = queue[0]
    // An answer that came twice. "Early" is asked again after RESEND_S.
    if (!q || q.run !== d.run || q.step !== d.step || d.status === RunReply.Early) return
    if (d.status === RunReply.Unknown) {
      console.log('[SeedMaze] the server does not know this run: it is not saved')
      for (let i = queue.length; i--;) if (queue[i].run === d.run) queue.splice(i, 1)
      if (run === d.run) counts = false
      if (note) note.rest = '  ·  this run is not saved'
      if (d.step > DRAINS) finishPlace = 'This run was not saved'
      send()
      return
    }
    queue.shift()
    if (d.step > 0) {
      const place = d.place ? (d.best ? 'you are ' : 'you are still ') + ordinal(d.place) : ''
      if (note?.step === d.step && place) { note.rest = '  ·  ' + place; note.left = NOTE_S }
      // The last answer may come after a restart.
      if (d.step > DRAINS && getTimerState() === 'finished' && nonce === getRestartNonce()) { settleRun(d.ms); finishPlace = place && place[0].toUpperCase() + place.slice(1) }
      asking = true
      sinceAsk = RESEND_S
    }
    send()
  })
}

/** The message after a drain: 'Depth 3 · 9:12 · you are 4th'. */
export function boardNote(): string | null { return note && note.text + note.rest }
/** For the win screen: 'You are 4th'. */
export function boardFinishPlace(): string { return finishPlace }
export interface BoardRow { place: number; name: string; depth: string; ms: number; mine: boolean }
/** The best runs, and this player's own below them when it is not among them. saved = false: the server has not answered. */
export function boardRows(): { rows: BoardRow[]; saved: boolean } {
  const row = (s: Score, place: number): BoardRow => ({ place, name: s.name, depth: s.finished ? 'Finished' : s.drains + ' of ' + DRAINS, ms: s.ms, mine: s.address === me() })
  if (!server) return { rows: [...local.values()].map(s => row(s, 1)), saved: false }
  const rows = server.rows.map((s, i) => row(s, i + 1))
  if (server.mine && server.place > rows.length) rows.push(row(server.mine, server.place))
  return { rows, saved: true }
}
