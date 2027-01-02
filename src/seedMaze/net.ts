/**
 * net.ts - the messages of the seed maze, and which seed each player is in, relayed by the scene's server. Safe in both bundles; import statically.
 * A client reports only its own seed. The sender address comes from the transport, never from the message.
 */
import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

export const HEARTBEAT_S = 5
export const EXPIRE_MS = 16000

/** Ok: counted. Early: sooner than anyone can get there, ask again. Unknown: the server has no such run (it restarted). */
export enum RunReply { Ok, Early, Unknown }
const SCORE = Schemas.Map({ address: Schemas.String, name: Schemas.String, drains: Schemas.Int, finished: Schemas.Boolean, ms: Schemas.Int })

export const room = registerMessages({
  // The leaderboard (boardServer.ts, board.ts). step: 0 = start, 1 to 5 = that drain, 6 = the exit. ago: ms since the start.
  mazeRun: Schemas.Map({ run: Schemas.Int, step: Schemas.Int, ago: Schemas.Int, name: Schemas.String }),
  mazeRunReply: Schemas.Map({ run: Schemas.Int, step: Schemas.Int, status: Schemas.Int, ms: Schemas.Int, best: Schemas.Boolean, place: Schemas.Int }),
  mazeBoardGet: Schemas.Map({ open: Schemas.Boolean }),
  mazeBoard: Schemas.Map({ rows: Schemas.Array(SCORE), mine: Schemas.Array(SCORE), place: Schemas.Int, total: Schemas.Int }),
  seedMazeAt: Schemas.Map({ seed: Schemas.Int }),
  seedMazePlayer: Schemas.Map({ address: Schemas.String, seed: Schemas.Int }),
})

export function startSeedMazeServer(): void {
  const players = new Map<string, { seed: number; at: number }>()
  room.onMessage('seedMazeAt', (data, context) => {
    try {
      const from = context?.from?.toLowerCase()
      if (!from || !Number.isInteger(data.seed) || data.seed < 1 || data.seed > 4) return
      const now = Date.now()
      for (const [a, p] of players) if (now - p.at > EXPIRE_MS) players.delete(a)
      // Someone new: tell them where everyone already is.
      if (!players.has(from)) for (const [address, p] of players) void room.send('seedMazePlayer', { address, seed: p.seed }, { to: [context!.from] })
      players.set(from, { seed: data.seed, at: now })
      void room.send('seedMazePlayer', { address: from, seed: data.seed })
    } catch (e) { console.error('[SeedMaze] server message failed:', e) }
  })
}
