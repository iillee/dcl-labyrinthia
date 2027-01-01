/**
 * Headless equivalence & timing verifier for Labyrinthia prebuilt daily levels.
 *
 * Compares live generation vs prebuilt spawn for a given UTC day (both stage-0 and
 * after draining all water stages), checks GLTFs, under-tile boxes, orb/bowl counts,
 * theme recolor, and measures prebuilt per-frame spawn timing.
 *
 * Usage:
 *   node scripts/run-verify.cjs [day1 day2 day3 ...]
 */
import * as fs from 'fs'
import * as path from 'path'
import { engine, GltfContainer, GltfNodeModifiers, MeshCollider, Transform } from '@dcl/sdk/ecs'
import { clearPrototypeLayout, startPrototypeBuildJob, stepPrototypeBuildJob } from '../src/level/prototypeLayout'
import {
  clearPrebuiltLevel,
  prebuiltDeferredLength,
  prebuiltQueueLength,
  startPrebuiltLevel,
} from '../src/level/prebuiltSpawn'
import { setWaterDrainStage, setupWater } from '../src/client/water'
import { setTheme } from '../src/client/themeState'
import type { PrebuiltTable } from '../src/level/prebuiltTypes'

const origLog = console.log
console.log = () => {}

const r1 = (v: number) => Math.round(v * 10) / 10

function snapshotScene() {
  const gltfs: string[] = []
  const boxes: string[] = []
  let themedMods = 0
  for (const [e, g] of engine.getEntitiesWith(GltfContainer)) {
    const t = Transform.getOrNull(e)
    if (!t) continue
    const p = t.position
    gltfs.push(`${g.src}@${r1(p.x)},${r1(p.y)},${r1(p.z)}`)
    if (GltfNodeModifiers.getOrNull(e)?.modifiers?.length) themedMods++
  }
  for (const [e, m] of engine.getEntitiesWith(MeshCollider)) {
    if (m.mesh?.$case !== 'box') continue
    const t = Transform.getOrNull(e)
    if (!t) continue
    const p = t.position
    const s = t.scale
    boxes.push(`${r1(p.x)},${r1(p.y)},${r1(p.z)}:${r1(s.x)},${r1(s.y)},${r1(s.z)}`)
  }
  gltfs.sort()
  boxes.sort()
  return { gltfCount: gltfs.length, boxCount: boxes.length, themedMods, gltfs, boxes }
}

async function run() {
  const mode = process.argv[2] // 'live' or 'prebuilt'
  const dayKey = process.argv[3] || '2026-12-30'
  const table = JSON.parse(fs.readFileSync(path.resolve('src/data/prebuiltLevels.json'), 'utf8')) as PrebuiltTable
  const dayData = table.days[dayKey]
  if (!dayData) throw new Error('Day not in table: ' + dayKey)

  setupWater()
  setTheme('default', true)

  if (mode === 'live') {
    const t0 = performance.now()
    const job = startPrototypeBuildJob(dayData.s)
    let res = null
    let steps = 0
    let maxStep = 0
    while (!res) {
      const st = performance.now()
      res = stepPrototypeBuildJob(job)
      const dt = performance.now() - st
      if (dt > maxStep) maxStep = dt
      steps++
    }
    for (let i = 0; i < 120; i++) await engine.update(1 / 60)
    const totalMs = performance.now() - t0
    const stage0 = snapshotScene()
    for (let s = 1; s < dayData.w.length; s++) {
      setWaterDrainStage(s)
      for (let i = 0; i < 120; i++) await engine.update(1 / 60)
    }
    const all = snapshotScene()
    clearPrototypeLayout()
    origLog(JSON.stringify({ mode, dayKey, seed: dayData.s, steps, totalMs: +totalMs.toFixed(1), maxStepMs: +maxStep.toFixed(1), stage0, all }))
  } else {
    let done = false
    let spawnRes: any = null
    const t0 = performance.now()
    startPrebuiltLevel(dayData, table, (res) => { done = true; spawnRes = res })
    const setupMs = performance.now() - t0
    let frames = 0, maxFrameMs = 0, sumFrameMs = 0
    const slowFrames: Array<{ f: number; ms: number; q: number }> = []
    while (!done && frames < 600) {
      const f0 = performance.now()
      await engine.update(1 / 60)
      const fdt = performance.now() - f0
      if (fdt > maxFrameMs) maxFrameMs = fdt
      if (fdt > 4) slowFrames.push({ f: frames, ms: +fdt.toFixed(2), q: prebuiltQueueLength() })
      sumFrameMs += fdt
      frames++
    }
    // Pump any lilypad/ambient stagger ticks after stage-0 prebuilt queue completes
    for (let i = 0; i < 60; i++) await engine.update(1 / 60)
    const totalMs = performance.now() - t0
    const stage0 = snapshotScene()

    // Test instant theme switch on prebuilt pieces
    const beforeMat = (() => {
      for (const [, m] of engine.getEntitiesWith(GltfNodeModifiers)) {
        const mod = m.modifiers?.[0]?.material?.material
        if (mod?.$case === 'pbr') return JSON.stringify(mod.pbr.texture)
      }
      return ''
    })()
    setTheme('neon', true)
    await engine.update(1 / 60)
    const afterMat = (() => {
      for (const [, m] of engine.getEntitiesWith(GltfNodeModifiers)) {
        const mod = m.modifiers?.[0]?.material?.material
        if (mod?.$case === 'pbr') return JSON.stringify(mod.pbr.texture)
      }
      return ''
    })()
    const themeChanged = beforeMat !== '' && afterMat !== '' && beforeMat !== afterMat
    setTheme('default', true)
    await engine.update(1 / 60)

    let drainFrames = 0
    for (let s = 1; s < dayData.w.length; s++) {
      setWaterDrainStage(s)
      while (prebuiltQueueLength() > 0 && drainFrames < 1200) {
        await engine.update(1 / 60)
        drainFrames++
      }
      for (let i = 0; i < 40; i++) await engine.update(1 / 60)
    }
    const all = snapshotScene()
    clearPrebuiltLevel()
    origLog(JSON.stringify({
      mode,
      dayKey,
      seed: dayData.s,
      setupMs: +setupMs.toFixed(2),
      frames,
      totalMs: +totalMs.toFixed(1),
      maxFrameMs: +maxFrameMs.toFixed(2),
      avgFrameMs: +(sumFrameMs / Math.max(1, frames)).toFixed(2),
      slowFrames,
      deferredRemaining: prebuiltDeferredLength(),
      themeChanged,
      tilesReturned: spawnRes?.tiles?.length ?? 0,
      stage0,
      all,
    }))
  }
}

run().catch(e => { console.error(e); process.exit(1) })
