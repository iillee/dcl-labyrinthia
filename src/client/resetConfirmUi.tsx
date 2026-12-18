/**
 * resetConfirmUi.tsx — "Do you want to reset?" drop-down under the die button (Luke, Dec 17).
 * Clicking the die no longer resets straight away: it toggles this small HUD-styled panel (same key-tile frame as the
 * win modal / daily leaderboard: crisp white rim, dark SLOT_BG ring, dark slate interior, Interstate) that drops down
 * just below the top bar, centred under the die (the die is the middle of the eye / die / star cluster, so the panel is
 * centred on screen). YES runs the die's old action exactly (randomSeed(): Retry Daily in daily mode, random reroll in
 * free play / daily off) and closes; NO closes. Mutually exclusive with the Daily Leaderboard (ui.tsx).
 * Opens with a short slide-down + fade (uiTransform.opacity); the UI renderer re-runs every frame, so no system needed.
 */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { playUiClick } from './audio'
import { RADIUS, BORDER_W, GOLD_BORDER, SLOT_BG, PANEL_LIGHT, TILE_RING } from './abilityHotbar'
import { UI_FONT_BOLD } from '../shared/uiFonts'
import { requestMaskedReset, isScreenMaskActive, maskKeepsResetConfirmVisible } from './screenMaskUi'

const PANEL_INNER = Color4.create(0.11, 0.11, 0.14, 0.97)
const SECONDARY_BORDER = Color4.create(1, 1, 1, 0.45)
const INK = Color4.create(0.08, 0.08, 0.10, 1)

const TOP = 86 // same landing line as the leaderboard: top bar (8 + 68 px buttons = 76) + 10 px gap
const ANIM_MS = 160
const SLIDE_PX = 12

let open = false
let openedAt = 0

export function isResetConfirmOpen(): boolean { return open }
export function closeResetConfirm(): void { open = false }
/** Die click: open (and restart the drop-down animation) or close if already open. */
export function toggleResetConfirm(): void {
  open = !open
  if (open) openedAt = Date.now()
}

function animProgress(): number {
  const t = Math.min(1, Math.max(0, (Date.now() - openedAt) / ANIM_MS))
  return 1 - Math.pow(1 - t, 3) // ease-out
}

export function ResetConfirmPanel() {
  // Stays visible on top of the sliding mask until the mask is fully down and the reset closes it.
  if (!open && !maskKeepsResetConfirmVisible()) return null
  const mobile = isMobile()
  const panelW = mobile ? 380 : 320
  const btnW = mobile ? 150 : 124
  const btnH = mobile ? 58 : 46
  const p = animProgress()
  const top = TOP - SLIDE_PX * (1 - p)

  return (
    <UiEntity
      key="ui_reset_confirm_anchor"
      uiTransform={{ positionType: 'absolute', position: { top, left: 0 }, width: '100%', flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none', opacity: p }}
    >
      {/* HUD key-tile frame: crisp white rim + dark SLOT_BG ring */}
      <UiEntity
        key="ui_reset_confirm_frame"
        uiTransform={{ width: panelW, borderRadius: RADIUS, borderWidth: BORDER_W, borderColor: GOLD_BORDER, padding: TILE_RING, pointerFilter: 'block' }}
        uiBackground={{ color: SLOT_BG }}
      >
        <UiEntity
          key="ui_reset_confirm_panel"
          uiTransform={{
            width: '100%', flexDirection: 'column', alignItems: 'center',
            padding: { top: 16, bottom: 16, left: 14, right: 14 },
            borderRadius: RADIUS - BORDER_W - TILE_RING, pointerFilter: 'block',
          }}
          uiBackground={{ color: PANEL_INNER }}
        >
          <Label key="ui_reset_confirm_text" value="Do you want to reset?" fontSize={mobile ? 26 : 21} color={Color4.White()} {...UI_FONT_BOLD}
            textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: '100%', height: mobile ? 34 : 28, margin: { bottom: 14 } }} />

          <UiEntity key="ui_reset_confirm_actions" uiTransform={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', width: '100%' }}>
            {/* YES: primary HUD key-tile button (white rim, dark ring, PANEL_LIGHT fill, black Interstate Bold) */}
            <UiEntity
              key="ui_reset_confirm_yes"
              uiTransform={{ width: btnW, height: btnH, margin: { right: 12 }, borderRadius: 14, borderWidth: 3, borderColor: GOLD_BORDER, padding: 4, pointerFilter: 'block' }}
              uiBackground={{ color: SLOT_BG }}
              onMouseDown={() => { if (isScreenMaskActive()) return; playUiClick(); requestMaskedReset('reset') }}
            >
              <UiEntity uiTransform={{ width: '100%', height: '100%', borderRadius: 7, justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}
                uiBackground={{ color: PANEL_LIGHT }}>
                <Label value="YES" fontSize={mobile ? 24 : 19} color={INK} {...UI_FONT_BOLD} textAlign="middle-center"
                  uiTransform={{ width: '100%', height: '100%' }} />
              </UiEntity>
            </UiEntity>

            {/* NO: secondary dark slate HUD tile */}
            <UiEntity
              key="ui_reset_confirm_no"
              uiTransform={{ width: btnW, height: btnH, borderRadius: 14, borderWidth: 3, borderColor: SECONDARY_BORDER, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
              uiBackground={{ color: SLOT_BG }}
              onMouseDown={() => { if (isScreenMaskActive()) return; playUiClick(); closeResetConfirm() }}
            >
              <Label value="NO" fontSize={mobile ? 24 : 19} color={Color4.White()} {...UI_FONT_BOLD} textAlign="middle-center"
                uiTransform={{ width: '100%', height: '100%' }} />
            </UiEntity>
          </UiEntity>
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
