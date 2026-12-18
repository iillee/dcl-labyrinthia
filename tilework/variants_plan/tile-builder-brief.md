# Tile builder brief (alternate tiles for Labyrinthia)

Project: `C:\Users\luke\AppData\Roaming\creator-hub\Scenes\dcl-labyrinthia` (Decentraland SDK7 scene). Read `tilework/variants_plan/design-constraints.md` first; it is binding.

## What you make

One alternate tile = one GLB at `assets/models/tiles32_variants/tile32-<type>-<name>.glb`, built from the live base tile
`assets/models/tiles32_tall/tile32-<type>.glb` by a Python script you write at `tilework/variants_plan/build_<type>_<name>.py`,
run headless:

    & "C:\Program Files\Blender Foundation\Blender 4.5\blender.exe" -b --factory-startup -P tilework/variants_plan/build_<type>_<name>.py

(Blender MCP is not connected; work headless only. Do not open SketchUp.) Reference sources, read only: `tilework/tiles_example_src.blend`, `tilework/tiles_02_src.skp`.
Useful existing scripts to learn from: `tilework/variants_plan/render_current.py` (render setup), `tilework/plain_tall.py` (import / edit / export of these exact GLBs, export settings).

## Base tile facts (Blender space after glTF import, native units; the scene scales tiles 2x, so 1 native = 2 m)

- Three mesh objects, all with location (-16, -16, 0): `body`, `outline`, `tile_collider`. Keep these exact names; add nothing else at the root except more geometry joined INTO these three.
- Footprint: the cell is x in [-32, 0], y in [-32, 0]; centre (-16, -16). The walkway is 10 wide, centred on the cell centre lines (x in [-21, -11] for a path running along y; y in [-21, -11] for one running along x). An opening is a side where the deck reaches the cell boundary (x = -32 / 0 or y = -32 / 0).
- Deck top z = 0.25 (ramp rises to 11.017). Under the deck: quarter-circle arches down to about z = -15.25, then a 10 x 10 square pier centred on the cell down to z = -159.75. The scene adds a box under the pier, so the pier footprint and depth must not change.
- `tile_collider` = the true-size solid (outward normals, no material). The scene uses it as the only collider (invisible mesh). It must be closed, include every solid you add that a player could hit (walls, columns), and leave every opening, archway and walkway clear.
- `outline` = the same true-size shape with FLIPPED normals and the imported `Outline` material (black, backface culling on, blend HASHED). This is the inverted-hull outline; rebuild it from the final collider shape.
- `body` = the same shape shrunk 0.058 inward along every face plane (body max z is 0.192 where the collider is 0.25). Rebuild it by offsetting each vertex so every adjacent face plane moves 0.058 inward (least-squares over the vertex's distinct face normals), not by uniform scaling. Keep its material slot (the scene overrides the `body` node material with a terracotta tint from code, so colour in the GLB does not matter). No textures.
- Base tris are tiny (68 to 132 per object). Keep each object under ~600 tris. Flat shading, clean, chunky shapes; abstract, minimal, Monument Valley / Townscaper style. No small detail, no greebles.
- Avatar is ~1.8 m tall = 0.9 native. Any walk-through opening needs at least 3.5 native (7 m) clear height over the full 10-wide walkway, so the third-person camera fits too.
- Must look right at any of the 4 rotations and any height; nothing may hang outside the cell footprint [-32, 0] x [-32, 0].

## Export

Select the three objects; export GLB with use_selection, export_apply, export_yup, export_normals; no images. Re-import your GLB to verify: three objects with the right names, collider closed (manifold), and print tris per object and bounds.

## Preview

Render two PNGs to `tilework/variants_plan/preview/<type>-<name>-tq.png` and `...-path.png`: a three-quarter view from above, and an eye-level view looking along the walkway. Body tinted terracotta (0.86, 0.45, 0.3), sky-blue world, sun, Standard view transform, crop to the top ~45 native units (do not frame the whole pier). Also render the base tile from the same tq camera beside it for comparison (`<type>-base-tq.png`). Look at your renders and iterate until clean.

## Plug-in for review

The scene has a review switch: `CONFIG.tileVariants` in `src/config.ts` (e.g. `{ straight: 'gate' }`) makes every tile of that type use your GLB. Do NOT edit `src/config.ts`, `src/level/render.ts`, `scene.json`, `main.crdt` or `assets/scene/*`; the coordinator sets the switch. Do not touch other agents' files (only your own build script, GLB and previews).

## Never open files on the desktop

Only write files to disk. Never launch them (no Invoke-Item, Start-Process, os.startfile, `start`, explorer): it pops up Windows dialogs on the owner's machine. Look at images with your Read tool.

## Report back

Path of the GLB and previews, tris per object, bounds, how the collider handles openings, and any problems or open design questions.
