/**
 * boardServer.ts - the leaderboard of this maze, kept by the scene's server (Luke, Jan 2). Import dynamically, server only.
 *  - A client says "my run started", "drain 3", "I reached the exit". The server keeps the time and the order, and never
 *    takes a time or a place from a client. A step that comes sooner than anyone can travel has to wait (minMs).
 *  - Saved in two places: one list for the maze, and each player's own best. Storage has no safe way to change a list that
 *    two servers (an old and a new deploy) write at once, so every save first merges what is stored: a best run never gets
 *    worse, and one that was lost from the list comes back with its player.
 *  - The key holds a fingerprint of the maze. A rebuilt maze is a different race and starts a new board.
 */
import { AvatarBase, engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { CONFIG } from '../config'
import { BOWLS, GATES, LIGHT, ORBS, SPAWN } from './layout'
import { RunReply, room } from './net'
import { cleanName, isScore, keepBest, rank, Score } from './score'

const B = CONFIG.seedMaze.board, DRAINS = ORBS.length
/** Runs kept in the saved list. About 120 bytes each. */
const KEEP = 500
const SAVE_EVERY_S = 3, RETRY_S = 10

function fingerprint(): string {
  let h = 2166136261
  for (const c of JSON.stringify([SPAWN, LIGHT, ORBS, BOWLS, GATES])) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0).toString(36)
}
export const BOARD_KEY = 'seed-maze-board-' + CONFIG.seedMaze.maze + '-' + fingerprint()

/** The least time step n can take: from the last bowl to the next orb and its bowl, or to the exit, in a straight line. */
export function minMs(step: number): number {
  const from = step === 1 ? SPAWN : BOWLS[step - 2], way = step > DRAINS ? [from, LIGHT] : [from, ORBS[step - 1], BOWLS[step - 1]]
  return way.slice(1).reduce((m, p, i) => m + Math.hypot(p.x - way[i].x, p.z - way[i].z), 0) / B.maxSpeed * 1000
}

export interface BoardStore {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<boolean>
  getPlayer(address: string, key: string): Promise<unknown>
  setPlayer(address: string, key: string, value: unknown): Promise<boolean>
}

/** The name the server itself knows, or else the one the player sent. */
function nameOf(address: string, sent: string): string {
  for (const [e, id] of engine.getEntitiesWith(PlayerIdentityData)) if (id.address.toLowerCase() === address) return cleanName(AvatarBase.getOrNull(e)?.name || sent)
  return cleanName(sent)
}

export function startBoardServer(store: BoardStore): void {
  const board = new Map<string, Score>()
  /** at[n] = when step n happened; 0 is the start. */
  const runs = new Map<string, { run: number; at: number[] }>()
  let sorted: Score[] | null = null, loaded = false, dirty = false, busy = false, wait = 0
  const unsaved = new Set<string>(), asked = new Set<string>()
  const list = () => sorted ??= [...board.values()].sort(rank)
  const place = (address: string) => list().findIndex(s => s.address === address) + 1
  const add = (s: Score): boolean => { const better = keepBest(board, s); if (better) sorted = null; return better }
  const merge = (v: unknown) => { if (Array.isArray(v)) for (const s of v) if (isScore(s, DRAINS)) add(s) }

  /** The player's own record, in case the list has lost it. Once per player; again if it could not be read. */
  function recall(address: string): void {
    if (asked.has(address)) return
    asked.add(address)
    store.getPlayer(address, BOARD_KEY).then(v => { if (isScore(v, DRAINS) && v.address === address && add(v)) dirty = true })
      .catch(e => { asked.delete(address); console.error('[SERVER] board: player record not read:', e) })
  }
  async function save(): Promise<void> {
    if (!loaded) { merge(await store.get(BOARD_KEY)); loaded = true; console.log('[SERVER] board ' + BOARD_KEY + ': ' + board.size + ' players') }
    for (const address of [...unsaved]) if (await store.setPlayer(address, BOARD_KEY, board.get(address))) unsaved.delete(address); else throw new Error('player record not written')
    if (!dirty) return
    merge(await store.get(BOARD_KEY))
    dirty = false
    let ok = false
    try { ok = await store.set(BOARD_KEY, list().slice(0, KEEP)) } finally { if (!ok) dirty = true }
    if (!ok) throw new Error('list not written')
  }
  function tick(dt: number): void {
    wait -= dt
    if (wait > 0 || busy || (loaded && !dirty && !unsaved.size)) return
    busy = true
    wait = SAVE_EVERY_S
    save().catch(e => { wait = RETRY_S; console.error('[SERVER] board not saved, trying again:', e) }).then(() => { busy = false })
  }

  room.onMessage('mazeRun', (d, context) => {
    try {
      const from = context?.from?.toLowerCase(), now = Date.now()
      if (!from || !Number.isInteger(d.run) || !Number.isInteger(d.step) || d.step < 0 || d.step > DRAINS + 1) return
      const reply = (status: RunReply, ms = 0, best = false) => void room.send('mazeRunReply', { run: d.run, step: d.step, status, ms, best, place: loaded ? place(from) : 0 }, { to: [context!.from] })
      let r = runs.get(from)
      if (d.step === 0) {
        recall(from)
        // "ago": the run began before the server was there. It can only make the run longer.
        if (r?.run !== d.run) runs.set(from, { run: d.run, at: [now - Math.max(0, Math.min(86400000, d.ago))] })
        reply(RunReply.Ok)
        return
      }
      if (r?.run !== d.run || d.step > r.at.length) { reply(RunReply.Unknown); return }
      // Sent again because the answer got lost.
      if (d.step < r.at.length) { reply(RunReply.Ok, r.at[d.step] - r.at[0], board.get(from)?.ms === r.at[d.step] - r.at[0]); return }
      if (now - r.at[d.step - 1] < minMs(d.step)) { reply(RunReply.Early); return }
      r.at.push(now)
      const s: Score = { address: from, name: nameOf(from, d.name), drains: Math.min(d.step, DRAINS), finished: d.step > DRAINS, ms: now - r.at[0] }
      const best = add(s)
      if (best) { dirty = true; unsaved.add(from) }
      console.log('[SERVER] board: ' + s.name + (s.finished ? ' finished' : ' drain ' + s.drains) + ' in ' + Math.round(s.ms / 1000) + ' s' + (best ? ', their best' : ''))
      reply(RunReply.Ok, s.ms, best)
    } catch (e) { console.error('[SERVER] board: run message failed:', e) }
  })
  room.onMessage('mazeBoardGet', (_d, context) => {
    try {
      const from = context?.from?.toLowerCase()
      if (!from) return
      recall(from)
      // Not read yet: the client asks again.
      if (!loaded) return
      const mine = board.get(from)
      void room.send('mazeBoard', { rows: list().slice(0, B.show), mine: mine ? [mine] : [], place: place(from), total: board.size }, { to: [context!.from] })
    } catch (e) { console.error('[SERVER] board: request failed:', e) }
  })
  engine.addSystem(tick, 0, 'maze-board-save')
}

export async function startSavedBoard(): Promise<void> {
  const { Storage } = await import('@dcl/sdk/server')
  startBoardServer({
    get: key => Storage.get(key, { fresh: true }), set: (key, value) => Storage.set(key, value),
    getPlayer: (address, key) => Storage.player.get(address, key), setPlayer: (address, key, value) => Storage.player.set(address, key, value),
  })
}
