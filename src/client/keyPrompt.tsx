/**
 * keyPrompt.tsx — on-screen F prompt for the key orb: "[F] Pick up" when in range, "[F] Drop" while holding it.
 * Look copied from the Pixelwars / Labyrinthia ability hotbar (client/abilityHotbar.tsx, ported from Pixelwars): the white
 * tooltip chip with the gold-white border, rounded corners and bold black text ("DASH (E)"), plus the dark hotbar slot as
 * the F key cap. Same desktop / mobile sizes. Sits bottom-centre, just above the hotbar. Rendered inside src/ui.tsx's root.
 */
import ReactEcs, { UiEntity, Label } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { CONFIG } from '../config'
import { UI_FONT_BOLD } from '../shared/uiFonts'
import { getKeyPrompt } from '../level/keyOrb'

const SLOT_BG = Color4.create(0.08, 0.08, 0.10, 1)
const BORDER = Color4.create(1, 1, 1, 0.95)
const BLACK = Color4.create(0, 0, 0, 1)
const WHITE = Color4.White()
const RADIUS = 18

type Geo = { slot: number; bottom: number; chipH: number; border: number; padX: number; font: number; keyFont: number }
// Hotbar DESKTOP / MOBILE geometry (abilityHotbar.tsx): slot 72 / 112, bottom 30 / 0, tip border 3 / 4, tip pad 14 / 20, tip font 20 / 32.
const DESKTOP: Geo = { slot: 72, bottom: 30, chipH: 56, border: 3, padX: 14, font: 20, keyFont: 26 }
const MOBILE: Geo = { slot: 112, bottom: 0, chipH: 84, border: 4, padX: 20, font: 32, keyFont: 40 }

export function KeyPrompt() {
  const p = CONFIG.key.pickup.prompt
  if (!p.enabled || !CONFIG.key.enabled || !CONFIG.key.pickup.enabled) return null
  const mode = getKeyPrompt()
  if (mode === null) return null
  const g = isMobile() ? MOBILE : DESKTOP
  const text = mode === 'drop' ? p.dropText : p.pickupText
  const key = isMobile() ? g.slot * 0.62 : g.slot * 0.62
  return (
    <UiEntity
      key="ui_key_prompt"
      uiTransform={{
        positionType: 'absolute', position: { bottom: g.bottom + g.slot + 16, left: 0 }, width: '100%',
        flexDirection: 'row', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none',
      }}
    >
      <UiEntity
        key="ui_key_prompt_chip"
        uiTransform={{
          height: g.chipH, flexDirection: 'row', alignItems: 'center',
          padding: { left: Math.round(g.padX * 0.6), right: g.padX + 4 },
          borderRadius: RADIUS, borderWidth: g.border, borderColor: BORDER, pointerFilter: 'none',
        }}
        uiBackground={{ color: WHITE }}
      >
        <UiEntity
          key="ui_key_prompt_cap"
          uiTransform={{
            width: key, height: key, margin: { right: g.padX }, justifyContent: 'center', alignItems: 'center',
            borderRadius: Math.round(RADIUS * 0.66), borderWidth: g.border, borderColor: Color4.create(1, 1, 1, 0.75),
          }}
          uiBackground={{ color: SLOT_BG }}
        >
          <Label value={`<b>${p.keyLabel}</b>`} fontSize={g.keyFont} color={WHITE} {...UI_FONT_BOLD} textAlign="middle-center" />
        </UiEntity>
        <Label value={`<b>${text}</b>`} fontSize={g.font} color={BLACK} {...UI_FONT_BOLD} textAlign="middle-left"
          uiTransform={{ width: 'auto', height: Math.round(g.font * 1.6) }} />
      </UiEntity>
    </UiEntity>
  )
}
