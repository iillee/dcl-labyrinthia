# Block variants — design constraints

Decided Dec 15 2026 (Luke). Applies to every variant unless a family section says otherwise.

## Core rule: rules, not placements

- This is a rule system, not a one-off level. Every seed roll must produce a new, different but coherent city from the same rules.
- No variant or filler is ever placed by hand at a fixed spot. Every variant is a swappable alternate of a base tile, chosen by rules from the layout and the seed.
- Same seed in, same city out, on every client (all randomness from the level seed; never `Math.random`).
- Every tile model must be valid for any rotation, tier and height the generator can give it.

## Dressing decisions (Dec 15)

- Same overall mix every seed; only where things land changes (no per-seed mood swings).
- Target about 25–40% of eligible tiles swapped for a variant in a typical city.
- First pass = tile swapping only. Conditional fillers come in a second pass, after swapping works.

## All families

- Cosmetic only: the walkable path, its openings and its connectivity stay exactly as generated.
- Abstract, minimal style (Monument Valley / Townscaper): flat terracotta body tinted from code, dark inverted-hull outline, no textures.
- Same pivot, footprint, deck top (+0.25 native) and pier depth as the `tiles32_tall` base tile; keep the `body` / `outline` / `tile_collider` nodes.
- Modelled in Blender (headless or MCP). References: `C:\Users\luke\Desktop\tiles_02.skp`, `C:\Users\luke\Desktop\tiles_expample.blend` (same as `tilework/tiles_02_src.skp`, `tilework/tiles_example_src.blend`).

## Structures (review of concept-structures.jpg)

1. **Gate (straight):** both columns of the arch sit on the deck, aligned to the path edges. Nothing overhangs the side of the tile.
2. **Tower corner (turn):** the tower must not block the walkway. The path runs through and underneath it (an open archway at deck level); the tower mass sits above head height and/or outside the path.
3. **Kiosk fork:** keep as concepted; the door faces the diagonal at the corner.
4. **Plaza cross:** corner pillars approved as-is.
5. **Ramp:** no stepped stair. Ramp variants keep the smooth ramp surface and collider unchanged (steps snag the player collider).

## Order of work

- Track 1 (priority, hands-on review): structure tiles one at a time as real GLBs, each plugged into the scene for review: gate, walk-through tower, diagonal-door kiosk. Broken ramp and broken fork (ruins) follow.
- Track 2 (parallel): urban planning (placement rules, city character) and algorithm (seeded dressing pass) teams. Plan reviewed by Luke before they produce work.
