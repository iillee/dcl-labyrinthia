/**
 * index.ts — Labyrinthia entry point.
 *
 * This SDK build (7.32.1 auth-server) always sets scene.json authoritativeMultiplayer = true on build,
 * so the same bundle also runs in the headless authoritative server. The server
 * relays the synced seed (SeedHolder), and for the seed maze who is in which seed and the leaderboard.
 *
 * IMPORTANT: main() runs AFTER the engine is sealed, and anything that defines a component at import
 * time (@dcl/sdk/react-ecs does, via ui.tsx) throws "Engine is already sealed" if it is imported
 * dynamically from main(). So ui.tsx and components.ts are static imports. Only modules that need
 * client-only ~system APIs (session.ts → RestrictedActions) are dynamic.
 */
import './shared/safeSystems'
import { isServer, syncEntity } from '@dcl/sdk/network'
import { SeedHolder, seedHolder } from './level/components'
import { setupUi } from './ui'
import { setupOverviewCamera } from './client/overviewCamera'
import { setupTouchControls } from './client/touchControls'
import { initAudio } from './client/audio'
import { setupWater } from './client/water'
import { setupWaterLap } from './client/waterLap'
import { setupLilypads } from './client/lilypads'
import { setupSwim } from './client/swim'
import { preloadThemeAssets } from './level/d20Switch'
import { CONFIG } from './config'
import { startSeedMazeServer } from './seedMaze/net'

export async function main() {
  if (isServer()) {
    console.log('[Labyrinthia] server: relaying seed only')
    syncEntity(seedHolder, [SeedHolder.componentId], 3000)
    if (CONFIG.seedMaze.enabled) {
      startSeedMazeServer()
      try { await (await import('./seedMaze/boardServer')).startSavedBoard() } catch (e) { console.error('[SERVER] leaderboard failed to start:', e) }
    }
    return
  }
  console.log('[Boot] main() start')
  // UI first, so something shows even if level setup fails.
  setupUi()
  console.log('[Boot] ui mounted')
  if (CONFIG.seedMaze.enabled) {
    initAudio()
    setupTouchControls()
    setupOverviewCamera()
    setupWater()
    setupWaterLap()
    setupLilypads()
    setupSwim()
    const { setupSeedMaze } = await import('./seedMaze/client')
    setupSeedMaze()
    const { initDash } = await import('./client/dash')
    initDash()
    return
  }
  try {
    initAudio()
    setupTouchControls()
    setupOverviewCamera()
    setupWater()
    setupWaterLap()
    setupLilypads()
    setupSwim()
    preloadThemeAssets()
    console.log('[Boot] world/water/audio setup ok')
    // Dash uses ~system/RestrictedActions (emote), so it loads dynamically like session.ts. Burst is UI only (client/abilityState.ts).
    const { initDash } = await import('./client/dash')
    initDash()
    console.log('[Boot] dash loaded')
    // Roll (F) is abandoned and off (CONFIG.abilities.roll.enabled = false): its code is not loaded at all.
    if (CONFIG.abilities.roll.enabled) {
      const { initRoll } = await import('./client/roll')
      initRoll()
    }
  } catch (e) {
    console.error('[Boot] abilities setup failed:', e)
  }
  try {
    const { setupLevel } = await import('./level/session')
    setupLevel()
    console.log('[Boot] session loaded')
  } catch (e) {
    console.error('[Boot] level setup failed:', e)
  }
}
