// TEMP: temporary debug button that drains the whole level. Disable with TEMP_DEBUG_DRAIN_BUTTON in src/shared/debugDrain.ts.
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { TEMP_DEBUG_DRAIN_BUTTON, isDebugDrainActive, isDebugDrainRun } from '../shared/debugDrain'
import { info } from '../level/state'
import { CONFIG } from '../config'
import { toggleDebugDrain } from '../level/keyOrb'
import { isWinModalOpen } from '../level/winGate'
import { isDailyLeaderboardOpen } from '../level/daily'
import { isResetConfirmOpen } from './resetConfirmUi'
import { isScreenMaskActive } from './screenMaskUi'
import { playUiClick } from './audio'
import { UI_FONT_BOLD, UI_FONT_BODY } from '../shared/uiFonts'
import { TOP_BTN, TOP_GAP } from './overviewUi'

// Rendered inside the star's slot in the top bar, absolutely positioned to its right so the centred cluster does not shift.

export function DebugDrainButton() {
  if (!TEMP_DEBUG_DRAIN_BUTTON || !CONFIG.water.enabled || info.status !== 'built') return null
  if (isDailyLeaderboardOpen() || isResetConfirmOpen() || isScreenMaskActive() || isWinModalOpen()) return null
  const mobile = isMobile()
  const active = isDebugDrainActive()
  return (
    <UiEntity
      key="ui_debug_drain_anchor"
      uiTransform={{ positionType: 'absolute', position: { top: 0, left: TOP_BTN + TOP_GAP }, flexDirection: 'column', alignItems: 'flex-start', pointerFilter: 'none' }}
    >
      <UiEntity
        key="ui_debug_drain_button"
        uiTransform={{ width: mobile ? 220 : 190, height: TOP_BTN, borderRadius: 10, borderWidth: 2, borderColor: Color4.create(1, 0.8, 0.3, 1), justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
        uiBackground={{ color: active ? Color4.create(0.12, 0.32, 0.48, 0.94) : Color4.create(0.11, 0.11, 0.14, 0.9) }}
        onMouseDown={() => {
          if (isScreenMaskActive() || info.status !== 'built') return
          playUiClick()
          toggleDebugDrain()
        }}
      >
        <Label value={active ? 'DEBUG: Restore water' : 'DEBUG: Drain all'} fontSize={mobile ? 19 : 16} color={Color4.White()} {...UI_FONT_BOLD}
          textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }} />
      </UiEntity>
      {isDebugDrainRun() && (
        <UiEntity uiTransform={{ margin: { top: 4 }, padding: { top: 3, bottom: 3, left: 10, right: 10 }, borderRadius: 8, pointerFilter: 'none' }}
          uiBackground={{ color: Color4.create(0, 0, 0, 0.6) }}>
          <Label value="Debug run: finish disabled until reset" fontSize={13} color={Color4.White()} {...UI_FONT_BODY}
            textAlign="middle-center" textWrap="nowrap" />
        </UiEntity>
      )}
    </UiEntity>
  )
}
