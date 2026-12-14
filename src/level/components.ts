/**
 * components.ts — the one synced component: the level seed.
 * Must be imported statically from src/index.ts so it registers before the engine seals.
 * Whoever changes the seed (UI button / E key) re-rolls the level for everyone in the scene.
 */
import { engine, Schemas } from '@dcl/sdk/ecs'

export const SeedHolder = engine.defineComponent('labyrinthia::seed-holder', { seed: Schemas.Int })
export const seedHolder = engine.addEntity()
SeedHolder.create(seedHolder, { seed: 0 })
