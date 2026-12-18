
const fs = require('fs');
const P = 'C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia';
// config
let c = fs.readFileSync(P + '/src/config.ts', 'utf8');
const anchor = "    markerColors: [[1, 0.25, 0.7], [1, 0.45, 0.8], [0.8, 0.35, 1]] as number[][],\n";
if (!c.includes(anchor)) throw new Error('config anchor missing');
const add = anchor +
"    /** Pink-zone tile (Luke's tiles_03.skp group \"Difference\", exported to assets/models/pinkzone/pinkzone-tile.glb).\n" +
"     *  true = each pink zone gets this tile instead of the translucent pink box: centred on the box, its flat top flush with\n" +
"     *  the deck top of the zone's level, at its modelled size (22 x 21.7 native = 44 x 43.4 m). The \"Layer n\" label stays.\n" +
"     *  false = the old pink boxes (there is no generated monument code in the project to switch back to). */\n" +
"    useTile: true,\n" +
"    pinkTileSrc: 'assets/models/pinkzone/pinkzone-tile.glb',\n" +
"    /** Extra scale on the pink-zone tile (1 = modelled size, same 2x as the tiles32 tiles). */\n" +
"    pinkTileScale: 1,\n" +
"    /** Quarter turns (clockwise from above) applied to every pink-zone tile. */\n" +
"    pinkTileRotation: 0,\n" +
"    /** true = the tile's invisible collider is solid (walkable top); false = no collider, like the old boxes. */\n" +
"    pinkTileCollider: true,\n";
c = c.replace(anchor, add);
fs.writeFileSync(P + '/src/config.ts', c);

let v = fs.readFileSync(P + '/src/level/voidMarkers.ts', 'utf8');
v = v.replace("import { engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextShape, Billboard, BillboardMode } from '@dcl/sdk/ecs'",
 "import { engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode, TextShape, Billboard, BillboardMode, GltfContainer, GltfContainerLoadingState, GltfNodeModifiers, LoadingState, ColliderLayer } from '@dcl/sdk/ecs'");
v = v.replace("import { Color3, Color4, Vector3 } from '@dcl/sdk/math'", "import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'\nimport { tileMaterial } from './render'");
v = v.replace("const pool: Array<{ box: Entity; label: Entity }> = []",
 "const pool: Array<{ box: Entity; label: Entity; tile: Entity }> = []\nconst TILE_MASK = ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER\n/** Tiles whose collider is still to be written once the GLB has loaded (same reason as render.ts: not on the spawn frame). */\nlet pendingTiles: Entity[] = []\nlet tilePump = false\n\nfunction pumpTileColliders(): void {\n  pendingTiles = pendingTiles.filter(e => {\n    const g = GltfContainer.getOrNull(e)\n    if (!g) return false\n    const st = GltfContainerLoadingState.getOrNull(e)?.currentState\n    if (st === LoadingState.FINISHED) {\n      const m = GltfContainer.getMutable(e)\n      m.visibleMeshesCollisionMask = 0\n      m.invisibleMeshesCollisionMask = CONFIG.voids.pinkTileCollider ? TILE_MASK : 0\n      return false\n    }\n    return st !== LoadingState.NOT_FOUND && st !== LoadingState.FINISHED_WITH_ERROR\n  })\n  if (!pendingTiles.length) { engine.removeSystem('pink-tile-colliders'); tilePump = false }\n}");
v = v.replace("function make(): { box: Entity; label: Entity } {", "function make(): { box: Entity; label: Entity; tile: Entity } {");
v = v.replace("  return { box, label }\n}", "  const tile = engine.addEntity()\n  Transform.create(tile, { position: Vector3.Zero(), scale: Vector3.Zero() })\n  return { box, label, tile }\n}");
v = v.replace("function hide(m: { box: Entity; label: Entity }): void {\n  Transform.getMutable(m.box).scale = Vector3.Zero()",
 "function hide(m: { box: Entity; label: Entity; tile: Entity }): void {\n  Transform.getMutable(m.box).scale = Vector3.Zero()\n  Transform.getMutable(m.tile).scale = Vector3.Zero()\n  if (GltfContainer.getOrNull(m.tile)) GltfContainer.deleteFrom(m.tile)");
const oldBox = "    const bt = Transform.getMutable(m.box)\n    bt.position = Vector3.create(v.center.x, topY - v.size.y / 2, v.center.z)\n    bt.scale = Vector3.create(v.size.x, v.size.y, v.size.z)\n";
if (!v.includes(oldBox)) throw new Error('box block missing');
v = v.replace(oldBox, oldBox +
"    // Pink-zone tile instead of the pink box (CONFIG.voids.useTile).\n" +
"    const tt = Transform.getMutable(m.tile)\n" +
"    if (cfg.useTile) {\n" +
"      bt.scale = Vector3.Zero()\n" +
"      const s = TILE_SCALE * cfg.pinkTileScale\n" +
"      // tile origin is y = 0 native with its top at +0.25, so the origin goes on the deck origin of this level\n" +
"      tt.position = Vector3.create(v.center.x, topY - 0.25 * TILE_SCALE, v.center.z)\n" +
"      tt.rotation = Quaternion.fromEulerDegrees(0, cfg.pinkTileRotation * 90, 0)\n" +
"      tt.scale = Vector3.create(s, s, s)\n" +
"      GltfContainer.createOrReplace(m.tile, { src: cfg.pinkTileSrc, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })\n" +
"      GltfNodeModifiers.createOrReplace(m.tile, { modifiers: [{ path: CONFIG.tileNodePath, material: tileMaterial(0, cfg.pinkTileSrc) }] })\n" +
"      pendingTiles.push(m.tile)\n" +
"      if (!tilePump) { tilePump = true; engine.addSystem(pumpTileColliders, 1, 'pink-tile-colliders') }\n" +
"    } else {\n" +
"      tt.scale = Vector3.Zero()\n" +
"      if (GltfContainer.getOrNull(m.tile)) GltfContainer.deleteFrom(m.tile)\n" +
"    }\n");
v = v.replace(" * \"Layer n\" label above it (Layer 1 = top).", " * \"Layer n\" label above it (Layer 1 = top).\n * CONFIG.voids.useTile: the pink box is replaced by Luke's pink-zone tile (assets/models/pinkzone/pinkzone-tile.glb).");
fs.writeFileSync(P + '/src/level/voidMarkers.ts', v);
console.log('done');
