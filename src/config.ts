/**
 * config.ts — every level-gen / scene-size knob in one place.
 *
 * Pure constants, no engine imports, so the scripts in /scripts can import it
 * under tsx. If you change gridSize / parcels / altitude, edit scene.json by
 * hand — do NOT run `npm run write-scene`, which strips navmapThumbnail.
 *
 * Changing only `seed` (or anything under `gen`) needs no scene.json change.
 * In-scene you can also press E (or click "New seed") to re-roll without a rebuild.
 */
/**
 * TEMPORARY Bevy height test (Dec 30 2026). Vertical offset (m) added to every absolute world Y in the scene, so the
 * whole level drops rigidly below Bevy's render height clip (20 x log2(10000 + 1) = 265.76 m for this 100 x 100 World).
 * -61 puts the beacon tops (325 m) at 264 m. Generation is unchanged: level indices are computed relative to MIN_Y, and
 * the moss hashes use y - offset. Set to 0 and restore scene.json spawn / cameraTarget y to 284.5 to revert.
 * scene.json spawn y and cameraTarget y must be 284.5 + this value (223.5 while it is -61).
 */
export const BEVY_TEST_Y_OFFSET = 0

export const CONFIG = {
  // ─── What gets generated ──────────────────────────────────────────
  /** First seed tried. The generator walks seed, seed+1, ... until one validates. Shared with joiners. */
  seed: 1,
  /** UTC daily challenge. The restart button keeps the active seed, while
   * the die selects an unranked practice seed for the local player. */
  daily: {
    enabled: true,
    /** Test a specific UTC date, 'YYYY-MM-DD'. '' = today (UTC). */
    overrideDate: '',
    /** Test a specific start seed. 0 = derive it from the date. */
    overrideSeed: 0,
    /** true = use the synced or configured seed instead of the daily challenge. */
    freePlay: false,
    /** Show the live run timer / Daily panel on the HUD during play (Luke, Dec 17: hidden, keeps the cozy vibe). */
    /** The timer still runs silently; the run time, best and New best! show on the win popup. */
    showHudTimer: false,
  },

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
  /** Height-based vertical colour gradient on structural tiles, walls, roofs, and towers.
   *  Uses world-Y vertical UVs on the GLB 'body' node + Texture.offset/tiling over a 16x256 per-theme strip.
   *  Default off so the deployed look stays unchanged until Luke opts in. */
  heightGradient: {
    enabled: true,
    /** World Y (m) mapped to the bottom (v = 0) of the gradient strip. */
    minY: 0 + BEVY_TEST_Y_OFFSET,
    /** World Y (m) mapped to the top (v = 1) of the gradient strip. */
    maxY: 280 + BEVY_TEST_Y_OFFSET,
    /** Reference span (m) baked into the GLB 'body' UVs (v_unity = local_world_y / uvSpan). */
    uvSpan: 320,
  },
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
  /** Review switch for alternate tiles: every tile of a type uses assets/models/tiles32_variants/tile32-<type>-<name>.glb,
   *  e.g. { straight: 'gate' }. Transitions are never swapped. {} = base tiles. The seeded dressing pass will replace this. */
  tileVariants: {} as Partial<Record<'straight' | 'turn' | 'fork' | 'cross' | 'ramp', string>>,
  /** Seeded dressing pass (src/level/dress.ts): swaps a share of base tiles for cosmetic variants
   *  (assets/models/tiles32_variants/tile32-<type>-<variant>.glb). Same mix every seed; the seed only moves where they land.
   *  tileVariants above, when set for a type, overrides this for that type. */
  dress: {
    enabled: false,   // off until every catalogue GLB exists in assets/models/tiles32_variants (a missing one = a hole in the walkway)
    /** Share of swappable tiles (eligible tiles whose type has a catalogue entry) that get a variant. The pass aims for `aim`
     *  every seed and never leaves [min, max] unless the layout physically cannot fit min under the spacing rules. */
    targetShare: { min: 0.25, aim: 0.33, max: 0.40 },
    /** Variants available per base type. Only these types are ever swapped. */
    catalogue: {
      straight: [],        // gate archived (tilework/variants_plan/archive)
      turn: [],            // tower archived
      fork: [],            // kiosk archived; planned: 'broken'
      cross: [],           // planned: 'plaza'
      ramp: [],            // planned: 'broken' (smooth ramp surface kept)
    } as Partial<Record<'straight' | 'turn' | 'fork' | 'cross' | 'ramp', string[]>>,
    /** Per variant, keyed '<type>:<variant>'. weight = share of the swaps relative to how many tiles of that type exist
     *  (quota_v ∝ weight × tiles of its type). spacing = min distance in cells to the same variant on the same tier
     *  (shifted-lattice tiles sit half a cell off, so 2 also blocks diagonal neighbours). Missing entry = weight 1, spacing 2. */
    variants: {
      'straight:gate': { weight: 1, spacing: 2 },
      'turn:tower': { weight: 1, spacing: 2 },
      'fork:kiosk': { weight: 1, spacing: 2 },
      // 'cross:plaza': { weight: 1, spacing: 2 },
      // 'ramp:broken': { weight: 1, spacing: 2 },
      // 'fork:broken': { weight: 1, spacing: 2 },
    } as Record<string, { weight: number; spacing: number }>,
    /** No two swapped tiles joined directly by a walkway (any variants). */
    noAdjacent: true,
    /** Tiles within this many cells (planar, ≤ one level up/down) of the spawn tile stay base. 1 = spawn + its direct neighbours. */
    spawnClear: 1,
    /** Districts: seeded centres spread over (x, z, tier); tiles near a centre are preferred, so variants cluster.
     *  count = max(minCount, round(swappable / perTiles)). Score = weight × theme × falloff(distance / radius) + jitter × rand.
     *  falloff = exp(-(d/radius)²), floored at `outside` so every tile can still be picked when districts fill up. */
    districts: {
      perTiles: 18, minCount: 2, radius: 1.6, outside: 0.15, jitter: 0.25,
      /** One tier counts as this many cells of distance when measuring to a district centre. */
      tierScale: 1.5,
      /** District themes: multiplier per '<type>:<variant>' (missing = 1). Each district draws one theme by weight. */
      themes: {
        mixed: { weight: 1, mult: {} },
      } as Record<string, { weight: number; mult: Record<string, number> }>,
    },
  },
  /** Pink-box void finder (src/level/voids.ts, drawn by src/level/voidMarkers.ts): deck-level holes, i.e. the open square
   *  between neighbouring tiles' arms around a lattice corner (the inner side of an L of walkways), framed by walkways on 3+ sides.
   *  Review aid: translucent pink, no collider. Headless check: scripts/voids-test.ts. */
  voids: {
    enabled: true,
    /** Soft target per seed. Up to targetCount holes need minQuality; extra ones (up to maxCount) need bonusQuality. */
    targetCount: 2,
    maxCount: 4,
    /** Quality is 0..1 (weighted mean of the parts below). */
    minQuality: 0.6,
    bonusQuality: 0.72,
    /** Framed sides needed. Each side of the hole is two half-arms (one from each tile along it); one half counts 0.5. */
    minSides: 3,
    /** Max spread of the framing deck tops, metres (ramps contribute their whole slope along the half-arm). 11 ≈ one level. */
    heightTol: 11,
    /** Box top this far under the lowest framing deck top, and box depth, metres. */
    topInset: 0.5,
    depth: 4,
    /** Clearance kept from every tile solid (piers, decks, arches, ramps, transitions): sideways (also the inset from the deck edges),
     *  below a solid, above a solid. */
    margin: 3,
    marginBelow: 6,
    marginAbove: 2,
    /** Walkway headroom kept clear over every deck, plus its own margin. */
    headroom: 7,
    airMargin: 1,
    /** Box bottom at least this far above the water. */
    waterClear: 3,
    /** When the full hole is blocked (another lattice's walkway or a transition tail crossing it), sides are trimmed in trimStep
     *  steps up to maxTrim each; the box must stay at least minSize metres across. */
    trimStep: 4,
    maxTrim: 12,
    minSize: 16,
    /** Visibility: deck viewpoints (tile centres and arm midpoints, eye 1.7 m) within visRange; visTarget clear views = full marks.
     *  openBelow (share of the footprint with nothing under it down to the water) is a quarter of the visibility part. */
    visRange: 128,
    visTarget: 10,
    /** Distance from the spawn deck (tier-0 tile at cell 0,0): closer than spawnMin is rejected; full marks up to spawnPrefer,
     *  falling to 0 over spawnFalloff more metres. */
    spawnMin: 32,
    spawnPrefer: 128,
    spawnFalloff: 256,
    /** Min plan distance between two chosen hole centres. */
    minSpacing: 64,
    weights: { enclosure: 0.45, visibility: 0.3, size: 0.1, spawn: 0.15 },
    /** Seeded tie-break noise added to quality (± jitter / 2). */
    jitter: 0.02,

    // ─── One pink zone per level (src/level/levelVoids.ts) ───
    /** true = one void per pink-zone level (levelBands); false = the plain greedy pick above (targetCount / maxCount). */
    perLevel: true,
    /** Pink-zone levels, counted from the top. */
    levelCount: 3,
    /** Each pink-zone level = a band of deck levels, as [from, to] offsets below the highest deck level of the city
     *  (0 = top). Default: top level L(top)…L(top-1), then L(top-2)…L(top-3), then L(top-4)…L(top-5). */
    levelBands: [[0, 1], [2, 3], [4, 5]] as number[][],
    /** If a band has no candidate, minSides is lowered through these steps (logged). */
    relaxSides: [2.5, 2],
    /** Draw the pink boxes (src/level/voidMarkers.ts): translucent, no collider, a floating "level n" label. */
    markers: true,
    markerAlpha: 0.35,
    /** Box tint per pink-zone level (0 = top). */
    markerColors: [[1, 0.25, 0.7], [1, 0.45, 0.8], [0.8, 0.35, 1]] as number[][],
    /** Pink-zone tile (Luke's tiles_03.skp group "Difference", exported to assets/models/pinkzone/pinkzone-tile.glb).
     *  true = each pink zone gets this tile instead of the translucent pink box: centred on the box, its flat top flush with
     *  the deck top of the zone's level, at its modelled size (squared in repair to 22 x 22 native = 44 x 44 m; was 22 x 21.7 = 44 x 43.4 m). The "Layer n" label stays.
     *  false = the old pink boxes (there is no generated monument code in the project to switch back to). */
    useTile: true,
    pinkTileSrc: 'assets/models/pinkzone/pinkzone-tile.glb',
    /** Extra scale on the pink-zone tile (1 = modelled size, same 2x as the tiles32 tiles). */
    pinkTileScale: 1,
    /** Quarter turns (clockwise from above) applied to every pink-zone tile. */
    pinkTileRotation: 0,
    /** true = the tile's invisible collider is solid (walkable top); false = no collider, like the old boxes. */
    pinkTileCollider: true,
  },
  /** Pink-zone tile variants (Luke, Dec 17).
   *  magentaBowl true = use pinkzone-tile-magenta.glb, a copy of the pink-zone tile whose bowl (the hollow inside its rim)
   *  is the orb's neon magenta #FF0090, matte; everything else is identical. false = the original pinkzone-tile.glb. */
  pinkzone: {
    magentaBowl: true,
    magentaTileSrc: 'assets/models/pinkzone/pinkzone-tile-magenta.glb',
    /** true = only ONE pink zone gets the pink-zone tile: the Layer 1 one (level 0), or if that layer has none, the highest
     *  pink zone available. Every other pink zone gets pinkzone-tile-flat.glb instead: the same tile with the bowl lifted flat,
     *  so it is the plain orange deck, flush and walkable, with no bowl (Luke, Dec 17). false = every pink zone gets the tile. */
    onlyFirst: true,
    flatTileSrc: 'assets/models/pinkzone/pinkzone-tile-flat.glb',
    /** Layer 2 yellow bowl (Luke, Dec 17): copy of pinkzone-tile-magenta.glb with the bowl in matte yellow #FFE000. */
    yellowTileSrc: 'assets/models/pinkzone/pinkzone-tile-yellow.glb',
    /** Pink-zone generation (Luke, Dec 17): a hole only qualifies as a pink zone if at least this many of the four tiles
     *  around it are flat tiles (ramps never count: they slope along the hole's side) whose deck top is exactly at the
     *  pink-zone top and that reach the hole with an arm. 0 = off. Applies to every candidate, also when levelVoids.ts
     *  relaxes minSides or falls back to the nearest candidate, so a layer with no qualifying hole gets no pink zone. */
    minSameLevelNeighbors: 3,
  },
  /** Play grid is gridSize × gridSize cells, 32 m (2 parcels) each. Tested with the Pixelwars generator: 5, 6, 7 work as-is;
   *  8 works only with gen.requireTeleporterPair / requireFairness = false (and is slow: seconds per seed);
   *  4 and 9+ find no valid level (the verticality / base-apron gates in generator.ts are tuned for 5..8). */
  gridSize: 5,
  /** true = every layout is a 180° image of itself. false = asymmetric, held to a fairness check instead. */
  symmetric: false,

  // ─── Scene footprint ──────────────────────────────────────────────
  /** Scene is parcels × parcels (16 m each). Must be ≥ 2 × gridSize. Extra parcels are empty margin. */
  parcels: 100,
  /** World Y of the middle level (L0). L-1 is one STEP (10.77 m) lower, L+1 one STEP higher. */
  altitude: 30,
  /** Lowers the whole level assembly (tiles, colliders, ramps, spawn, hold floor, fall rescue, overview focus) by this many metres.
   *  Measured before: lowest walkable deck top (collider top, tile origin + 0.5) at y 8.97, water at 1.58, i.e. 7.39 m above the water.
   *  5.586 puts it at y 3.38, 1.8 m above the 1.58 m water (clears the L0 white bowl floor at 1.78 m above 1.68 m wave crests). levels.maxHeight is lowered by the same amount so the generated stack is unchanged. */
  levelYOffset: 5.586 - BEVY_TEST_Y_OFFSET,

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
      impulse: 112, brake: 0.7, // Dec 30 2026 (Luke): dash distance doubled (was 56)
      /** Downward force held while a grounded dash is active so it follows ramps instead of launching off them. */
      stickForce: 120,
      /** Dash sound volume (0..1). Was 0.9. */
      soundVolume: 0.45,
      /** Plays the avatar 'punch' emote (upper body) on press, as in Pixelwars. */
      emote: true,
    },
    /** Roll: F key (InputAction.IA_SECONDARY) / on-screen slot. A quick forward ground roll along the avatar's facing: a full-body
     *  scene emote that carries travelM of forward root motion, then the player is moved that far as the clip ends (a full-body emote
     *  disables the explorer's character controller, so impulses cannot move the player while it plays).
     *  Its sound is Flagtag's swoosh. */
    roll: {
      enabled: false,   // roll abandoned (Dec 14 2026): false = no F handling, no roll button, no roll sound, no roll code loaded
      /** Total cooldown from the press (includes activeS). */
      cooldownS: 1.2,
      /** Length of the emote clip (15 frames at 30 fps = 0.5 s); walk / run / jump input is locked while the roll runs. */
      activeS: 0.5,
      /** Forward root motion baked into the clip (TRAVEL in scripts/emotes/make_roll_emote.py). The player is moved this far when the clip ends
       *  (less if a wall is closer; the landing height comes from a downward ray). Keep the two equal. */
      travelM: 0.8,
      /** Fallback only (the emote failed to play): the old dash-style horizontal impulse. */
      impulse: 28,
      /** Fallback only: downward force held while the impulse roll is active so it follows ramps instead of launching off them. */
      stickForce: 120,
      /** Roll sound volume (0..1). */
      soundVolume: 0.35,
      /** Full-body avatar emote played on each roll (triggerSceneEmote, loop false; the file name must end in _emote.glb). Built with the
       *  Decentraland Blender toolkit by scripts/emotes/make_roll_emote.py + fix_emote_glb_v4.py: a 15-frame (0.5 s) low ground forward
       *  roll with 0.8 m of forward root motion. */
      animation: 'assets/animations/roll3_emote.glb',
      /** Comparison test: set to 'assets/animations/refbackflip_emote.glb' and F just plays that marketplace backflip (local testing only,
       *  gitignored, do not deploy) with none of the roll logic. '' = off (normal roll). */
      testAnimation: '',
    },
    /** Burst UI only. Its effect in Pixelwars is a team paint shockwave + knockback, which Labyrinthia has no systems for,
     *  so the slot is shown dimmed and does nothing (and is hidden entirely while enabled is false, so the Roll slot sits next to Dash). No key is bound to it. */
    burst: { enabled: false, cooldownS: 8 },
    /** Overview (top-down) camera. Key 4 toggles; while open 1 / 2 zoom, 3 rotates 90°. Scales are "metres of view" at 60° fov
     *  Zoom steps copied from Cryocene topDownCamera.ts (Dec 17 2026): desktop 7/29/60/84/118, opens at 29; mobile 5/11.67/18.33/25, opens closest. */
    overview: { desktopScales: [7, 29, 60, 84, 118], desktopDefault: 29, mobileScales: [5, 11.67, 18.33, 25] },
  },

  // ─── Water (ported from Flagtag; src/client/water.ts) ─────────────────────────
  water: {
    /** false = no water, splashes, sound or tint at all. */
    enabled: true,
    /** Mean surface height (world Y). Piers are carried down to y = 0, so 1.58 (Flagtag's depth over its floor) leaves the bottom
     *  1.6 m of every pier in the water and everything from the lowest deck (y 30) up well clear of it. */
    y: 1.58 + BEVY_TEST_Y_OFFSET,
    /** true = after each level build (and every seed change) the water is raised to sit under the deck set by underDeck below
     *  the top, with the same gap it has now under the lowest deck top (src/level/waterLevel.ts). false = always the fixed y above. */
    followLayer3: true,
    /** Deck the water sits under, counted down in deck levels from the top deck: water y = that deck's top surface - the gap
     *  the old water (y 1.58) had under the lowest deck top (1.5 m). 3 = bottom deck of Layer 2 (Layer 2 = levelBands[1] [2, 3]);
     *  4 = top deck of Layer 3. Only used when followLayer3 is true. */
    /** LAB-71 (Luke, Dec 18): 1 = under the bottom deck of Layer 1 (top - 1), so at the start only the Magenta band [0, 1] is dry
     *  and Yellow [2, 3] / Green [4, 5] / the white finish are underwater. Matches peakFirst.waterUnderDeck. */
    underDeck: 1,
    /** Extra metres the water is lowered on top of the height above (src/level/waterLevel.ts), so it no longer shows inside the
     *  round hollow in the top of the pink-zone tile. The hollow bottom is 1.6 native = 3.2 m under the tile top (a closed bowl,
     *  not a hole); 2.2 puts the water 3.7 m under the deck top, 0.5 m below the hollow bottom. 0 = old height. */
    extraDrop: 0.6,
    /** 'square' = water covers the parcel bounds edge to edge (inset 0.5 m). 'circle' = the Pixelwars / Flagtag disk inscribed in the scene. */
    shape: 'circle' as 'square' | 'circle',
    /** Side of the square / diameter of the circle in metres. 0 = fit the scene (parcels × 16 = 768 m, minus 0.5 m inset baked in).
     *  Smaller values shrink the baked mesh (texture stretches). */
    size: 0,
    /** Height multiplier for the 0.10 m ripples (0 = flat). */
    waveScale: 1,
    /** false = a flat plane with the scrolling normal only (no morph clip). */
    waves: true,
    /** Billboard splashes while moving through the surface (local player only, as in Flagtag). */
    splashes: true,
    ripples: true,
    /** Shoreline waves where water meets the orange traversal tiles (src/client/waterLap.ts). */
    lap: {
      enabled: true,
      /** Still strips with a scrolling picture (client/waterLapScroll.ts, Luke Jan 1). false = the older moving pieces. */
      scroll: true,
      /** Strips per edge, narrow to wide, all from the wall (m). Where they overlap they add up: about 0.8, 0.55 and 0.25. */
      layers: [{ width: 1.5, alpha: 0.55 }, { width: 2.5, alpha: 0.4 }, { width: 3.5, alpha: 0.25 }],
      /** Farther away than detailM one strip per edge will do; beyond scrollRangeM there is none. It fades over the last quarter. */
      farLayer: { width: 2.5, alpha: 0.6 },
      detailM: 45,
      scrollRangeM: 120,
      /** Size of assets/images/water-lap-scroll.png in the world (m): along the shore, and out from it. It slides once per cycleS. */
      pictureAlong: 23,
      pictureOut: 3.2,
      /** At most this many strips and corners. */
      scrollPool: 260,
      /** Pieces made at the start, before any is needed. */
      stock: { strips: 190, curves: 60 },
      /** Pooled shoreline tiles (each carries waves wave planes). Only the nearest edges to the player are shown. */
      pool: 60,
      /** Quarter-arc corner wraps (each corner uses waves x 2 cross-faded atlas frames). */
      cornerPool: 24,
      /** Shoreline water-ring pool (idle pulses and the drain cadence). */
      drainRings: 8,
      /** Staggered waves per shoreline tile: one emerges at the wall while earlier ones travel out. */
      waves: 2,
      /** Seconds for one wave to travel from the wall out and dissolve (idle / draining). */
      cycleS: 9.0,
      drainCycleS: 4.0,
      /** Distance of a new-born wave from the wall, metres. */
      startDist: 0.2,
      /** How far a wave travels outward, metres (idle / draining). */
      travel: 3.2,
      drainTravel: 3.65,
      /** Wave band depth across the ribbon, metres (idle / draining). Sized so the thick organic
       *  foam ribbons in water-lap.png (~0.19 m, make-water-lap.py BAND_M) render unclipped. */
      band: 1.3,
      drainBand: 1.55,
      idleAlpha: 0.8,
      drainAlpha: 0.95,
      /** Metres from the player within which shoreline pieces are assigned. */
      rangeM: 150,
      /** Distance fade: full alpha inside fadeStart * rangeM, fading to 0 at rangeM. */
      fadeStart: 0.75,
      /** Length of one staggered shoreline tile, metres. */
      tileM: 23,
      idleRingEveryS: 2.1,
      drainRingEveryS: 0.62,
    },
    orbSplashSrc: 'assets/sounds/orb-splash.mp3',
    orbSplashVolume: 0.72,
    /** Looped wade sound while moving through the surface. */
    sound: true,
    volume: 0.5,
    /** Blue full-screen tint while the head is under the surface. */
    underwaterTint: true,
    /** Walkable sea bed at floorY (invisible to the pier extension boxes, which end at 0). OFF by default: with no floor the
     *  water never blocks anything and the normal fall rescue (fallRescue / respawnDrop) still pulls you back.
     *  ON: you land in the shallows and can wade, and wadeRescueS seconds standing in it puts you back on the last deck. */
    floorCollider: false,
    floorY: 0 + BEVY_TEST_Y_OFFSET,
    wadeRescueS: 8,
    /** Pixelwars ocean ambience (assets/sounds/ocean.mp3): always playing, global, looping. Separate from the wade sound above. */
    ambience: true,
    /** Pixelwars OCEAN_AMBIENCE_VOLUME. */
    ambienceVolume: 0.2,
    /** true = Pixelwars' sea, static (no waves): its swell meshes at their flat base pose, the flat rim fading to the horizon
     *  colour, and its two haze rings (fog) just inside the parcel edge. Built for 80 x 80 parcels (1280 m); scaled to the scene.
     *  false = the old Labyrinthia water (shape / waves above). */
    pixelwarsSea: true,
    /** Pixelwars sea motion: 'calm' (default) = flat, still water; 'waves' = Pixelwars' looping swell clip.
     *  Calm keeps the clip but gives it weight 0, because the clip's first frame is already wavy. */
    seaMotion: 'calm' as 'calm' | 'waves',
    /** Core loop (Luke, Dec 17): the magenta orb resting in the magenta bowl drains the water by this many deck levels
     *  (1 level = STEP, 21.53 m; 3 = 64.6 m). Removing the orb (pickup) brings it back up. src/client/water.ts. */
    /** LAB-71 (Luke, Dec 18): 2 = one 2-level layer band per drain, so each drain uncovers exactly the next band
     *  (Magenta -> Yellow [2, 3], Yellow -> Green [4, 5]). The 3rd (green) drain always goes all the way down to water.y (1.58 m)
     *  to uncover the white finish bowl (src/client/water.ts setWaterDrainStage). */
    drainLevels: 2,
    /** Seconds for a full drain (ease in-out). A reversal mid-way scales with the distance left. */
    drainS: 9,
    /** Seconds for a full refill back to the normal height (ease in-out). */
    refillS: 9,
  },

  // ─── Lilypads (Flagtag LilyPad_01; src/client/lilypads.ts) ───────────────────
  lilypads: {
    enabled: true,
    /** Target number of pads on square water (fewer if the spacing cannot fit them). Circular water scales this by area. */
    count: 520,
    /** Equally likely draws for a 44 m bay, whether open or walled. */
    bayCounts: [0, 1, 1, 2, 2, 3],
    /** Pad diameter range in metres (a pad is about 0.82 m across at scale 1). Was 2-4 m; the max is now 5x that (Luke, Dec 17). */
    diameterMin: 2,
    diameterMax: 4.5,
    /**
     * Size mix, placed largest band first so the big pads find room. share = fraction of count.
     * small = the old 2-4 m pads, medium about 1-2x those, large 2-3x, hero 3-5x (up to 20 m).
     */
    bands: [
      { diameterMin: 3.6, diameterMax: 4.5, share: 0.12 },
      { diameterMin: 2.8, diameterMax: 3.6, share: 0.28 },
      { diameterMin: 2.0, diameterMax: 2.8, share: 0.60 },
    ],
    /** Pads wider than this (m) stop getting thicker: their Y scale stays at this diameter's scale, so big pads stay flat. */
    thicknessCapDiameter: 4,
    /** Minimum gap (m) between the edges of two pads, so pads never touch or clump. */
    minGap: 3,
    /** Gap (m) kept between a pad and the tile geometry at the water level. */
    pierGap: 1,
    /** 0 = scatter from the level seed (changes with each new level). Any other value = fixed scatter. */
    seed: 0,
    /** Gentle up/down bob as in Flagtag (±0.06 m), per pad. */
    bob: true,
    /** Maximum dip in metres on a jump landing. Zero disables the dip. */
    landingDip: 0.085,
    /** Walkable colliders on the pads (the model's invisible LilyPad_01_collider node, physics + pointer, as in Flagtag). */
    colliders: true,
    /**
     * Broad lily pad drift GLBs (assets/models/LilyPad_01/LilyCluster_*.glb): 11-22 varied-size pads each, no flowers.
     * One entity per drift; its invisible LilyCluster_collider node is walkable when lilypads.colliders is on.
     * No per-pad bob; sea drifts hang under the same root as the ambient pads so they follow the live water height.
     */
    clusters: {
      enabled: true,
      /** Target number of cluster entities in total (cisterns + sea). Each broad drift holds 11-22 pads. */
      count: 150,
      /** Upper bound on clusters placed inside all continuous cistern pools together. */
      cisternMax: 56,
      /** Cistern clusters per 1,000 m2 of cistern water (before cisternMax). */
      cisternPer1000m2: 4.0,
      /** Share of the sea clusters that drift along pier / wall shorelines or around big stepping pads (rest = open water). */
      shoreShare: 0.45,
      /** Share of the shoreline clusters that gather around big stepping pads instead of pier / wall edges. */
      padShare: 0.3,
      /** How far (m) a shoreline cluster may drift out from the pier / wall edge or the stepping pad edge. */
      shoreReach: 14,
      /** Uniform scale range of a cluster (1 = modelled size: small ~13 m, med ~16 m, long ~23 m, broad ~19 m, wide ~22 m). */
      scaleMin: 0.9,
      scaleMax: 1.05,
      /** Relative pick weights of the five drift models. */
      weights: { small: 2, med: 2.5, long: 2, broad: 2.5, wide: 2 },
      /** Gap (m) kept between any pad in a cluster and piers, walls, city buildings and other clusters. */
      gap: 0.6,
      /** Extra spacing (m) between neighbouring drifts on the sea, so coverage spreads out instead of clumping. */
      spread: 10,
    },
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
  // ─── Dense peak prototype (src/level/shift.ts, src/level/peak.ts) ───
  peak: {
    /** true = the top tiers stay inside a shrinking footprint around one centre (radius cap). false = old generation, unchanged. */
    enabled: false,
    /** true = ALSO use the old seed-retry path (src/level/peak.ts: skip seeds whose Layer 1 is not one piece). Keep false. */
    retry: false,
    /** First tier held inside the footprint (tier 0 = base network; tiers 0..5). 3 = the last three tiers. */
    fromTier: 3,
    /** Footprint radius in cells (64 m) for tier fromTier, fromTier+1, ... (last value repeats). */
    radiusCells: [4.5, 4, 3.5] as number[],
    /** Transition tiles may sit this many cells outside the footprint (they join the loop to the tier below). */
    transitionSlack: 0.75,
    /** If no loop fits inside the cap, retry that tier with the radius multiplied by this (1 = skip), then unconstrained. */
    relaxFactor: 1.5,
    /** Validate: Layer 1 (top band, CONFIG.voids.levelBands[0]) must be one connected piece. */
    requireConnected: true,
    /** Validate: at least this many flat tiles on the top deck. */
    minTopFlat: 3,
    /** Seeds tried (start seed, +1, ...) for the peak check before giving up and keeping the best one. */
    maxSeedTries: 40,
  },

  // ─── Peak-first Layer 1 (src/level/shift.ts planPeak / connectPeak) ───
  /** Luke, Dec 17: a small Layer 1 ABOVE the stack; today's structure becomes Layer 2. Placed in the two cell rows just outside
   *  the tier bounds on one (seeded) side, so Layer 2 is generated exactly as before and shares no pier column with it;
   *  then joined down to Layer 2 (L5-L7) by a shortest walkway of new tiles.
   *  Two 2×2 rings of flat tiles, L8 (deck top 175.35 m) and L9 (196.89 m), joined by a ramp, plus a ramp down to an L7
   *  landing. Each ring frames a 4-sided pink-zone hole. levels.maxHeight stays 190 so Layer 2 itself is generated as before.
   *  false = today's level, unchanged. */
  peakFirst: {
    enabled: true,
    /** Water sits under this deck, counted down from the top deck (1 = under L8: 173.25 m; drainLevels 3 → 108.65 m).
     *  CONFIG.water.underDeck applies when this is off or a seed got no Layer 1. */
    waterUnderDeck: 1,
    /** Lowest deck level the walkway down to Layer 2 may use (L5 deck top 110.75 m, dry after the drain). */
    minConnectLevel: 5,
    /** Max new tiles in that walkway. */
    maxConnect: 14,
    /** Layer 1 placements tried (new side / offset each) until one can be joined to Layer 2. */
    tries: 16,
  },

  // ─── Peak stamp (src/level/peakStamp.ts): post-generation compact peak ───
  peakStamp: {
    /** true = after normal generation, stamp one compact peak and join Layer 1 into one piece. false = unchanged generation. */
    enabled: false,
    /** Core = Layer 1 tile with most Layer 1 tiles within this many cells. */
    coreRadius: 2.5,
    /** Summit search radius around the core, cells. */
    searchRadius: 3,
    /** Max shoulder-height tiles filled in around the summit / core. */
    fillMax: 6,
  },

  /** Falling more than this below the last deck you stood on puts you back on that deck (nearest tile centre). */
  fallRescue: 50,

  // ─── Drowning meter while swimming (src/client/drown.ts), ported from Flagtag waterSystem.ts ───
  drown: {
    enabled: true,
    /** Seconds of air while swimming (Flagtag DROWN_TIME 5). */
    airS: 5,
    /** Seconds out of the water before air starts refilling (Flagtag RECHARGE_DELAY 5). */
    rechargeDelayS: 5,
    /** Seconds to refill from empty to full once refilling starts (Flagtag RECHARGE_TIME 5). */
    rechargeS: 5,
    /** Death sequence length: fade to black, teleport to spawn, fade back (Flagtag uses 10 s with a countdown). */
    deathS: 3,
    fadeInS: 1.5,
    fadeOutS: 0.8,
    /** Seconds after respawn before air can drain again (Flagtag 2). */
    cooldownS: 2,
  },


  // ─── Swim emote (src/client/swim.ts) ───
  swimEmote: {
    /** true = play the breaststroke loop while swimming; stopped when leaving the water. false = no swim emote. */
    enabled: true,
    /** Breaststroke loop, 38 frames at 30 fps (1.27 s), in place, starts and ends on the glide pose. Built with the
     *  Decentraland Blender toolkit by scripts/emotes/make_swim_emote.py. The file name must end in _emote.glb. */
    src: 'assets/animations/swim_emote.glb',
    /** true = upper body only (AvatarMask.AM_UPPER_BODY), so it keeps playing while you swim: a full-body emote is cut as soon
     *  as the player moves. false = full body, which only shows while standing still in the water. */
    upperBodyOnly: true,
    /** Full-body tread-water loop played while standing still in the water (1.8 s, seamless). Moving switches back to the
     *  upper-body breaststroke. Built by scripts/emotes/make_swim_idle_emote.py. '' = no idle emote. */
    idleSrc: 'assets/animations/swim_idle_emote.glb',
    /** Horizontal speed (m/s) below which the swimmer counts as standing still (idle tread), after a 0.25 s debounce. */
    idleSpeedThreshold: 0.3,
    /** Bob while swimming: the invisible swim floor rises and falls between its base height and +2 x this (m).
     *  0.05 gives a 0.10 m bob. 0 = no bob. */
    bobAmplitude: 0,
    /** Seconds per bob cycle (matches the ~1.3 s breaststroke loop). */
    bobPeriodS: 1.3,
  },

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
  // --- The key (src/level/keyOrb.ts) ---
  /** First step: one blue glowing orb on a random flat tile above the water line. Spot is seeded from the level seed (same for all players). No pickup yet. */
  key: {
    enabled: true,
    /** Sphere diameter, metres. 0.6 since the pickup (was 1): the two-hand overhead hold and the pickup clip are built for a
     *  0.6 m ball (a 1 m ball is wider than the avatar's arm span overhead). Changing it needs the emotes rebuilt. */
    diameter: 0.8,
    /** Extra lift of the orb above resting on the deck, metres. 0 = on the ground, sphere bottom flush with the deck top. */
    hover: 0,
    /** Deck top must be at least this far above the water, metres. */
    minAboveWater: 0,
    /** Tiles whose centre is closer than this to the Layer 1 spawn are skipped, metres. */
    spawnClear: 64,
    color: [1.0, 0.0, 0.565] as number[], // neon magenta #FF0090 (Luke, Dec 17; was blue [0.15, 0.45, 1])
    /** Emissive strength. Low so it reads as a blue ball, not a glowing light (was 3). */
    glow: 0.25,
    /** Dark outline like the level tiles' inverted-hull 'outline' mesh, thinner (Luke, Dec 17). width = outline thickness in metres. */
    outline: { enabled: true, src: 'assets/models/key-orb-outline.glb', width: 0.035 },
    /** true = solid sphere MeshCollider on the physics layer, so the player can't walk through it. */
    collider: true,
    /** Subtle spin, degrees per second. 0 = none (default: the orb sits still on the deck). */
    spinDegPerSec: 0,
    /** Pickup / drop: F (InputAction.IA_SECONDARY) near the orb, the avatar crouches, grabs it with both hands and holds it
     *  overhead; F again puts it down in front (keyOrb.ts).
     *  Emotes: scripts/emotes/make_key_emotes.py (headless Blender + DCL toolkit). Local player only, no sync. */
    pickup: {
      enabled: true,
      /** F reach: horizontal distance from the player to the orb centre, metres. */
      maxDistance: 3,
      /** F reach: max height difference between the player's feet and the orb's deck, metres. */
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
      /** Full-body pickup clip, 37 frames at 30 fps (1.23 s): crouch, grab, lift, overhead. */
      pickupSrc: 'assets/animations/key_pickup_emote.glb',
      /** Upper-body masked loop (1.03 s): both hands holding the orb over the head, legs free to walk / run. */
      holdSrc: 'assets/animations/key_hold_emote.glb',
      /** Seconds after the pickup clip starts when the orb is attached overhead and the hold loop starts (frame 33). */
      pickupS: 1.1,
      /** The player is moved this far from the orb centre (facing it) before the clip; the clip is built for 0.68 m. */
      standDist: 0.68,
      /** Lift above the deck for that movePlayerTo, metres. */
      standLift: 0.02,
      /** movePlayerTo duration (s) for the step to the orb; also the wait before the clip. 0 = instant snap. */
      approachS: 0.25,
      /** Fast jump-to-hands pickup (Luke, Dec 17, "what if it jumps to your hands up?"): seconds for the orb to arc from its
       *  resting spot up into the raised hands. No movement lock / step to the orb / bend-down clip any more. */
      jumpS: 0.3,
      /** Extra height of the parabolic arc at its peak (mid-jump), metres, so the orb pops slightly above the hands. */
      jumpArc: 0.35,
      /** Unused since the jump-to-hands pickup (kept for reference). */
      lockMovement: false,
      /** Where the held orb is attached: 'hand' = right-hand bone (bobs with the walk / idle animation, default),
       *  'head' = head bone (also bobs, steadier), 'position' = avatar root (old behaviour: no bob, drew ~0.57 m low). */
      holdAnchor: 'head' as 'nametag' | 'hand' | 'head' | 'position',
      /** Held orb centre height above the feet, metres. Used for the end of the pickup lift and the start of the drop,
       *  whichever anchor is used. 2.35: head-anchor test (Dec 17) with the centre at ~2.70 floated ~0.35 m above the palms. */
      heldCenterY: 2.4,
      /** 'head': which local axis of the head bone points up in game: 1 = +Y, 2 = -Y, 3 = +Z, 4 = -Z, 5 = +X, 6 = -X. */
      headUpAxis: 1,
      /** 'head': distance along that axis, metres. Head bone ~1.72 above the feet on the rig, held centre ~2.35. */
      headDist: 0.68,
      /** 'nametag': vertical offset of the orb centre from the nametag anchor, metres (x = z = 0). Start -0.20: nametag centre
       *  measured ~2.57 m above the feet in Luke's rear-view screenshot, held orb centre wanted ~2.35 m. Tune with key 2. */
      nametagOffsetY: 0.15,
      /** 'nametag': assumed nametag centre height above the feet, metres (from the same screenshot). Only used so the pickup
       *  lift ends and the drop starts at the held height. */
      nametagHeight: 2.57,
      /** 'hand': orb centre in the right-hand bone's frame, metres [x, y, z]. Sampled from key_hold_emote.glb: puts the
       *  0.6 m orb centred between the palms, bottom on them. z negated (-0.146): the explorer's hand anchor uses the
       *  mirrored z of the glTF bone frame (with +0.146 the orb sat in front of the face). Tune here if it sits off. */
      holdOffset: [-0.204, 0.258, -0.146] as number[],
      /** Held-orb placement candidate, 1-based: 1-48 = every signed axis permutation of the measured hand-frame offset
       *  [-0.204, 0.258, 0.146] on the right-hand anchor (2 = the current z-flipped one), 49-51 = head anchor, 52 = position anchor. */
      holdMapIndex: 2,
      /** TEMP debug: while holding, key 2 raises the nametag offset 5 cm (Shift+2 lowers) and the value is shown on screen. */
      debugCycle: false,
      /** 'head': orb centre in the head bone's frame, metres [x, y, z] (head bone at 1.716, orb centre 2.245). */
      headOffset: [0, 0.532, 0.107] as number[],
      /** 'position' only: held orb centre above the feet, metres (rig: palms 1.95 + 0.3 radius = 2.245) ... */
      holdY: 2.245,
      /** 'position' only: extra lift, metres (the root anchor drew the orb ~0.57 m low in game). */
      holdLift: 0.65,
      /** Held orb forward offset, metres (position anchor and the drop start). */ holdFwd: 0,
      /** true = the beacon follows the player while carried; false = hidden once picked up. */
      beaconWhileHeld: false,
      /** Drop (Luke, Dec 17): no put-down clip any more; F releases the orb to fall under gravity (src/systems/gravity.ts).
       *  dropSrc / dropS / dropBlendS / dropDist are unused now (key_putdown_emote.glb kept in assets). */
      dropSrc: 'assets/animations/key_putdown_emote.glb',
      dropS: 1.23,
      /** Release point this far in front of the player, metres, so the falling orb clears the head. */
      dropForward: 0.45,
      /** Gravity, m/s^2 (Flagtag flag / trap drops use 15). */
      gravity: 22, // bowling-ball weight (Dec 22; was 15)
      /** Pickup / drop sounds: pickup = Cryocene assets/sounds/droplogs.mp3 (log knock, trimmed to 0.5 s); drop = Flagtag drop.mp3. */
      sounds: {
        enabled: true,
        /** Achievement chime (Luke, Dec 17, "swap its pick up sound to something more achievement like"): synthesized
         *  ascending bell arpeggio C5-E5-G5-C6, 0.65 s (scripts/sounds/make_orb_pickup_chime.cjs). Old key_pickup.wav kept. */
        pickupSrc: 'assets/sounds/orb-pickup-chime.wav',
        dropSrc: 'assets/sounds/key_drop.mp3',
        pickupVolume: 1.0,
        dropVolume: 0.5,
      },
      /** Seconds to blend the orb from the held position into the reversed hand path. */
      dropBlendS: 0.25,
      /** The orb is put down this far in front of the player, metres. */
      dropDist: 0.68,
      /** A deck under the drop point counts only if it is within this height of the player's feet, metres. */
      dropDeckReach: 1.5,
      /** On-screen F prompt (src/client/keyPrompt.tsx, Pixelwars hotbar chip style). */
      prompt: {
        enabled: true,
        keyLabel: 'F',
        pickupText: 'Pick up',
        dropText: 'Drop',
        /** Label chip while nothing is in range (the F slot stays visible, idle). */
        idleText: 'Interact',
      },
    },
    /** Hold-F charge-to-throw with burnout (Luke, Dec 17, Flagtag blue boomerang charge/burnout model). */
    throw: {
      enabled: true,
      /** Quick-tap threshold (s): releasing F sooner than this performs a normal drop in front of you. */
      tapThresholdSec: 0.15,
      /** true = holding F past a full charge drops the orb and staggers the player. Off: a full charge just waits for the release (Luke, Jan 2). */
      burnout: false,
      /** Seconds to a full charge, matching Flagtag CHARGE_TIME_SEC = 1.5. */
      chargeTimeSec: 1.5,
      /** Peak / sweet-spot charge fraction (1.25 / 1.5), matching Flagtag CHARGE_PEAK. */
      peakFraction: 1.25 / 1.5,
      /** Red burnout flash duration on the UI (ms), matching Flagtag BURNOUT_FLASH_MS = 400. */
      burnoutFlashMs: 400,
      /** Brief fumble self-stagger on burnout (s). */
      burnoutStaggerSec: 0.6,
      /** Ballistic throw horizontal speed (m/s): light charge -> full charge (~8 m -> ~38 m flat range). */
      minSpeed: 12,
      maxSpeed: 37, // bowling-ball: faster, flatter launch keeps the range with heavier gravity
      /** Ballistic throw initial upward loft (m/s): light charge -> full charge. */
      minUpSpeed: 3.8,
      maxUpSpeed: 9, // bowling-ball: lower, less floaty arc
      /** Ballistic gravity (m/s^2). */
      gravity: 22, // bowling-ball weight (Dec 22; was 18)
      /** Safety cap on ballistic flight time (s) so a thrown orb can never hang forever. */
      maxFlightSec: 15,
      /** Charge sound copied untouched from Flagtag assets/sounds (Luke, Dec 17). Same playback as Flagtag
       *  src/systems/projectile/sound.ts: charge = charge.mp3 once from F-down (no loop, volume 0.25, pitch 0.6), stopped on
       *  release / cancel / burnout. Flagtag has no burnout sound (charge just stops).
       *  Throw sound (Luke, Dec 17, "remove the fire sound and replace it with a satisfying clogck sound"): Flagtag release.mp3
       *  removed; every charged throw release plays the synthesized hollow "clogck" orb-throw-clogck.wav
       *  (scripts/sounds/make_orb_throw_clogck.cjs), pitch rising slightly with charge. Quick tap-drops keep the drop sound. */
      sounds: {
        enabled: true,
        chargeSrc: 'assets/sounds/charge.mp3',
        chargeVolume: 0.25,
        chargePitch: 0.6,
        releaseSrc: 'assets/sounds/orb-throw-clogck.wav',
        releaseVolume: 0.5,
        /** Throw sound pitch: light charge -> full charge. */
        releasePitchMin: 0.94,
        releasePitchMax: 1.12,
      },
    },
    /** Ball roll & bounce physics (Luke, Dec 17, "can we give the ball roll physics?").
     *  Unified simulation for charged throws, burnout fumbles, midair drops, and tap-drops on slopes/bowls. */
    roll: {
      enabled: true,
      /** Vertical restitution on landing bounce (0 = dead stop, 1 = elastic). */
      bounceRestitution: 0.15, // bowling ball: dull thud, tiny hop (was 0.45)
      /** Horizontal velocity retention on each bounce impact (0..1). */
      bounceHorizDamp: 0.78, // keep rolling momentum through the small hop (was 0.85)
      /** Minimum normal impact speed (m/s) to bounce; slower impacts transition straight into rolling. */
      minBounceSpeed: 2.2, // slower impacts go straight into rolling (was 1.4)
      /** Horizontal restitution when ricocheting off steep walls / piers / parapet curbs. */
      wallRestitution: 0.3, // heavy dull deflection off walls, keeps tangent momentum (was 0.6)
      /** Rolling deceleration on flat decks (m/s^2). */
      flatFriction: 2.8, // long smooth roll with real momentum (was 3.4)
      /** Extra linear velocity damping while rolling (1/s). */
      rollDrag: 0.22, // was 0.25
      /** Extra damping inside a concave bowl (1/s) so the orb settles smoothly into the center without orbiting endlessly. */
      bowlDamp: 3.2,
      /** Multiplier on gravity projected along slopes (ramps & bowls). */
      slopeGravityMult: 1.3, // heavy pull down ramps, heavy resistance uphill (was 1.0)
      /** Surface normal.y above this is treated as flat ground (not a slope). */
      flatNormalY: 0.985,
      /** Max vertical drop (m) followed continuously while rolling before detaching into an airborne fall off a ledge. */
      stepDownTol: 0.6,
      /** Speed (m/s) below which a rolling orb on flat ground or bowl center settles to sleep (zero per-frame raycasts). */
      sleepSpeed: 0.12, // was 0.15
      /** Safety cap on total active physics simulation time (s). */
      maxSimSec: 25,
    },
    /** Layer 2 (Luke, Dec 17): when the water drains to Layer 2, the Layer 2 pink zone becomes a yellow bowl and a yellow orb
     *  with a yellow beacon appears on a dry Layer 2 tile. The yellow orb seated in the yellow bowl hides its beacon.
     *  drainOnSeat true: the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
    layer2: {
      enabled: true,
      color: [1.0, 0.878431, 0.0] as number[], // vivid yellow #FFE000
      beaconColor: [1.0, 0.878431, 0.0] as number[], // vivid yellow #FFE000
      yellowTileSrc: 'assets/models/pinkzone/pinkzone-tile-yellow.glb',
      /** true = the yellow orb seated in the yellow bowl drains the water another drainLevels (Layer 2 -> Layer 3). */
      drainOnSeat: true,
    },
    /** Layer 3 (Luke, Dec 17): once the yellow orb is seated and the water has drained to Layer 3, the Layer 3 pink zone becomes
     *  a green bowl and a green orb with a green beacon appears on a dry Layer 3 tile. The green orb seated in the green bowl
     *  hides its beacon. drainOnSeat true: it also drains the water a 3rd time (Layer 3 -> Layer 4 water, never below y = 0). */
    layer3: {
      enabled: true,
      color: [0.0, 0.901961, 0.356863] as number[], // neon green #00E65B
      beaconColor: [0.0, 0.901961, 0.356863] as number[], // neon green #00E65B
      greenTileSrc: 'assets/models/pinkzone/pinkzone-tile-green.glb',
      /** true = the green orb seated in the green bowl drains the water a 3rd time (Layer 3 -> Layer 4 water). */
      drainOnSeat: true,
    },
    /** Bluish beacon like the Pixelwars star beacon (Pixelwars src/client/starOrb.ts): two Y-billboard planes with the
     *  gradient / alpha textures (assets/images/key-beacon-*.png, copied from Pixelwars), pulsing, no collider. */
    beacon: {
      enabled: true,
      /** Warm gold (Luke, Dec 17; was blue [0.1, 0.4, 1]). Textures are white, so the colour comes from the material. */
      color: [1.0, 0.0, 0.565] as number[], // neon magenta #FF0090 (Luke, Dec 17; was gold [1.0, 0.75, 0.2])
      /** World Y the beacon top reaches, whatever the orb's deck height (tall enough to show above the highest walkways, ~155 m;
       *  below the haze top ~239 and the 330 m scene limit). Pixelwars star beacon height was a fixed 6.75 m. */
      topY: 325 + BEVY_TEST_Y_OFFSET,
      innerWidth: 0.3,
      outerWidth: 1.0,
      /** Beacon bottom above the deck top, metres. */
      baseY: 0.25,
      innerAlpha: 0.7,
      outerAlpha: 0.35,
      /** Brightness (Flagtag's beacon uses 3.0 / 2.0; Pixelwars star 0.55 / 0.28). */
      innerEmissive: 3.0,
      outerEmissive: 2.0,
      pulseSpeed: 2.5,
      pulseRange: 0.15,
      /** Seconds of eased fade-in when it appears. */
      fadeIn: 0.5,
    },
  },

  /** Seed maze test (design/seed-maze.md): four small seeds with gates that swap the world in place.
   *  true = play the test instead of the daily game. Keep false for any deploy of the daily game. */
  seedMaze: {
    enabled: true,
    /** Which maze of src/data/seedMazes.json, 1 to 12. Each is made of the upper parts of four finished daily levels. */
    maze: 1,
    /** Glow of a gate's d20 and of its edges. Above about 1 the colour washes out to white and no longer shows which seed it is. */
    d20Glow: 0.25,
    d20EdgeGlow: 0.8,
    /** The exit: a white d20 with a white beacon. */
    exitGlow: 0.35,
    exitEdgeGlow: 1,
    /** Gliding cannot skip a lesson: what is not open yet is under water, or in another seed. */
    doubleJump: true,
    gliding: true,
    /** Decentraland's own movement values, set on land so that nothing else (a smart wearable, a swim) changes them. */
    movement: { walkSpeed: 1.5, jogSpeed: 8, runSpeed: 10, jumpHeight: 1, runJumpHeight: 1.5, doubleJumpHeight: 2, glidingSpeed: 6, glidingFallingSpeed: 1, hardLandingCooldown: 0.75 },
    /** The leaderboard: show = rows, maxSpeed = m/s in a straight line above which a drain cannot be real (running is 10),
     *  note = 'Level 1 complete' on screen after a drain. */
    board: { show: 10, maxSpeed: 40, note: true },
    /** Towers lift you up through their roof, as in the daily game, once their floor is above the water. The light stays inside the tower. */
    updrafts: true,
    /** Only the level you are in stands in the world. The one behind a gate is built piecesPerFrame models and colliders a frame once you are within
     *  buildM metres of the gate, and taken out again as slowly when you are more than dropM from every gate to it (Luke, Jan 2). */
    stream: { buildM: 90, dropM: 120, /** One behind another gate than the nearest goes sooner. */ otherM: 75, piecesPerFrame: 24 },
    /** Lily pads that change colour in one frame after a swap, nearest first. Each is a model that the Explorer swaps. */
    padsPerFrame: 6,
    /** true = charging a throw stops running and jumping, as in the daily game. */
    throwSlows: false,
    /** The five orbs in order, each with its bowl: id = the hotbar icon, color = the daily orb's. */
    orbs: [
      { id: 'magenta', color: [1, 0, 0.565] },
      { id: 'cyan', color: [0, 0.85, 1] },
      { id: 'violet', color: [0.66, 0.33, 0.97] },
      { id: 'green', color: [0, 0.901961, 0.356863] },
      { id: 'yellow', color: [1, 0.878431, 0] },
    ] as { id: 'magenta' | 'cyan' | 'violet' | 'green' | 'yellow'; color: number[] }[],
  },

  // ─── Hand-placed puzzle prototype (LAB-74, Luke Dec 18) ──────────────────────
  /** enabled: true = build the fixed hand-placed 4-layer prototype arena (src/level/prototypeLayout.ts) instead of the
   *  procedural maze, for playtesting the per-orb water drain + spatial puzzle. enabled: false = normal procedural generation. */
  prototypeLayout: {
    expedition: true, // false replays the original daily layout with Dash available at spawn
    enabled: true,
  },

  // ─── Cisterns (arch-infill walls, Dec 20) ──────────────────────────────────
  /** Fully framed deck holes walled with assets/models/archinfill/arch-infill.glb. Sites are checked against all
   *  decks, piers and landmarks before the plan is accepted. Neighbouring holes on the same deck join into one
   *  larger cistern, up to maxHoles, with walls only on the outer arches. Each keeps its own water plane when the level
   *  water drains. Bowl holes are skipped. Body colour is CONFIG.tileColor (terracotta), same as the tiles. */
  // ─── City infill buildings (experimental, branch exp/city-infill) ─────────────
  /** Blank-capped arched buildings in the pockets between paths, plus arch-infill walls under bowls and pedestals.
   *  Roofs are pinkzone-tile-flat.glb (no water, walkable). Walls that would cut a lower undercrossing are shortened
   *  to stop above it, or skipped. Roof heights vary by roofWeights so the skyline is not flat. */
  cityBuildings: {
    enabled: true,
    /** Most existing framed courtyards capped flush at their rim level. */
    maxCourtyards: 24,
    /** Most newly assembled multi-tile buildings (2x2 rings and 2x3 / 3x2 masses). */
    maxAssembled: 18,
    /** New assembled buildings stay within the maze bounding box grown by this many cells. */
    assembledMargin: 1,
    /** Clear gap in metres between assembled building footprints. */
    assembledGap: 20,
    /** Safety inset in metres inside the fog ring's inner edge; no building face may come closer to the fog. */
    fogInset: 8,
    /** Share of clear candidate pockets that become buildings. */
    fillRatio: 0.85,
    /** Minimum surrounding tiles (of the 4 around the lattice corner) for a pocket to count. */
    minNeighbors: 2,
    /** Skip pockets closer than this to a bowl, court pedestal, orb or spawn. */
    landmarkClear: 40,
    wallUnderBowls: true,
    wallUnderPedestals: true,
    /** Clear height kept between a shortened wall bottom and the lower walkway under it. */
    headroom: 3.5,
    /** How far an upper walkway's arch hangs below its tile origin (native 31 x TILE_SCALE). */
    upperArchHang: 62,
    /** Skip a building if every side wall was skipped. */
    requireWall: false,
    /** Relative weights for roof raise +0, +1, +2 deck levels (blank-capped buildings only). */
    roofWeights: [0.5, 0.3, 0.2],
    /** Ruined broken-column tiles: jagged piers swapped in for non-critical connecting tiles (and a few spurs). */
    ruinsEnabled: false,
    /** Chance each eligible connecting tile (city bridge / loop tile, maze connector or dead end) is tried as a ruin. */
    ruinChance: 0.25,
    /** Most ruined columns per seed. */
    maxRuins: 10,
    /** If swaps give fewer than this, add spur ruins beside walkways up to this count. */
    minRuins: 6,
    /** Share of assembled rooftops that must stay reachable on foot after ruin swaps. */
    roofReachMin: 0.75,
    ruinSrcs: ['assets/models/tiles32_shortcol/tile32-ruin-a.glb', 'assets/models/tiles32_shortcol/tile32-ruin-b.glb'],
  },
  // ─── Walkable infill typologies (blockouts, branch exp/city-infill) ─────────
  /** Swaps some flush city-infill caps for walkable blockout typologies (src/level/cityPlan.ts).
   *  sunkenCourt: flush courtyard caps get infill-sunken-court.glb (rim flush with the decks, stairs down 1.6 m).
   *  raisedPavilion: caps whose hole is closed on all 4 sides below (true enclosed building) may get Luke's
   *  tower_05: the 4 ring tiles around the hole are swapped for matching tower_05 alt tiles (turn, fork-a,
   *  fork-b, cross), each fusing one tower quarter onto the tile column with an arched corner doorway into the
   *  chamber. A flush cap with a circular hole matching the dome oculus is the chamber floor; the crown is 179.081665 m above the deck.
   *  The GLBs use the cap origin and TILE_SCALE, with 'body' / 'outline' / 'tile_collider' nodes. */
  infillTypologies: {
    enabled: true,
    /** Share of flush courtyard caps swapped to the sunken courtyard (deterministic per seed and hole).
     *  0 = sunken courtyards disabled for now (Luke, Dec 29): their underside read as a flat, hollow ceiling.
     *  Those courtyard caps stay flush (pinkzone-tile-flat.glb). The GLB is kept on disk. */
    sunkenCourtShare: 0,
    /** Share of fully enclosed caps swapped to the raised walk-in pavilion (deterministic per seed and hole). */
    raisedPavilionShare: 1,
    sunkenCourtSrc: 'assets/models/infill/infill-sunken-court.glb',
    /** Tower tile sets picked evenly and deterministically per tower spawn; all 4 quarters of a tower share one set. Add entries here to mix in more sets. */
    raisedPavilionTileSets: [
      {
        id: 'tower05',
        turn: 'assets/models/infill/tower05-turn.glb',
        forkA: 'assets/models/infill/tower05-fork-a.glb',
        forkB: 'assets/models/infill/tower05-fork-b.glb',
        cross: 'assets/models/infill/tower05-cross.glb',
      },
    ],
    /** Tower chamber floor: 12 m radius circular hole directly below the dome oculus. Other buildings keep the flat cap. */
    raisedPavilionCapSrc: 'assets/models/infill/tower04-cap.glb',
    /** Integrated orb-hut arch-tile variants (bottom white-bowl d20 hut, full height 29.791 native). */
    orbHutBowlTileSet: {
      id: 'orb-hut-bowl',
      turn: 'assets/models/infill/orb-hut-bowl-turn.glb',
      forkA: 'assets/models/infill/orb-hut-bowl-fork-a.glb',
      forkB: 'assets/models/infill/orb-hut-bowl-fork-b.glb',
      cross: 'assets/models/infill/orb-hut-bowl-cross.glb',
    },
    /** Integrated orb-hut arch-tile variants (peak d20 hut, short height 12.572 native under 329.5 m cap). */
    orbHutPeakTileSet: {
      id: 'orb-hut-peak',
      turn: 'assets/models/infill/orb-hut-peak-turn.glb',
      forkA: 'assets/models/infill/orb-hut-peak-fork-a.glb',
      forkB: 'assets/models/infill/orb-hut-peak-fork-b.glb',
      cross: 'assets/models/infill/orb-hut-peak-cross.glb',
    },
  },
  cisterns: {
    enabled: true,

    /** How many cisterns to wall in the current layout. A cistern may cover several joined holes. */
    count: 5,
    /** Most holes one cistern may join. Larger clusters stay split so a whole deck does not become one pool. */
    maxHoles: 9,
    /** Metres between cistern centres, so two pools do not share a wall. */
    minSpacing: 96,
    /** Skip a hole whose centre is this close to a bowl. */
    bowlClear: 48,
    /** Cistern water sits this far under the walkway rim. */
    waterDrop: 1.2,
    /** Pool side, metres. 44 fills the hole pier face to pier face. */
    waterSize: 44,
    src: 'assets/models/archinfill/arch-infill.glb',
  },
  wind: {
    enabled: true,
    /** Base horizontal wind speed in m/s near water level. */
    baseSpeed: 4.5,
    /** Slow direction drift in degrees per minute. */
    driftSpeedDegPerMin: 18,
    /** Mean seconds between periodic wind gusts. */
    gustIntervalSec: 26,
    /** Duration of each gust bell curve in seconds. */
    gustDurationSec: 6.5,
    /** Extra wind speed (m/s) added at peak gust. */
    gustStrength: 3.8,
    /** Wind speed increase per 100 m of altitude (0.45 = +45% per 100 m). */
    heightScalePer100m: 0.45,
    /** Cap on altitude multiplier so upper towers stay lively without being chaotic. */
    maxHeightMultiplier: 2.2,
    /** Gentle wind sway on nearby hanging moss drapes (drape-a / drape-b). */
    mossSwayEnabled: false, // Luke, Dec 31: no wind sway on plants
    mossSwayRadius: 42,
    mossSwayHz: 8,
    mossSwayMaxPerTick: 16,
    mossSwayMaxDeg: 5.5,
    /** Global wind loop, kept below the existing water and portal chimes. */
    sound: {
      enabled: true,
      src: 'assets/sounds/wind-ambient.mp3',
      baseVolume: 0.10,
      maxVolume: 0.22,
      gustBoost: 0.07,
      heightBoost: 0.05,
    },
  },
  seagulls: {
    enabled: true,
    src: 'assets/models/props/seagull.glb',
    /** Modest flock spread across exposed layers: 16 gulls = ~10k tris worst-case, 3-6 visible nearby. */
    flockSize: 32, // more gulls (Luke, Dec 31)
    /** They fly in this many groups, which drift from one tower roof to the next and settle there (Luke, Jan 1). */
    flocks: 4,
    /** Speed (m/s) at which a group's circle moves to the next roof. */
    flockDrift: 5,
    /** Airborne birds keep this far apart (m). */
    separation: 7,
    /** A group moves its circle away from anyone this close to its middle (m). */
    flockAvoidRadius: 40,
    /** A startled bird takes those within this distance (m) along. */
    alarmRadius: 18,
    scaleMin: 1.84,
    scaleMax: 2.28, // 2x size (Luke, Dec 31)
    /** Grounded birds flush immediately when a player comes within this radius (m). */
    fleeRadius: 10,
    /** Airborne birds steer smoothly away when a player is within this radius (m). */
    airAvoidRadius: 18,
    flapSpeed: 10,
    glideSpeed: 10.5,
    fleeSpeed: 13.0,
    walkSpeed: 1.6,
    /** Two-tier LOD update rates (Hz) and distance thresholds (m). */
    nearUpdateHz: 20,
    farUpdateHz: 6,
    nearDistance: 75,
    /** Beyond this distance (m) flying gulls are moved by Decentraland's tweens: smooth at any scene speed (Luke, Jan 2). */
    tweenDistance: 40,
    /** Such a bird plans this far ahead (s), and its tween runs on for another tweenSpare in case the next one is late. */
    tweenStep: 0.5,
    tweenSpare: 0.25,
    cullDistance: 260,
    /** Scale gulls down over this distance (m) before the cull boundary. */
    cullFadeDistance: 30,
    /** Cap Animator clip switches per tick (flee flushes bypass cap for instant reaction). */
    maxAnimChangesPerTick: 4,
    /** Minimum safe walk radius on a landing spot (m). */
    landingRadiusMin: 0.9,
    /** Horizontal clearance margin (m) around walls, towers, and decks. */
    obstacleMargin: 2.2,
    /** Proximity-triggered gull calls; repeats while nearby (hard limit: 4 emitters). */
    sound: {
      enabled: true,
      src: 'assets/sounds/seagull-ambient.mp3',
      volume: 0.70,
      maxEmitters: 3,
      /** Start a call within this distance (m) of a gull; fade out beyond this distance + 5 m. */
      triggerRadius: 28,
      /** Set to true to play proximity-triggered calls globally if spatial audio is inaudible. */
      global: false,
    },
  },
}



