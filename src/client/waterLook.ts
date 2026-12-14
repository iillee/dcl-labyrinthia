/**
 * waterLook.ts — water surface look. Numbers only. Ported from Flagtag (src/shared/waterLook.ts, itself from Pixelwars).
 * src/client/water.ts reads the runtime knobs; scripts/build-water-waves.ts bakes the mesh (npm run build-water).
 *
 * Glossy PBR, a soft scrolling normal, and a morph-target 'wave' clip of two sine trains (0.10 m ripple).
 * Changing amplitude, wavelength, steps, fade, period/clip, trains, meshSizeM or softNormalTileM needs a rebuild of the GLBs.
 * Two baked shapes: a square covering the scene edge to edge (default) and a circular disk inscribed in it.
 * Colours, gloss, scroll and alpha are runtime knobs. Placement (height, size) lives in config.ts `water`.
 */
export type WaterRgb = { r: number; g: number; b: number; a: number }

export type WaveTrain = { wavelengthM: number; weight: number; dirDeg: number; phase: number }

export const WATER_COLOR: WaterRgb = { r: 0.2, g: 0.4, b: 0.74, a: 1 }
export const WATER_FLOOR_COLOR: WaterRgb = { r: 0.624, g: 0.804, b: 0.765, a: 1 }

export const WATER_SURFACE = {
  /** Side of the baked square / diameter of the baked disk (m), fitting the 48-parcel = 768 m scene; water.ts rescales if parcels changes. */
  meshSizeM: 768,
  /** Disk rim stops this far inside the scene edge (m) at the four points where it touches the square's sides. */
  edgeInsetM: 0.5,
  color: WATER_COLOR,
  floorColor: WATER_FLOOR_COLOR,
  metallic: 0,
  roughness: 0.48,
  specular: 0.4,
  gloss: true,
  glossRoughness: 0.3,
  glossSpecular: 0.9,
  glossReflectivity: { r: 0.55, g: 0.72, b: 0.86 },
  /** Opaque so the surface writes depth (an alpha-blended 768 m plane sorts by its centre and tints things drawn over it). */
  clear: false,
  clearAlpha: 0.88,
  /** Half peak-to-trough (m). Baked into the GLB. */
  amplitudeM: 0.1,
  /** Seconds for one clip cycle. Animator speed = clipS / periodS. */
  periodS: 10,
  clipS: 10,
  /** Desktop radial / ring step (m): ~10 m keeps the disk near the old square's triangle count (~18k). */
  stepM: 10,
  /** Mobile radial / ring step (m): ~20 m keeps the lite disk near the old lite square (~4.6k triangles). */
  liteStepM: 20,
  /** Amplitude eases to 0 over this many metres at the disk rim. */
  fadeM: 16,
  trains: [
    { wavelengthM: 22, weight: 0.62, dirDeg: 18, phase: 0.4 },
    { wavelengthM: 14, weight: 0.38, dirDeg: 55, phase: 1.7 },
  ] as WaveTrain[],
  meshSrc: 'assets/models/water-waves.glb',
  meshLiteSrc: 'assets/models/water-waves-lite.glb',
  /** Square grid step (m): 96 x 96 cells = 18.4k triangles. */
  squareStepM: 8,
  /** Square lite grid step (m): 48 x 48 cells = 4.6k triangles. */
  squareLiteStepM: 16,
  squareMeshSrc: 'assets/models/water-waves-square.glb',
  squareMeshLiteSrc: 'assets/models/water-waves-square-lite.glb',
  softNormalSrc: 'assets/textures/water-soft-normal.png',
  albedoSrc: 'assets/textures/water-white.png',
  /** Metres per normal-map repeat. Baked into TEXCOORD (Flagtag value, so the texture density matches). */
  softNormalTileM: 18,
  softNormalDirX: 1,
  softNormalDirZ: 0.25,
  /** UV repeats per second. */
  softNormalSpeed: 0.02,
} as const

export type WavePart = { k: number; dx: number; dz: number; weight: number; phase: number }

export function waveParts(trains: readonly WaveTrain[] = WATER_SURFACE.trains): WavePart[] {
  return trains.map((t) => {
    const rad = (t.dirDeg * Math.PI) / 180
    return { k: (Math.PI * 2) / t.wavelengthM, dx: Math.cos(rad), dz: Math.sin(rad), weight: t.weight, phase: t.phase }
  })
}

export const WAVE_PARTS: WavePart[] = waveParts()

/** One morph shape. kind 0 is sin, kind 1 is cos, before the global scale. */
export function wavePartY(x: number, z: number, part: WavePart, kind: 0 | 1): number {
  const theta = part.k * (x * part.dx + z * part.dz) + part.phase
  return part.weight * (kind === 0 ? Math.sin(theta) : Math.cos(theta))
}

export function waveSum(parts: WavePart[], x: number, z: number, ang: number): number {
  let y = 0
  for (const part of parts) {
    const theta = part.k * (x * part.dx + z * part.dz) + part.phase + ang
    y += part.weight * Math.sin(theta)
  }
  return y
}

export function sampleWaveNorm(parts: WavePart[] = WAVE_PARTS, extent = 80, step = 4): number {
  let hi = -Infinity
  let lo = Infinity
  for (let z = -extent; z <= extent; z += step) {
    for (let x = -extent; x <= extent; x += step) {
      for (let a = 0; a < 24; a++) {
        const y = waveSum(parts, x, z, (a / 24) * Math.PI * 2)
        if (y > hi) hi = y
        if (y < lo) lo = y
      }
    }
  }
  return Math.max(hi, -lo, 1e-6)
}

export const WAVE_NORM = sampleWaveNorm()

/** 1 in the interior, easing to 0 at the disk rim (smoothstep over fadeM). Mesh-local x / z. */
export function waveFadeRadial(localX: number, localZ: number, radiusM: number, fadeM = WATER_SURFACE.fadeM): number {
  const d = Math.hypot(localX, localZ)
  const inner = Math.max(0, radiusM - fadeM)
  if (d <= inner) return 1
  if (d >= radiusM) return 0
  const t = (d - inner) / Math.max(1e-6, radiusM - inner)
  const x = Math.min(1, Math.max(0, t))
  return 1 - x * x * (3 - 2 * x)
}

/** 1 in the interior, easing to 0 at the square's edge (smoothstep over fadeM). Mesh-local x / z, half = half side. */
export function waveFadeSquare(localX: number, localZ: number, half: number, fadeM = WATER_SURFACE.fadeM): number {
  const d = Math.min(half - Math.abs(localX), half - Math.abs(localZ))
  if (d >= fadeM) return 1
  if (d <= 0) return 0
  const x = d / fadeM
  return x * x * (3 - 2 * x)
}
