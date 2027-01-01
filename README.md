# Labyrinthia

Labyrinthia is a Decentraland SDK7 procedural 3D maze: a daily speedrun puzzle set in a flooded, layered terracotta city. It is deployed to the World `labyrinthia.dcl.eth`.

It grew out of a level-generation test bed built on the Pixelwars maze generator (seeded, deterministic). It is now a playable core loop: find glowing orbs, put each one in its matching recessed bowl, and watch the water drain to reveal the layers below, down to a white finish bowl.

## How it plays

- **Seeded, multi-layer maze.** Each level is generated from a seed, so the same seed always builds the same maze, orbs, bowls, finish bowl and lilypads on every client. Generation runs in slices across frames so big levels don't freeze the scene.
- **Layers 1–7.** Players spawn on the top level, **Layer 1** (261.79 m, with elevated walkways to 283.32 m and city roofs to 304.86 m under the 330 m Worlds height cap). As the water drains stage by stage, **Layers 2–7** are revealed below it down to 3.38 m.
- **Colored orbs and bowls.** Walking over an orb picks it up, and the avatar carries it overhead. Tap **F** to drop it, or hold **F** to charge and throw it; starting a glide while carrying drops the orb. Each seated orb lowers the water one stage (7 water stages, 0–6):
  - **Layer 1:** magenta orb & bowl (drains to Layer 2).
  - **Layer 2:** yellow orb & bowl + green bowl across the lilypad channel (drains to Layer 3).
  - **Layer 3:** green orb (drains to Layer 4).
  - **Layer 4:** cyan orb & bowl (drains to Layer 5).
  - **Layer 5:** orange orb & bowl (drains to Layer 6; towers spawn on Layer 5 so their crowns peek just above spawn water).
  - **Layer 6:** violet orb & bowl (drains to Layer 7, uncovering the white finish bowl).
  - Tall colored light beams mark the orbs and bowls.
- **White finish bowl.** After the last drain, a white bowl with a white beacon is revealed at the bottom. It is only placed in a real empty low-layer hole below the Stage 2 water level, never on top of a walkway tile. If a seed has no such hole, generation deterministically moves on to the next seed, so every client ends up on the same maze. Walking into the bowl ends the run.
- **Movement.** Walk, jump, double jump and glide, dash with **E**, and swim in the water. Swimming drains an air meter, and running out of air respawns you at the spawn tile. You can climb out at a deck edge by jumping. Double jump is disabled while swimming and stays disabled in mid-air after jumping out of the water until you land on a deck, stairs or lily pad. Running out of air plays a drown sound.
- **City infill (branch `exp/city-infill`).** Blank-capped arched buildings fill pockets between paths, with arch-infill walls under bowls and pedestals; walls that would cut a lower undercrossing are shortened or skipped. Neighbouring cistern holes join into continuous cistern pools. The sunken courtyard typology is disabled for now (`CONFIG.infillTypologies.sunkenCourtShare: 0`), so framed courtyard holes keep their flush caps; `assets/models/infill/infill-sunken-court.glb` stays on disk.
- **Water and ambient life.** The water is drawn as layered translucent planes (top surface 80% opacity) so fish below it are visible. Lily pads include broad drift clusters (`LilyCluster_*.glb`); sea pads and drifts that end up above a drained water level are hidden, and landing on a pad plays `lilypad-land.wav`. Hanging moss drapes grow on exposed exterior top deck rims and corners. Pooled koi (24) swim in the cisterns and the sea with upright tails, avoid solid walls and piers (sometimes diving to pass), and still swim under raised walkways. Five dragonflies visit now and then and play a spatial buzz when close.
- **Colour schemes.** Jumping into a d20 on a chest pedestal cycles default, neon and sunset colour schemes.
- **Overview camera.** **4** (or the eye button) switches to an angled overhead view. While it is open, **1** zooms in, **2** zooms out and **3** rotates it 90°.
- **UI and audio.** A top-centre bar holds the overview eye, a die that asks "Do you want to reset?", and a star that opens the Daily Leaderboard. The ability hotbar sits at the bottom centre. Resets play a sliding screen mask. All UI text uses Interstate (`src/shared/uiFonts.ts`). Sounds cover UI clicks, the dash, orb pickup, drop and throw, the water and the win.
- **Daily puzzle.** In daily mode (the default, `CONFIG.daily`), the seed comes from the UTC date, so everyone gets the same maze each day. A hidden run timer starts on the first movement and stops in the finish bowl. The finish popup shows "DAILY PUZZLE COMPLETE!", your time and today's best. The die, key **1**, or "Yes" on the finish popup restarts today's daily with fresh orbs and water. The daily leaderboard is **session-local** for now: it shows only this player's finished runs today, kept in memory. A saved, server-side leaderboard and the planned daily Credits prize are not built yet.

## Repo layout

```
src/
  config.ts            all level, scene and gameplay tuning knobs (pure constants)
  index.ts             entry point; the server branch only relays the synced seed
  ui.tsx               top-centre bar (eye, die, leaderboard star) and debug stats
  level/               generator, tiles, shifted tiers, voids, dressing, spawn,
                       city infill (cityPlan.ts, cityBuildings.ts), under-tile colliders,
                       session (seed -> generate -> build), daily puzzle + timer,
                       orbs/bowls (keyOrb.ts), water level, white finish bowl (winGate.ts)
  client/              water, lilypads, swim + drowning, dash, overview camera, moss,
                       ambient life (koi, dragonflies), colour themes,
                       touch controls, audio, hotbar, leaderboard, win popup,
                       reset confirm, screen mask
  shared/              Interstate UI fonts (uiFonts.ts), safe systems
  systems/             gravity
assets/
  models/              tiles (tiles32_tall is the live "plain" set), pink-zone bowls, water, lilypads
                       and drift clusters, arch-infill walls, city ruins, moss, koi, dragonflies
  textures/            masonry and water textures
  images/              UI icons, beacon textures, navmap thumbnail (images/labyrinthia.png)
  sounds/              UI, dash, orb, water, drown, lily-pad landing, dragonfly and win sounds
  animations/          orb pickup/hold/put-down and swim emotes
  fonts/               Interstate Regular/Bold + NOTICE
  scene/               main.composite
scripts/               headless checks and asset builders (gen-test, shift-test, voids-test,
                       dress-test, dump-layout, build-water, build-lilypads, write-scene, emotes)
design/
  gdd.md               Creator Success GDD (work in progress)
  decisions.md         append-only decision log
  hypothesis-log.md    index of play hypotheses
  implementation-notes.md  engineering companion notes
  archive/             earlier GDD and decisions drafts
docs/, tilework/       material previews and tile/masonry experiments
scene.json             scene metadata, 100x100 parcels, World labyrinthia.dcl.eth
```

## Local development

Requires Node.js 16+ and npm.

```bash
npm install
npm start               # local preview
npm run build           # bundles to bin/index.js
npm run typecheck       # tsc --noEmit
```

You can also preview from **Creator Hub**.

- **SDK:** `@dcl/sdk` 7.35.3 `auth-server` build, with `@dcl/ecs` pinned to the same version through `overrides` in `package.json`. `npm run upgrade-sdk` reinstalls the `auth-server` tag.
- **Type checks:** keep `npx tsc --noEmit` passing before building.
- **Headless checks:** `npm run gen-test` generates seeds 1–40 with the current config, and `npm run shift-test` checks the shifted tiers. `npm run smoke` runs the built bundle headless.
- **Asset builders:** `npm run build-water` bakes the water wave meshes, and `npm run build-lilypads` bakes lilypad chunks.
- **Deploy:** done by the owner from Creator Hub (or `npm run deploy`).

> **Do not run `npm run write-scene`.** It rewrites `scene.json` from `src/config.ts` without `display.navmapThumbnail`, so it strips the navmap thumbnail (`assets/images/labyrinthia.png`). If `parcels`, `gridSize` or `altitude` change, edit `scene.json` by hand and keep the thumbnail.

## Assets

- Keep textures and sprite sheets at **1024×1024 or smaller**, as powers of two (256, 512, 1024). Decentraland will not display larger images.
- Work on **copies** of `.skp`, `.blend` and `.glb` source files, and keep the originals untouched.
