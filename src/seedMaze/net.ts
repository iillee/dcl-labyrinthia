/**
 * net.ts - which seed each player is in, relayed by the scene's server. Safe in both bundles; import statically.
 * A client reports only its own seed. The sender address comes from the transport, never from the message.
 */
import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

export const HEARTBEAT_S = 5
export const EXPIRE_MS = 16000

export const room = registerMessages({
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
