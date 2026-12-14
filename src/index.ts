/**
 * index.ts — Labyrinthia entry point.
 *
 * This SDK build (7.32.1 auth-server) always sets scene.json authoritativeMultiplayer = true on build,
 * so the same bundle also runs in the headless authoritative server. The server does nothing except
 * relay the synced seed (SeedHolder).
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
import { setupLilypads } from './client/lilypads'

export async function main() {
  if (isServer()) {
    console.log('[Labyrinthia] server: relaying seed only')
    syncEntity(seedHolder, [SeedHolder.componentId], 3000)
    return
  }
  // UI first, so something shows even if level setup fails.
  setupUi()
  try {
    initAudio()
    setupTouchControls()
    setupOverviewCamera()
    setupWater()
    setupLilypads()
    // Dash uses ~system/RestrictedActions (emote), so it loads dynamically like session.ts. Burst is UI only (client/abilityState.ts).
    const { initDash } = await import('./client/dash')
    initDash()
  } catch (e) {
    console.error('[Labyrinthia] abilities setup failed:', e)
  }
  try {
    const { setupLevel } = await import('./level/session')
    setupLevel()
  } catch (e) {
    console.error('[Labyrinthia] level setup failed:', e)
  }
}
