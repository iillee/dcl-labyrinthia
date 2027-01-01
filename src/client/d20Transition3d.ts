import {
  engine, Entity, Transform, GltfContainer, GltfNodeModifiers, VisibilityComponent, LightSource, UiCanvasInformation, MaterialTransparencyMode,
} from '@dcl/sdk/ecs'
import { Color3, Color4 } from '@dcl/sdk/math'
import { D20_ACT_COLORS, d20Material } from '../level/d20Colors'
import type { PortalSlotId } from '../level/bowlPortalState'
import { D20Transition, D20_SHRINK_S } from '../level/d20TransitionState'

export const D20_TRANSITION_BODY_SRC = 'assets/models/d20-transition-double.glb'
export const D20_TRANSITION_WIRE_SRC = 'assets/models/d20-wire-transition-double.glb'
export const D20_TRANSITION_SHELL_SRC = 'assets/models/d20-transition-shell.glb'
const BODY_SRC = D20_TRANSITION_BODY_SRC
const WIRE_SRC = D20_TRANSITION_WIRE_SRC
const SYSTEM = 'd20-portal-transition'

/** Final d20 surrounds the camera. The backup shell is just outside it so facets and wires stay visible. */
export const D20_COVER_SCALE = 1.6
export const D20_SHELL_RADIUS = 2.4

type V = { x: number; y: number; z: number }
type Q = { x: number; y: number; z: number; w: number }
const v = (x = 0, y = 0, z = 0): V => ({ x, y, z })
const copyV = (a: V): V => ({ x: a.x, y: a.y, z: a.z })
const copyQ = (a: Q): Q => ({ x: a.x, y: a.y, z: a.z, w: a.w })
const add = (a: V, b: V): V => v(a.x + b.x, a.y + b.y, a.z + b.z)
const sub = (a: V, b: V): V => v(a.x - b.x, a.y - b.y, a.z - b.z)
const mul = (a: V, s: number): V => v(a.x * s, a.y * s, a.z * s)
const dot = (a: V, b: V): number => a.x * b.x + a.y * b.y + a.z * b.z
const cross = (a: V, b: V): V => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
const unit = (a: V): V => {
  const l = Math.hypot(a.x, a.y, a.z)
  return l > 1e-8 ? mul(a, 1 / l) : v(0, 0, 1)
}
const lerp = (a: V, b: V, t: number): V => add(a, mul(sub(b, a), t))
const qm = (a: Q, b: Q): Q => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
})
function normQ(a: Q): Q {
  const l = Math.hypot(a.x, a.y, a.z, a.w)
  return l > 1e-8 ? { x: a.x / l, y: a.y / l, z: a.z / l, w: a.w / l } : { x: 0, y: 0, z: 0, w: 1 }
}
function rot(a: V, q: Q): V {
  const u = v(q.x, q.y, q.z)
  const t = mul(cross(u, a), 2)
  return add(a, add(mul(t, q.w), cross(u, t)))
}
function slerp(a: Q, b: Q, t: number): Q {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w
  let sign = 1
  if (d < 0) { d = -d; sign = -1 }
  let x = 1 - t, y = t
  if (d < 0.9995) {
    const theta = Math.acos(Math.min(1, d))
    const s = Math.sin(theta)
    x = Math.sin((1 - t) * theta) / s
    y = Math.sin(t * theta) / s
  }
  y *= sign
  return normQ({ x: a.x * x + b.x * y, y: a.y * x + b.y * y, z: a.z * x + b.z * y, w: a.w * x + b.w * y })
}
function fromTo(a: V, b: V): Q {
  const d = dot(a, b)
  if (d < -0.99999) {
    const axis = unit(cross(a, Math.abs(a.x) < 0.9 ? v(1, 0, 0) : v(0, 1, 0)))
    return { x: axis.x, y: axis.y, z: axis.z, w: 0 }
  }
  const c = cross(a, b)
  return normQ({ x: c.x, y: c.y, z: c.z, w: 1 + d })
}

const FACE_NORMALS: V[] = (() => {
  const vertices: V[] = []
  const a = 0.5257311121, b = 0.8506508084
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    vertices.push(v(i * a, j * b, 0), v(0, i * a, j * b), v(j * b, 0, i * a))
  }
  const normals: V[] = []
  // Three vertices form a face when all three pairwise distances are icosahedron edges.
  const edge = 1.0514622242
  const near = (p: V, q: V) => Math.abs(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) - edge) < 0.001
  for (let i = 0; i < vertices.length; i++)
    for (let j = i + 1; j < vertices.length; j++)
      for (let k = j + 1; k < vertices.length; k++)
        if (near(vertices[i], vertices[j]) && near(vertices[j], vertices[k]) && near(vertices[k], vertices[i]))
          normals.push(unit(add(add(vertices[i], vertices[j]), vertices[k])))
  return normals
})()

type Pose = { position: V; rotation: Q; scale: number }
function worldPose(e: Entity): Pose {
  const chain: { position: V; rotation: Q; scale: number }[] = []
  let current: Entity | undefined = e
  for (let n = 0; current !== undefined && n < 32; n++) {
    const t = Transform.getOrNull(current)
    if (!t) break
    chain.push({ position: copyV(t.position), rotation: normQ(t.rotation), scale: t.scale.x })
    current = t.parent
  }
  let pose: Pose = { position: v(), rotation: { x: 0, y: 0, z: 0, w: 1 }, scale: 1 }
  for (let i = chain.length - 1; i >= 0; i--) {
    const t = chain[i]
    pose = {
      position: add(pose.position, rot(mul(t.position, pose.scale), pose.rotation)),
      rotation: normQ(qm(pose.rotation, t.rotation)),
      scale: pose.scale * t.scale,
    }
  }
  return pose
}

export type D20ArrivalTarget = {
  entity: Entity | null
  light?: Entity
  destination: PortalSlotId
  lit: boolean
  position: V
}
type Hidden = { entity: Entity; previous: { visible?: boolean; propagateToChildren?: boolean } | null }
type Clone = {
  destination: PortalSlotId
  body: Entity
  wire: Entity
  shell: Entity
  source: Entity
  start: Pose
  localCoverRotation: Q
  shellOn: boolean
  lastAlpha: number
  getArrival?: () => D20ArrivalTarget
  arrival: D20ArrivalTarget | null
  hidden: Hidden[]
  light: Entity | null
  detached: boolean
  shellFadeTime: number | null
  shellGone: boolean
}
let clone: Clone | null = null
let installed = false
let ready: () => boolean = () => false

const inverse = (q: Q): Q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

function cameraPose(): Pose {
  if (Transform.getOrNull(engine.CameraEntity)) return worldPose(engine.CameraEntity)
  const p = worldPose(engine.PlayerEntity)
  p.position.y += 1.6
  return p
}

function setShell(c: Clone, color: readonly number[], alpha: number): void {
  GltfNodeModifiers.createOrReplace(c.shell, {
    modifiers: [{
      path: '',
      material: {
        material: {
          $case: 'unlit',
          unlit: { diffuseColor: Color4.create(color[0], color[1], color[2], alpha), castShadows: false },
        },
      },
    }],
  })
}

function setMaterials(c: Clone, alpha: number): void {
  for (const [entity, part] of [[c.body, 'body'], [c.wire, 'wire']] as const) {
    GltfNodeModifiers.createOrReplace(entity, {
      modifiers: [{ path: '', material: d20Material(c.destination, part, { alpha, opaque: true, transition: true }) }],
    })
  }
  setShell(c, D20_ACT_COLORS[c.destination], alpha)
}

function restoreArrival(c: Clone): void {
  for (const h of c.hidden) {
    if (!Transform.getOrNull(h.entity)) continue
    if (h.previous) VisibilityComponent.createOrReplace(h.entity, h.previous)
    else VisibilityComponent.deleteFrom(h.entity)
  }
  c.hidden = []
  const a = c.arrival
  if (a && a.light !== undefined) {
    const l = LightSource.getMutableOrNull(a.light)
    const saved = savedLight
    if (l && saved) {
      l.color = saved.color
      l.intensity = saved.intensity
      l.active = saved.active
    }
  }
  savedLight = null
}

let savedLight: { color: { r: number; g: number; b: number }; intensity: number | undefined; active: boolean | undefined } | null = null

function cleanup(): void {
  if (installed) {
    installed = false
    engine.removeSystem(SYSTEM)
  }
  ready = () => false
  if (!clone) return
  const c = clone
  clone = null
  // Restore the real portal and remove the clone in the same frame.
  restoreArrival(c)
  engine.removeEntity(c.wire)
  engine.removeEntity(c.shell)
  if (c.light !== null) engine.removeEntity(c.light)
  engine.removeEntity(c.body)
}

export const d20Transition = new D20Transition(() => {
  if (d20Transition.phase === 'idle') cleanup()
})

function bindArrival(c: Clone, next: D20ArrivalTarget): void {
  if (c.arrival && c.arrival.entity === next.entity && c.arrival.light === next.light) {
    c.arrival = next
    return
  }
  restoreArrival(c)
  c.arrival = next
  if (next.entity !== null && Transform.getOrNull(next.entity)) {
    const entities = [next.entity]
    for (const [child, t] of engine.getEntitiesWith(Transform)) {
      if (t.parent === next.entity && GltfContainer.getOrNull(child)) entities.push(child)
    }
    for (const entity of entities) {
      const prev = VisibilityComponent.getOrNull(entity)
      c.hidden.push({ entity, previous: prev ? { visible: prev.visible, propagateToChildren: prev.propagateToChildren } : null })
      VisibilityComponent.createOrReplace(entity, { visible: false })
    }
  }
  if (next.light !== undefined) {
    const l = LightSource.getMutableOrNull(next.light)
    if (l) {
      const color = l.color ?? Color3.White()
      savedLight = { color: { r: color.r, g: color.g, b: color.b }, intensity: l.intensity, active: l.active }
      l.active = false
    }
  }
}

function arrivalPose(a: D20ArrivalTarget): Pose {
  if (a.entity !== null && Transform.getOrNull(a.entity)) return worldPose(a.entity)
  return { position: copyV(a.position), rotation: { x: 0, y: 0, z: 0, w: 1 }, scale: 0.85 }
}

/** Whether the clone still covers the camera's view, either from inside or as a large object in front. */
function fillsView(cam: Pose, position: V, rotation: Q, scale: number): boolean {
  const inv = inverse(rotation)
  const s = Math.max(0.0001, scale)
  const origin = mul(rot(sub(cam.position, position), inv), 1 / s)
  if (FACE_NORMALS.every(n => dot(n, origin) <= 0.7946544455)) return true

  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  const aspect = canvas && canvas.width > 0 && canvas.height > 0 ? canvas.width / canvas.height : 16 / 9
  const ty = Math.tan(60 * Math.PI / 360)
  for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
    const ray = rot(rot(v(ix * ty * aspect, iy * ty, 1), cam.rotation), inv)
    let near = 0, far = Infinity
    for (const n of FACE_NORMALS) {
      const a = dot(n, ray), b = 0.7946544455 - dot(n, origin)
      if (Math.abs(a) < 1e-8) {
        if (b < 0) return false
      } else if (a > 0) far = Math.min(far, b / a)
      else near = Math.max(near, b / a)
      if (far < near) return false
    }
    if (far < near || far <= 0) return false
  }
  return true
}

function renderShrink(c: Clone, dt: number, final = false): void {
  const cam = cameraPose()
  const target = c.getArrival ? c.getArrival() : {
    entity: null,
    destination: c.destination,
    lit: true,
    position: add(cam.position, rot(v(0, 0, 3), cam.rotation)),
  }
  bindArrival(c, target)
  // If the real light changes lock state while hidden, keep it suppressed until handoff.
  if (target.light !== undefined && savedLight) {
    const l = LightSource.getMutableOrNull(target.light)
    if (l) {
      savedLight.color = Color3.create(...D20_ACT_COLORS[target.destination])
      savedLight.intensity = target.lit ? 200 : 0
      l.active = false
    }
  }
  const end = arrivalPose(target)
  const e = final ? 1 : 1 - d20Transition.progress
  const t = Transform.getMutable(c.body)

  const cameraRotation = normQ(qm(cam.rotation, c.localCoverRotation))
  const position = e >= 1 ? copyV(end.position) : lerp(cam.position, end.position, e)
  const rotation = e >= 1 ? copyQ(end.rotation) : slerp(cameraRotation, end.rotation, e)
  const initial = D20_COVER_SCALE * (cam.scale || 1)
  const scale = e >= 1 ? end.scale : mix(initial, end.scale, e)

  // Detach once, replacing camera-local coordinates with equivalent world coordinates.
  t.parent = engine.RootEntity
  t.position = position
  t.rotation = rotation
  t.scale = v(scale, scale, scale)
  c.detached = true

  const from = D20_ACT_COLORS[c.destination], to = D20_ACT_COLORS[target.destination]
  const color = [mix(from[0], to[0], e), mix(from[1], to[1], e), mix(from[2], to[2], e)]
  for (const [entity, part] of [[c.body, 'body'], [c.wire, 'wire']] as const) {
    const destinationMaterial = d20Material(target.destination, part, { dim: !target.lit })
    const m = d20Material(c.destination, part, { alpha: 1, opaque: true, transition: true })
    const a = m.material.pbr, b = destinationMaterial.material.pbr
    const endAlpha = b.albedoColor.a
    const alpha = mix(1, endAlpha, e)
    a.albedoColor = Color4.create(
      mix(a.albedoColor.r, b.albedoColor.r, e),
      mix(a.albedoColor.g, b.albedoColor.g, e),
      mix(a.albedoColor.b, b.albedoColor.b, e), alpha)
    a.emissiveColor = Color3.create(
      mix(a.emissiveColor.r, b.emissiveColor.r, e),
      mix(a.emissiveColor.g, b.emissiveColor.g, e),
      mix(a.emissiveColor.b, b.emissiveColor.b, e))
    a.metallic = mix(a.metallic, b.metallic, e)
    a.roughness = mix(a.roughness, b.roughness, e)
    a.emissiveIntensity = mix(a.emissiveIntensity, b.emissiveIntensity, e)
    Object.assign(a, { transparencyMode: alpha >= 1 ? MaterialTransparencyMode.MTM_OPAQUE : MaterialTransparencyMode.MTM_ALPHA_BLEND })
    GltfNodeModifiers.createOrReplace(entity, {
      modifiers: [{ path: '', material: e >= 1 ? destinationMaterial : m }],
    })
  }

  if (c.light === null) {
    c.light = engine.addEntity()
    Transform.create(c.light, { parent: c.body, position: v() })
    LightSource.create(c.light, { type: LightSource.Type.Point({}), color: Color3.create(from[0], from[1], from[2]), intensity: 200, range: 12 })
  }
  const light = LightSource.getMutable(c.light)
  light.color = Color3.create(color[0], color[1], color[2])
  light.intensity = mix(200, target.lit ? 200 : 0, e)

  if (!c.shellGone) {
    if (c.shellFadeTime === null && !fillsView(cam, position, rotation, scale)) c.shellFadeTime = 0
    else if (c.shellFadeTime !== null) c.shellFadeTime += Math.max(0, dt)

    // Ensure the shell is gone by the handoff even if the d20 remains unusually large.
    let alpha = 1
    if (c.shellFadeTime !== null) {
      const f = Math.min(1, c.shellFadeTime / 0.1)
      alpha = 1 - f * f * (3 - 2 * f)
    }
    const time = d20Transition.elapsed
    if (time > D20_SHRINK_S - 0.1) {
      const remaining = Math.max(0, (D20_SHRINK_S - time) / 0.1)
      alpha = Math.min(alpha, remaining * remaining * (3 - 2 * remaining))
    }
    if (final || (c.shellFadeTime !== null && alpha <= 0) || time >= D20_SHRINK_S) {
      c.shellGone = true
      VisibilityComponent.createOrReplace(c.shell, { visible: false })
      setShell(c, color, 0)
    } else setShell(c, color, alpha)
  }
}

function render(dt: number): void {
  const c = clone
  if (!c || d20Transition.phase === 'idle') return
  if (d20Transition.phase === 'shrink') {
    renderShrink(c, dt)
    return
  }

  const t = Transform.getMutable(c.body)
  if (d20Transition.covered) {
    if (!c.shellOn) {
      c.shellOn = true
      t.position = v()
      t.rotation = copyQ(c.localCoverRotation)
      t.scale = v(D20_COVER_SCALE, D20_COVER_SCALE, D20_COVER_SCALE)
      VisibilityComponent.createOrReplace(c.shell, { visible: true })
    }
    return
  }

  const cam = cameraPose()
  const u = d20Transition.progress
  const position = lerp(c.start.position, cam.position, u)
  const rotation = slerp(c.start.rotation, qm(cam.rotation, c.localCoverRotation), u)
  const initial = Math.max(0.001, c.start.scale)
  const peak = Math.max(3.2, initial)
  const scale = u < 0.65
    ? initial * Math.pow(peak / initial, u / 0.65)
    : peak + (D20_COVER_SCALE - peak) * ((u - 0.65) / 0.35)
  const inv = inverse(cam.rotation)
  t.position = mul(rot(sub(position, cam.position), inv), 1 / (cam.scale || 1))
  t.rotation = normQ(qm(inv, rotation))
  const localScale = scale / (cam.scale || 1)
  t.scale = v(localScale, localScale, localScale)
}

function transitionSystem(dt: number): void {
  d20Transition.update(dt, ready, () => {
    if (clone) renderShrink(clone, dt, true)
  })
  render(dt)
  if (d20Transition.phase === 'idle') cleanup()
}

export function startD20Transition(source: Entity | null, normalScale: number, perform: () => void, isReady: () => boolean, destination: PortalSlotId = 'A', getArrival?: () => D20ArrivalTarget): boolean {
  if (d20Transition.phase !== 'idle') return false
  const cam = cameraPose()
  const start = source !== null && Transform.getOrNull(source)
    ? worldPose(source)
    : { position: add(cam.position, rot(v(0, 0, 3), cam.rotation)), rotation: cam.rotation, scale: normalScale }

  const towardCamera = rot(v(0, 0, -1), cam.rotation)
  let best = FACE_NORMALS[0]
  let bestDot = -Infinity
  for (const n of FACE_NORMALS) {
    const d = dot(rot(n, start.rotation), towardCamera)
    if (d > bestDot) { bestDot = d; best = n }
  }
  const aligned = normQ(qm(fromTo(rot(best, start.rotation), towardCamera), start.rotation))
  const inv = inverse(cam.rotation)
  const localCoverRotation = normQ(qm(inv, aligned))

  const body = engine.addEntity()
  const cs = cam.scale || 1
  Transform.create(body, {
    parent: engine.CameraEntity,
    position: mul(rot(sub(start.position, cam.position), inv), 1 / cs),
    rotation: normQ(qm(inv, start.rotation)),
    scale: v(start.scale / cs, start.scale / cs, start.scale / cs),
  })
  GltfContainer.create(body, { src: BODY_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  const wire = engine.addEntity()
  Transform.create(wire, { parent: body, position: v(), scale: v(1.02, 1.02, 1.02) })
  GltfContainer.create(wire, { src: WIRE_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })

  const shell = engine.addEntity()
  Transform.create(shell, {
    parent: engine.CameraEntity, position: v(),
    scale: v(D20_SHELL_RADIUS, D20_SHELL_RADIUS, D20_SHELL_RADIUS),
  })
  VisibilityComponent.create(shell, { visible: false })
  GltfContainer.create(shell, { src: D20_TRANSITION_SHELL_SRC, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })

  // Leave the departure portal untouched and visible, avoiding a blank frame while the clone appears.
  clone = {
    destination, body, wire, shell, source: source ?? engine.RootEntity,
    start, localCoverRotation, shellOn: false, lastAlpha: 1,
    getArrival, arrival: null, hidden: [], light: null, detached: false, shellFadeTime: null, shellGone: false,
  }
  setMaterials(clone, 1)
  ready = isReady
  d20Transition.start(perform)
  installed = true
  // Run after the portal animation (priority 0) to follow the arrival d20's current spin and bob.
  engine.addSystem(transitionSystem, -1, SYSTEM)
  return true
}

/** The transition must stop before either its departure or arrival portal is removed. */
export function isD20TransitionSource(source: Entity): boolean {
  return clone !== null && (clone.source === source || clone.arrival?.entity === source)
}
