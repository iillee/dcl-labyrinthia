/**
 * Rewrite scene.json from src/config.ts (title, parcel list, spawn point, world name).
 *   npm run write-scene
 * Run it after changing config.parcels / gridSize / altitude. Safe to re-run.
 */
import { writeFileSync } from 'node:fs'
import { SKY_PARCELS, sceneOriginParcel } from '../src/level/level'
import { BASE_Y, CELL, MAZE_ORIGIN, GRID_W, SCENE_SIZE } from '../src/level/generator'

const WORLD = 'labyrinthia.dcl.eth'
const WALLET = '0x1e93e534c5e26b01ed242410b43ae23dd0faa52b'

const n = SKY_PARCELS
const origin = sceneOriginParcel(n)
const parcels: string[] = []
for (let z = origin + n - 1; z >= origin; z--) for (let x = origin; x < origin + n; x++) parcels.push(`${x},${z}`)

// RED base = grid cell (0,0), always an L0 corner turn tile. Stand at its cell centre, feet 1.5 m above the tile origin.
const sx = 0.5 * CELL + MAZE_ORIGIN
const sz = 0.5 * CELL + MAZE_ORIGIN
const sy = Math.round((BASE_Y + 1.5) * 1000) / 1000
const mid = SCENE_SIZE / 2

const scene = {
  ecs7: true,
  runtimeVersion: '7',
  display: {
    title: 'Labyrinthia',
    description: 'Level-generation and large-scale scene test bed. A seeded maze of floating tiles across three levels.'
  },
  owner: WALLET,
  contact: { name: 'ile', email: '' },
  main: 'bin/index.js',
  tags: [],
  scene: { parcels, base: `${origin},${origin}` },
  spawnPoints: [
    {
      name: 'Spawn',
      default: true,
      position: { x: [sx - 2, sx + 2], y: [sy, sy], z: [sz - 2, sz + 2] },
      cameraTarget: { x: mid, y: sy, z: mid }
    }
  ],
  requiredPermissions: ['ALLOW_TO_TRIGGER_AVATAR_EMOTE', 'ALLOW_TO_MOVE_PLAYER_INSIDE_SCENE'],
  featureToggles: { voiceChat: 'enabled', portableExperiences: 'enabled' },
  creator: WALLET,
  skyboxConfig: { transitionMode: 0 },
  worldConfiguration: { name: WORLD },
  // sdk-commands 7.32.1 auth-server re-adds this on every build; keep it so scene.json stays stable.
  authoritativeMultiplayer: true,
  landscapeTerrain: false
}
writeFileSync(new URL('../scene.json', import.meta.url), JSON.stringify(scene, null, 2) + '\n')
console.log(`scene.json: ${n}×${n} parcels (${n * 16} m), base ${origin},${origin}, grid ${GRID_W}×${GRID_W}, spawn ${sx},${sy},${sz}, world ${WORLD}`)
