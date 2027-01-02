import { engine, Entity, Transform, MeshRenderer, MeshCollider, Material, ColliderLayer, InputAction, pointerEventsSystem } from '@dcl/sdk/ecs'
import { Color4, Color3, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getWaterLevel, getWaterDrainStage } from '../client/water'
import { grantEquipment } from '../client/abilityState'
import { Court, steps, chestsEnabled } from './expedition'
import { onThemeChange, themeBlocks } from '../client/themeState'
import { deferThemePaint } from '../client/themeRipple'
import { CONFIG } from '../config'
import { heightGradientColor } from './render'

const wood = Color4.create(.34,.105,.035,1)
const iron = Color4.create(.09,.08,.09,1)
const gold = Color4.create(1,.61,.09,1)
const v = Vector3.create

export const PEDESTAL_COLLIDER_MIN_DEPTH = 1

/** Pedestal step blocks (stone), repainted when a d20 toggles the theme. */
const stoneBlocks: { e: Entity; stone: Color4; y: number }[] = []
const gradientOn = () => CONFIG.heightGradient.enabled && CONFIG.tileSet === 'tiles32'
function stoneNow(stone: Color4, y: number): Color4 {
  if (gradientOn()) return heightGradientColor(y)
  const t = themeBlocks()
  return t ? Color4.create(t[0], t[1], t[2], 1) : stone
}
function paintStone(e: Entity, stone: Color4, y: number): void {
  Material.setPbrMaterial(e, {
    albedoColor: stoneNow(stone, y), roughness: .85, metallic: 0,
    ...(gradientOn() ? { specularIntensity: .3 } : {}),
  })
}
onThemeChange(() => {
  for (let i = stoneBlocks.length - 1; i >= 0; i--) {
    const b = stoneBlocks[i]
    if (!Transform.getOrNull(b.e)) { stoneBlocks.splice(i, 1); continue }
    deferThemePaint(b.e, () => { if (Transform.getOrNull(b.e)) paintStone(b.e, b.stone, b.y) })
  }
})

/** Four butt-jointed strips. Keep the dark joint independent of the
 * GLB back faces, with no overlapping top faces or extra colliders.
 * They stand OUTLINE_PROUD out of the block, above it and beside it: a face flush with the block's flickers (Luke, Jan 2). */
const OUTLINE_PROUD = .02, OUTLINE_DOWN = .06
/** width: of the block. stroke: how far the line reaches in over its top. */
export function outlineSquare(x: number, y: number, z: number, width: number, stroke = .1, parent?: Entity): () => void {
  const edges: Entity[] = []
  const edge = (dx: number, dz: number, w: number, d: number) => {
    const e = engine.addEntity()
    Transform.create(e, { parent, position:v(x+dx,y+(OUTLINE_PROUD-OUTLINE_DOWN)/2,z+dz), scale:v(w,OUTLINE_PROUD+OUTLINE_DOWN,d) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e,{albedoColor:Color4.create(.026,.02,.036,1),roughness:1,metallic:0})
    edges.push(e)
  }
  const thick = stroke + OUTLINE_PROUD, mid = width/2 + OUTLINE_PROUD - thick/2
  for (const side of [-1,1]) {
    edge(0,side*mid,width+2*OUTLINE_PROUD,thick)
    edge(side*mid,0,thick,width-2*stroke)
  }
  return () => { for (const e of edges) engine.removeEntity(e) }
}

/** Local scene entities. Removing a court also removes its callback and animation. */
export function treasure(c: Court, stone: Color4, rootParent?: Entity): () => void {
  const parts: Entity[] = []
  function part(parent: Entity | undefined, x: number, y: number, z: number) {
    const e = engine.addEntity()
    Transform.create(e, { parent, position: v(x,y,z) })
    parts.push(e)
    return e
  }
  const root = part(rootParent,c.x,c.top,c.z)
  function block(parent: Entity, x: number, y: number, z: number,
    w: number, h: number, d: number, color: Color4, physics = false) {
    const e = part(parent,x,y,z)
    Transform.getMutable(e).scale = v(w,h,d)
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e,{ albedoColor:color, roughness:.85, metallic:color === gold ? .35 : 0 })
    if (physics) MeshCollider.setBox(e,ColliderLayer.CL_PHYSICS)
    return e
  }
  for (const s of steps) {
    const y = c.top + s.bottom + s.height
    const e = block(root,0,s.bottom+s.height/2,0,s.width,s.height,s.width,stoneNow(stone,y),false)
    // Keep the visible top, but make each step collider deep enough to stop fast falls and dashes.
    const depth = Math.max(s.height, PEDESTAL_COLLIDER_MIN_DEPTH)
    const collider = part(root,0,s.bottom+s.height-depth/2,0)
    Transform.getMutable(collider).scale = v(s.width,depth,s.width)
    MeshCollider.setBox(collider,ColliderLayer.CL_PHYSICS)
    if (gradientOn()) paintStone(e,stone,y)
    stoneBlocks.push({ e, stone, y })
  }
  const borders = steps.map(s => outlineSquare(c.x,c.top+s.bottom+s.height,c.z,s.width,.1,rootParent))
  const clear = () => {
    for (const remove of borders) remove()
    for (let i = stoneBlocks.length - 1; i >= 0; i--) {
      if (parts.includes(stoneBlocks[i].e)) stoneBlocks.splice(i, 1)
    }
    for (const e of [...parts].reverse()) if (Transform.getOrNull(e)) engine.removeEntity(e)
  }
  if (!chestsEnabled) return clear
  const base = part(root,0,steps.reduce((h,s)=>h+s.height,0),0)
  block(base,0,.42,0,2.2,.84,1.32,wood,true)
  block(base,0,.08,0,2.25,.15,1.37,iron)
  block(base,0,.81,0,2.25,.09,1.37,iron)
  const hinge = part(base,0,.86,.66)
  block(hinge,0,.17,-.66,2.22,.34,1.34,wood)
  block(hinge,0,.38,-.66,2.2,.12,.96,wood)
  for (const x of [-.84,.84]) {
    block(base,x,.42,0,.17,.84,1.38,iron)
    block(hinge,x,.19,-.66,.17,.38,1.4,iron)
    block(hinge,x,.41,-.66,.17,.1,1.01,iron)
    for (const z of [-.7,.7]) block(base,x,.63,z,.08,.08,.04,gold)
  }
  block(hinge,0,-.04,-1.37,.32,.43,.09,gold)
  block(hinge,0,-.08,-1.425,.075,.12,.025,iron)
  if (c.reward) {
    const light = block(base,0,.86,0,1.91,.025,1.06,gold)
    Material.setPbrMaterial(light,{albedoColor:gold,emissiveColor:Color3.create(1,.53,.08),emissiveIntensity:2})
  } else {
    block(base,0,.86,0,1.91,.025,1.06,iron)
  }
  const icon = c.reward ? part(base,0,.88,0) : null
  if (icon) for (const side of [-1,1]) {
    const bar = block(icon,side*.16,0,0,.45,.14,.16,gold)
    Transform.getMutable(bar).rotation = Quaternion.fromEulerDegrees(0,0,-side*38)
  }
  if (icon) Transform.getMutable(icon).scale = v(0,0,0)
  const hit = part(base,0,.66,0)
  Transform.getMutable(hit).scale = v(2.34,1.36,1.5)
  const id = 'treasure-' + c.layer
  let opened = false, bound = false, t = 0
  const dry = () => getWaterDrainStage() >= c.layer-1 && getWaterLevel() < c.top
  function detach() {
    if (!bound) return
    pointerEventsSystem.removeOnPointerDown(hit)
    MeshCollider.deleteFrom(hit)
    bound = false
  }
  function update(dt: number) {
    if (!opened) {
      if (!dry()) { detach(); return }
      if (bound) return
      bound = true
      MeshCollider.setBox(hit,ColliderLayer.CL_POINTER)
      pointerEventsSystem.onPointerDown({entity:hit,opts:{button:InputAction.IA_POINTER,maxDistance:6,
        hoverText:c.reward === 'dash' ? 'Open chest · Dash' : 'Open chest'}}, () => {
        if (opened || !dry()) return
        opened = true
        if (c.reward) grantEquipment(c.reward)
        detach()
      })
      return
    }
    t = Math.min(1,t+dt/1.15)
    const swing = 1-Math.pow(1-Math.min(1,t*2),3)
    Transform.getMutable(hinge).rotation = Quaternion.fromEulerDegrees(108*swing,0,0)
    if (!icon) return
    const a = Math.max(0,(t-.28)/.72)
    const m = Transform.getMutable(icon)
    m.position.y = .88+1.25*a
    m.scale = v(a,a,a)
    m.rotation = Quaternion.fromEulerDegrees(0,360*a,0)
  }
  engine.addSystem(update,1,id)
  return () => {
    detach()
    engine.removeSystem(id)
    clear()
  }
}
