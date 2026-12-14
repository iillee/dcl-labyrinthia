/**
 * config.ts — every level-gen / scene-size knob in one place.
 *
 * Pure constants, no engine imports, so the scripts in /scripts can import it
 * under tsx. After changing gridSize / parcels / altitude run:
 *
 *     npm run write-scene      (rewrites scene.json parcels + spawn point)
 *
 * Changing only `seed` (or anything under `gen`) needs no scene.json change.
 * In-scene you can also press E (or click "New seed") to re-roll without a rebuild.
 */
export const CONFIG = {
  // ─── What gets generated ──────────────────────────────────────────
  /** First seed tried. The generator walks seed, seed+1, ... until one validates. Shared with joiners. */
  seed: 1,

  // ─── Tiles ────────────────────────────────────────────────────────
  /** 'tiles32' = Luke's 32×32 remodel (assets/models/tiles32, used at 1×). 'tiles16' = the archived Pixelwars
   *  16×16 set (assets/models/tiles16, used at 2×). Both give 32 m cells and a 10.767 m level step. */
  tileSet: 'tiles32' as 'tiles32' | 'tiles16',
  /** World size of one grid cell, metres. Keep at 32 (2 parcels): parcels, insets and spawn assume it. */
  cellSize: 64,
  /** Tile body colour, applied from code (GltfNodeModifiers on the GLB 'body' node; masonry texture × this tint).
   *  Presets: 'terracotta' (default), 'pink', 'grey', 'orange', or [r, g, b] 0..1. The GLBs also carry soft pink baked in. */
  tileColor: 'terracotta' as 'terracotta' | 'pink' | 'grey' | 'orange' | [number, number, number],
  /** Optional colour per tier (index = tier); falls back to tileColor. e.g. ['pink', 'orange', 'grey']. */
  tierColors: [] as Array<'terracotta' | 'pink' | 'grey' | 'orange' | [number, number, number]>,
  /** Masonry baked per tile (greyscale albedo x the colour above; massive coursed blocks at fixed world heights,
   *  voussoirs + keystone on every arch, pier quoins). Textures: assets/textures/masonry/<tile>-<mode>.png, 1024 px.
   *  'painted' = everything; 'accent' = arch rings, arch soffits and pier quoins only, plain stone elsewhere;
   *  'off' = flat tileColor + outline. */
  /*  'modeled' = no texture; tiles32_arch GLBs with modelled voussoir rings, keystones, imposts and coursed column blocks,
   *  arches dropped 3 m. Heavy: ~1.4M rendered tris per generated level (vs ~23k for 'off'; see tilework/arch-check.ts).
   *  'modeled-lite' = same arches, fewer/bigger column blocks, blocks only down to where each tile's column meets the
   *  ground (GLB depth variants -lite-d20/45/70/100): ~350k rendered tris per level. */
  /*  'plain' = simple blocks like the live tiles32 (flat tileColor + outline, no texture, no masonry), but arches lowered
   *  3 m so the band above them is taller: assets/models/tiles32_tall (live tiles32 untouched). ~same tris as 'off'. */
  masonry: 'plain' as 'painted' | 'accent' | 'off' | 'modeled' | 'modeled-lite' | 'hybrid' | 'plain',
  /** glTF node the colour/texture override targets. The tile GLBs have two root nodes: 'body' and 'outline'. If tiles show the
   *  baked light grey instead of tileColor, this path did not match: try 'RootNode/body' or 'Scene/body'. */
  tileNodePath: 'body',
  /** Play grid is gridSize × gridSize cells, 32 m (2 parcels) each. Tested with the Pixelwars generator: 5, 6, 7 work as-is;
   *  8 works only with gen.requireTeleporterPair / requireFairness = false (and is slow: seconds per seed);
   *  4 and 9+ find no valid level (the verticality / base-apron gates in generator.ts are tuned for 5..8). */
  gridSize: 5,
  /** true = every layout is a 180° image of itself. false = asymmetric, held to a fairness check instead. */
  symmetric: false,

  // ─── Scene footprint ──────────────────────────────────────────────
  /** Scene is parcels × parcels (16 m each). Must be ≥ 2 × gridSize. Extra parcels are empty margin. */
  parcels: 48,
  /** World Y of the middle level (L0). L-1 is one STEP (10.77 m) lower, L+1 one STEP higher. */
  altitude: 30,
  /** Lowers the whole level assembly (tiles, colliders, ramps, spawn, hold floor, fall rescue, overview focus) by this many metres.
   *  Measured before: lowest walkable deck top (collider top, tile origin + 0.5) at y 8.97, water at 1.58, i.e. 7.39 m above the water.
   *  5.886 puts it at y 3.08, 1.5 m above the water. levels.maxHeight is lowered by the same amount so the generated stack is unchanged. */
  levelYOffset: 5.886,

  // ─── Generator tuning (same defaults Pixelwars shipped with) ──────
  gen: {
    /** Net attempts per seed before the frozen fallback (or the next seed). */
    netAttempts: 1500,
    /** Valid candidates scored per seed; the best-scoring one is kept. */
    netCandidates: 6,
    /** Max share of flat-flat links removed when thinning (0 = dense woven net, 0.25 = default). */
    thinMax: 0.25,
    /** Min share of non-base cells that must hold a tile. */
    minCoverage: 0.7,
    /** Cells around each base kept flat at L0. */
    apron: 1,
    /** Asymmetric verticality gates (ignored when symmetric = true). */
    vertMinShare: 0.45,
    vertMinEach: 3,
    vertMinRamps: 4,
    /** Pixelwars game rules. Turn off to test pure level shape with no teleporter / RED-BLUE fairness gate. */
    requireTeleporterPair: true,
    requireFairness: true,
    /** Seeds tried (seed .. seed+maxSeedAttempts-1) before giving up. */
    maxSeedAttempts: 500,
  },


  // ─── Abilities + overview (ported from Pixelwars; see src/client/*) ───────────
  abilities: {
    /** Dash (Pixelwars "Lunge"): E key / on-screen slot. A short horizontal impulse along the facing, then a brake. */
    dash: {
      enabled: true,
      cooldownS: 2, activeS: 0.2, recoveryS: 0.2,
      /** Horizontal impulse (avatar scale, not tile scale). Pixelwars: 56. */
      impulse: 56, brake: 0.7,
      /** Downward force held while a grounded dash is active so it follows ramps instead of launching off them. */
      stickForce: 120,
      /** Plays the avatar 'punch' emote (upper body) on press, as in Pixelwars. */
      emote: true,
    },
    /** Burst UI only. Its effect in Pixelwars is a team paint shockwave + knockback, which Labyrinthia has no systems for,
     *  so the slot is shown dimmed and does nothing. NO key is bound to it (F stays unassigned). */
    burst: { enabled: false, cooldownS: 8 },
    /** Overview (top-down) camera. Key 4 toggles; while open 1 / 2 zoom, 3 rotates 90°. Scales are "metres of view" at 60° fov
     *  (Pixelwars: 7/29/60/90 for 32 m cells; Labyrinthia cells are 64 m so these are about double, plus a far step). */
    overview: { desktopScales: [14, 58, 120, 240, 480], desktopDefault: 58, mobileScales: [10, 30, 50] },
  },

  // ─── Water (ported from Flagtag; src/client/water.ts) ─────────────────────────
  water: {
    /** false = no water, splashes, sound or tint at all. */
    enabled: true,
    /** Mean surface height (world Y). Piers are carried down to y = 0, so 1.58 (Flagtag's depth over its floor) leaves the bottom
     *  1.6 m of every pier in the water and everything from the lowest deck (y 30) up well clear of it. */
    y: 1.58,
    /** 'square' = water covers the parcel bounds edge to edge (inset 0.5 m). 'circle' = the Pixelwars / Flagtag disk inscribed in the scene. */
    shape: 'square' as 'square' | 'circle',
    /** Side of the square / diameter of the circle in metres. 0 = fit the scene (parcels × 16 = 768 m, minus 0.5 m inset baked in).
     *  Smaller values shrink the baked mesh (texture stretches). */
    size: 0,
    /** Height multiplier for the 0.10 m ripples (0 = flat). */
    waveScale: 1,
    /** false = a flat plane with the scrolling normal only (no morph clip). */
    waves: true,
    /** Billboard splashes while moving through the surface (local player only, as in Flagtag). */
    splashes: true,
    /** Looped wade sound while moving through the surface. */
    sound: true,
    volume: 0.5,
    /** Blue full-screen tint while the head is under the surface. */
    underwaterTint: true,
    /** Walkable sea bed at floorY (invisible to the pier extension boxes, which end at 0). OFF by default: with no floor the
     *  water never blocks anything and the normal fall rescue (fallRescue / respawnDrop) still pulls you back.
     *  ON: you land in the shallows and can wade, and wadeRescueS seconds standing in it puts you back on the last deck. */
    floorCollider: false,
    floorY: 0,
    wadeRescueS: 8,
    /** Pixelwars ocean ambience (assets/sounds/ocean.mp3): always playing, global, looping. Separate from the wade sound above. */
    ambience: true,
    /** Pixelwars OCEAN_AMBIENCE_VOLUME. */
    ambienceVolume: 0.2,
  },

  // ─── Lilypads (Flagtag LilyPad_01; src/client/lilypads.ts) ───────────────────
  lilypads: {
    enabled: true,
    /** Target number of pads on square water (fewer if the spacing cannot fit them). Circular water scales this by area. */
    count: 150,
    /** Pad diameter range in metres (a pad is about 0.82 m across at scale 1). */
    diameterMin: 2,
    diameterMax: 4,
    /** Minimum gap (m) between the edges of two pads, so pads never touch or clump. */
    minGap: 3,
    /** Gap (m) kept between a pad and the tile geometry at the water level. */
    pierGap: 1,
    /** 0 = scatter from the level seed (changes with each new level). Any other value = fixed scatter. */
    seed: 0,
    /** Gentle up/down bob as in Flagtag (±0.06 m), per pad. */
    bob: true,
    /** Walkable colliders on the pads (the model's invisible LilyPad_01_collider node, physics + pointer, as in Flagtag). */
    colliders: true,
  },

  /** true = show the old always-visible debug panel top-left. false = its text lives inside the gear dropdown instead. */
  debugPanel: false,

  // ─── Client behaviour ─────────────────────────────────────────────
  /** Tiles grow in one by one (Pixelwars reveal cascade). false = appear at full size immediately. */
  reveal: false,
  /** Fall below the lowest level by this many metres → teleport back to spawn. */
  respawnDrop: 50,
  /** Per-frame time budget (ms) for background generation. */
  genBudgetMs: 6,

  // ─── Stacked tiers (src/level/shift.ts) ───────────────────────────
  levels: {
    /** Tiers in the stack: tier 0 = main generator, then shifted / main / shifted … each one level higher.
     *  1 = main grid only. Top deck ≈ altitude + count × 10.8 m. */
    count: 6,
    /** Empty main cells added around the tier-0 grid (room for upper main tiers). parcels must be ≥ 2 × (gridSize + 2 × ring). */
    ring: 3,
    /** Closed loops per upper tier (each joined by its own transitions). */
    loopsPerTier: 2,
    /** Crossings under / over other walkways required for tiers ≥ 2 (tier 1 uses shift.minUnder). */
    minUnder: 1,
    /** First loop of a tier must reach that tier's top level. */
    requireTop: true,
    /** Whole-stack retries with fresh random streams when a tier does not fit (keeps the tallest). */
    restarts: 3,
    /** Levels in each tier's window minus one (3 → a tier spans 4 levels, so ramp runs can climb 3 in a row). */
    span: 3,
    /** Each tier's window starts minRise..maxRise levels above the previous one (2 = skip a level). */
    minRise: 1,
    maxRise: 2,
    /** Highest deck allowed, metres (Decentraland: sync issues above 200 m, hard cap 330 m). */
    maxHeight: 190,
  },
  /** Falling more than this below the last deck you stood on puts you back on that deck (nearest tile centre). */
  fallRescue: 50,

  // ─── Loop search + transitions (src/level/shift.ts) ───────────────
  shift: {
    /** Add the half-cell shifted lattice (a closed loop) joined to the main grid by transition tiles. */
    enabled: true,
    /** Loop length in shifted cells (min / max). */
    minLoop: 6,
    maxLoop: 18,
    /** Ramps the loop must contain, and loop edges that pass under / over a main walkway. */
    minRamps: 2,
    minUnder: 2,
    rampsInARow: true,
    /** 0..1: how often the search tries level changes first. */
    rampBias: 0.5,
    /** Transition tiles per level (it keeps trying other loops until minTransitions fit). */
    minTransitions: 1,
    maxTransitions: 3,
    /** Loop searches per level, and total DFS steps across them (bounds the one-frame cost). */
    loopAttempts: 200,
    searchBudget: 150000,
    /** DFS steps per single loop attempt. */
    attemptBudget: 3000,
  },
}




