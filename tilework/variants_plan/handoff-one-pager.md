# Labyrinthia: handoff one-pager (Dec 15 2026)

## 1. Where the project stands

- **Scene:** dcl-labyrinthia, a Decentraland SDK7 test scene. A seeded generator builds a floating labyrinth city: a bottom grid plus 6 stacked tiers of terracotta walkway tiles (straight, turn, fork, cross, ramp, transitions), each on a tall pier over water. Same seed = same city on every client. Seed 1 = 161 tiles.
- **Dressing pass (dress.ts):** seeded rules that swap some tiles for alternate models (about 33% of eligible tiles, same mix every seed, clustered by district). Built, tested on 30 seeds, wired into the level build, but **switched off** with an empty catalogue.
- **Alternate tiles:** gate (straight), walk-through tower (turn) and diagonal-door kiosk (fork) were built and reviewed, then **archived** (variants_plan/archive). Base tiles are restored. **Luke owns all modelling from here; the AI owns the algorithm only.**
- **Changed files (about 14):** config (tileVariants review switch, dress block), render (variant model lookup, fallback to the base tile if a model fails to load), dress, session (calls the pass before the build), state and ui (debug line), generator (one `variant` field), dress-test and dress-map scripts.
- **Briefs:** design-constraints (binding rules: cosmetic only, seed-driven, never hand-placed, no stepped ramps, structure feedback), team-brief (shared interface for the agents), tile-builder-brief (GLB spec: body / outline / tile_collider nodes, deck top, pier).
- **Planner docs:** rules/districts, rules/landmarks, rules/fillers, plus analysis scripts and seed maps.
- **Helper scripts:** dump_geo, list_blend, inspect_tiles, render_current (headless Blender), and _count (one-off tile counter, deleted after use).

## 2. Workers (nine)

1. Gate builder. 2. Tower builder. 3. Kiosk builder (stopped mid-build). 4. Districts planner. 5. Landmarks/fillers planner. 6. Dressing core (dress.ts). 7. Integration + seed maps. 8. Settings lookup (a one-off). 9. **Pink-box void finder: the only active one.**

All but the void finder are finished and parked.

## 3. Goal: recognising composition

- Luke's priority is **how tiles compose**, not tile detail.
- A **void** is a hole in the floor plane fully enclosed on **four sides** by walkway decks. A horseshoe with one open end does **not** count.
- On the top level, a void also needs a **rim**: deck all the way round it.
- The target shifted from enclosed courts (empty grid cells) to **deck holes in the floor plane**: the gap inside an L of walkways closed off by a ramp, where you look down to the water.
- The finder marks each void with a see-through pink box (no collider) at deck height. Soft target about 2 per seed, never padded with poor ones. Quality thresholds live in config.
- **Cutoff sweep:** sweep the quality cutoff across many seeds to decide how rare voids should be before locking defaults.

## 4. How we'll influence the algorithm

1. **Observe first:** read what seeded generation already produces (void counts, shapes, where they appear) without changing the generator.
2. **Then shape it:** tune corridor length caps and junction density in the generator so voids appear deliberately rather than by accident.

## 5. Session note

Model credits ran out on Opus, and Luke switched to Grok mid-run. At the switch, the void finder was mid-retarget: changing from enclosed courts to four-sided deck holes based on Luke's annotated screenshot. Check its output against the four-side and rim rules before trusting it.
