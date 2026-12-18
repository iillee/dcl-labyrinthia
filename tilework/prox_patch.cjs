
const fs = require('fs');
const root = 'C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/';
function patch(file, pairs) {
  let s = fs.readFileSync(root + file, 'utf8');
  for (const [a, b] of pairs) {
    const n = s.split(a).length - 1;
    if (n !== 1) throw new Error(file + ': expected 1 match, got ' + n + ' for: ' + a.slice(0, 80));
    s = s.replace(a, () => b);
  }
  fs.writeFileSync(root + file, s);
  console.log('patched', file);
}

patch('src/config.ts', [[
`      /** F reach: max height difference between the player's feet and the orb's deck, metres. */
      verticalTolerance: 2.5,
`, `      /** F reach: max height difference between the player's feet and the orb's deck, metres. */
      verticalTolerance: 2.5,
      /** Proximity pickup (Luke, Dec 17: no more hold F to pick up; walking over the ball starts the pickup). */
      proximity: {
        /** Horizontal distance from the player's feet to the orb centre that starts the pickup, metres. The solid 0.8 m orb
         *  stops the avatar about 0.4 (orb radius) + ~0.4 (avatar radius) = ~0.8 m from its centre, so 1.5 triggers on contact. */
        radius: 1.5,
        /** Max height difference between the player's feet and the orb's deck, metres (level STEP is ~21.5 m, so a deck above /
         *  below never triggers). */
        verticalTolerance: 1.5,
        /** After a drop (F, glide or drown auto-drop) that orb is not picked up again until the player has been at least this far
         *  (horizontal, metres) from it once. */
        rearmDistance: 2.3,
      },
`]]);

patch('src/level/keyOrb.ts', [
[
` * F key (Dec 17): F = InputAction.IA_SECONDARY picks the orb up when in range and drops it again while held (put-down clip =
 * pickup reversed, scripts/emotes/make_putdown_emote.py). No pointer / hover tooltip. The on-screen F prompt is
 * src/client/keyPrompt.tsx (Pixelwars hotbar chip style), shown through getKeyPrompt().
 */`,
` * F key (Dec 17): F = InputAction.IA_SECONDARY picks the orb up when in range and drops it again while held (put-down clip =
 * pickup reversed, scripts/emotes/make_putdown_emote.py). No pointer / hover tooltip. The on-screen F prompt is
 * src/client/keyPrompt.tsx (Pixelwars hotbar chip style), shown through getKeyPrompt().
 *
 * Proximity pickup (Luke, Dec 17, "i dont like hold F to pick up ball"): walking within CONFIG.key.pickup.proximity.radius of a
 * resting orb starts the pickup automatically. F only drops. After a drop the orb stays disarmed until the player steps
 * rearmDistance away from it (no instant re-grab).
 */`
],
[
`  if (!held && !picking && !dropping) {
    // Nearest in-range orb (only one orb can be carried at a time).
    let best: OrbUnit | null = null, bestD = Infinity
    for (const u of ALL_UNITS()) {
      if (u.spot === null || !orbVisible(u)) continue
      const dh = Math.hypot(pl.position.x - u.spot.x, pl.position.z - u.spot.z)
      const dv = Math.abs(pl.position.y - u.spot.deck)
      if (dh <= pk.maxDistance && dv <= pk.verticalTolerance && dh < bestD) { best = u; bestD = dh }
    }
    nearOrb = best !== null
    if (best !== null) U = best
  }
  // F is handled by the general interaction button (src/client/interact.ts).
  if (held) offerInteract(CONFIG.key.pickup.prompt.dropText, startDrop)
  else if (nearOrb) offerInteract(CONFIG.key.pickup.prompt.pickupText, startPickup)
  debugCycleInput()
}`,
`  // Proximity pickup (Luke, Dec 17): no F / prompt to pick up any more; walking over a resting orb starts the pickup.
  if (!held && !picking && !dropping) updateProximityPickup(pl)
  // F is handled by the general interaction button (src/client/interact.ts). Only dropping is offered now.
  if (held) offerInteract(CONFIG.key.pickup.prompt.dropText, startDrop)
  debugCycleInput()
}

/** Player vertical speed from the last frame (updateCarryGlideDrop), m/s. Used to skip proximity pickup in the air. */
let playerVyNow = 0
/** Airborne heuristic: feet moving vertically faster than this (walking / running up the steepest ramp is ~3 m/s). */
const PROX_AIRBORNE_VY = 3.5

/**
 * Proximity pickup for all three orbs. Re-arms a dropped orb once the player is rearmDistance away (checked every frame,
 * even while carrying / busy). Starts startPickup(nearest) when the player is within radius + vertical tolerance of a
 * visible, armed resting orb, on foot: not swimming, not dashing, not rolling, not in the overview camera, not airborne.
 */
function updateProximityPickup(pl: { position: { x: number; y: number; z: number } }): void {
  const px = CONFIG.key.pickup.proximity
  for (const u of ALL_UNITS()) {
    if (!u.pickupDisarmed || u.spot === null) continue
    if (Math.hypot(pl.position.x - u.spot.x, pl.position.z - u.spot.z) >= px.rearmDistance) {
      u.pickupDisarmed = false
      console.log('[Key] ' + u.id + ' orb: proximity pickup re-armed (player stepped away)')
    }
  }
  if (swimState.swimming || dashState.recovering || rollState.active || isOverviewActive()) return
  if (Math.abs(playerVyNow) > PROX_AIRBORNE_VY) return
  let best: OrbUnit | null = null, bestD = Infinity
  for (const u of ALL_UNITS()) {
    if (u.spot === null || !orbVisible(u) || u.pickupDisarmed) continue
    const dh = Math.hypot(pl.position.x - u.spot.x, pl.position.z - u.spot.z)
    const dv = Math.abs(pl.position.y - u.spot.deck)
    if (dh <= px.radius && dv <= px.verticalTolerance && dh < bestD) { best = u; bestD = dh }
  }
  if (best === null) return
  U = best
  nearOrb = true
  console.log('[Key] proximity pickup: ' + best.id + ' orb at ' + bestD.toFixed(2) + ' m')
  startPickup()
}`
],
[
`/** Prompt for the UI: 'pickup' in range of the orb, 'drop' while holding, null otherwise (also during the animations). */
export function getKeyPrompt(): 'pickup' | 'drop' | null {
  if (held) return 'drop'
  if (nearOrb && !picking && !dropping) return 'pickup'
  return null
}

/** Click on the F button: same as pressing F. */
export function pressKeyAction(): void {
  if (held) startDrop()
  else if (getKeyPrompt() === 'pickup') startPickup()
}`,
`/** Prompt for the UI: 'drop' while holding, null otherwise (pickup is automatic by proximity, so never 'pickup'). */
export function getKeyPrompt(): 'pickup' | 'drop' | null {
  if (held) return 'drop'
  return null
}

/** Click on the F button: same as pressing F (drop only). */
export function pressKeyAction(): void {
  if (held) startDrop()
}`
],
[
`  const vy = (y - prevFeetY) / dt
  prevFeetY = y`,
`  const vy = (y - prevFeetY) / dt
  prevFeetY = y
  playerVyNow = vy`
],
[
`import { dashState } from '../client/abilityState'`,
`import { dashState, rollState } from '../client/abilityState'`
],
[
`  beaconColor: () => number[]
}`,
`  beaconColor: () => number[]
  /** Dropped and not yet re-armed for proximity pickup (player has not stepped rearmDistance away since the drop). */
  pickupDisarmed?: boolean
}`
],
[
`  detachToWorld(dropFrom)
  held = false; dropping = true`,
`  detachToWorld(dropFrom)
  held = false; dropping = true
  U.pickupDisarmed = true // proximity pickup waits until the player steps away from this orb`
],
[
`  picking = false
    placeAtSpot(U.spot)
    U.restPos = null
    stopKeyEmote('drowned during pickup')`,
`  picking = false
    placeAtSpot(U.spot)
    U.restPos = null
    U.pickupDisarmed = true
    stopKeyEmote('drowned during pickup')`
],
]);

