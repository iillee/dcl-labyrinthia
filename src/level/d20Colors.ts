import { MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Color3, Color4 } from '@dcl/sdk/math'
import { PortalSlotId } from './bowlPortalState'
import { SCHEMES } from '../client/themeState'

/** Original level block colours: default terracotta, neon pink and sunset yellow. */
export const D20_ACT_COLORS: Record<PortalSlotId, readonly [number, number, number]> = {
  A: [0.86, 0.45, 0.3],
  B: SCHEMES.neon.blocks,
  C: SCHEMES.sunset.blocks,
}

export function d20Material(destination: PortalSlotId, part: 'body' | 'wire', options: { alpha?: number; dim?: boolean; opaque?: boolean; transition?: boolean } = {}) {
  const [r, g, b] = D20_ACT_COLORS[destination]
  if (options.dim) {
    return {
      material: {
        $case: 'pbr' as const,
        pbr: {
          albedoColor: Color4.create(r * 0.25, g * 0.25, b * 0.25, 1),
          roughness: 1,
          metallic: 0,
          specularIntensity: 0,
          emissiveColor: Color3.Black(),
          emissiveIntensity: 0,
        },
      },
    }
  }
  const alpha = options.alpha ?? (part === 'body' ? 0.85 : 1)
  return {
    material: {
      $case: 'pbr' as const,
      pbr: {
        albedoColor: Color4.create(r, g, b, alpha),
        metallic: part === 'body' ? 0.8 : 0,
        roughness: part === 'body' ? 0.15 : 1,
        emissiveColor: Color3.create(r, g, b),
        emissiveIntensity: part === 'body' ? 5 : 8,
        transparencyMode: part === 'wire' && alpha >= 1
          ? MaterialTransparencyMode.MTM_OPAQUE
          : options.opaque && alpha >= 1
            ? MaterialTransparencyMode.MTM_OPAQUE
            : MaterialTransparencyMode.MTM_ALPHA_BLEND,
        ...(options.transition ? { castShadows: false } : {}),
      },
    },
  }
}

export function d20LightColor(destination: PortalSlotId) {
  const [r, g, b] = D20_ACT_COLORS[destination]
  return Color3.create(r, g, b)
}
