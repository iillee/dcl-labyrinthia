/**
 * winUi.tsx — "You Win!" centered HUD-styled modal shown when walking into the bottom-level white finish bowl.
 * Styled to match Labyrinthia's HUD (abilityHotbar / overviewUi key-tile frame: crisp white rim, dark SLOT_BG ring,
 * dark slate interior, PANEL_LIGHT primary action, Interstate typography). Centered via flex so it works identically
 * on ultrawide, 16:9, and mobile screens.
 */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { isWinModalOpen, dismissWinModal } from '../level/winGate'
import { requestMaskedReset, isScreenMaskActive, maskKeepsWinVisible } from './screenMaskUi'
import { playUiClick } from './audio'
import { boardFinishPlace } from '../seedMaze/board'
import { playWinCelebration } from './uiSounds'
import { isDailyMode, getLastRunMs, getBestMs, wasLastRunNewBest, formatTime, mazeRunLabel } from '../level/daily'
import { RADIUS, BORDER_W, GOLD_BORDER, SLOT_BG, PANEL_LIGHT, TILE_RING } from './abilityHotbar'
import { UI_FONT_BOLD, UI_FONT_BODY } from '../shared/uiFonts'

const BACKDROP = Color4.create(0, 0, 0, 0.5)
const PANEL_INNER = Color4.create(0.11, 0.11, 0.14, 0.98)
const STAT_BORDER = Color4.create(1, 1, 1, 0.2)
const SECONDARY_BORDER = Color4.create(1, 1, 1, 0.45)
const GOLD = Color4.create(1.0, 0.8, 0.3, 1)
const INK = Color4.create(0.08, 0.08, 0.10, 1)
const MUTED = Color4.create(0.84, 0.86, 0.90, 1)

/** Tracks the closed -> open edge so the celebration plays exactly once per win, not on every UI re-render. */
let winWasOpen = false

export function WinModal() {
  const open = isWinModalOpen()
  if (open && !winWasOpen) playWinCelebration()
  winWasOpen = open
  // Stays visible on top of the sliding mask until the mask is fully down and the reset closes it.
  if (!open && !maskKeepsWinVisible()) return null
  const mobile = isMobile()
  const daily = isDailyMode()
  const maze = mazeRunLabel()
  const cardW = mobile ? 500 : 470
  const btnW = mobile ? 168 : 142
  const btnH = mobile ? 60 : 48
  const best = getBestMs()

  return (
    <UiEntity
      key="ui_win_backdrop"
      uiTransform={{
        positionType: 'absolute',
        position: { top: 0, left: 0 },
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        pointerFilter: 'block',
      }}
      uiBackground={{ color: BACKDROP }}
    >
      {/* Outer HUD key-tile frame: crisp white rim + dark SLOT_BG ring */}
      <UiEntity
        key="ui_win_frame"
        uiTransform={{
          width: cardW,
          borderRadius: RADIUS,
          borderWidth: BORDER_W,
          borderColor: GOLD_BORDER,
          padding: TILE_RING,
          pointerFilter: 'block',
        }}
        uiBackground={{ color: SLOT_BG }}
      >
        <UiEntity
          key="ui_win_panel"
          uiTransform={{
            width: '100%',
            flexDirection: 'column',
            alignItems: 'center',
            padding: { top: 24, bottom: 22, left: 22, right: 22 },
            borderRadius: RADIUS - BORDER_W - TILE_RING,
            pointerFilter: 'block',
          }}
          uiBackground={{ color: PANEL_INNER }}
        >
          <Label
            value={maze ? maze.toUpperCase() + ' COMPLETE!' : daily ? 'DAILY PUZZLE COMPLETE!' : 'YOU WIN!'}
            fontSize={daily ? (mobile ? 30 : 27) : (mobile ? 42 : 34)}
            color={Color4.White()}
            {...UI_FONT_BOLD}
            textAlign="middle-center"
            textWrap="nowrap"
            uiTransform={{ width: '100%', height: mobile ? 50 : 42, margin: { bottom: 14 } }}
          />

          {daily && (
            <UiEntity
              key="ui_win_daily_stats"
              uiTransform={{
                width: '100%',
                flexDirection: 'column',
                alignItems: 'center',
                padding: { top: 12, bottom: 12, left: 16, right: 16 },
                margin: { bottom: 16 },
                borderRadius: 12,
                borderWidth: 2,
                borderColor: STAT_BORDER,
              }}
              uiBackground={{ color: SLOT_BG }}
            >
              {wasLastRunNewBest() && (
                <UiEntity
                  key="ui_win_new_best_badge"
                  uiTransform={{
                    padding: { top: 3, bottom: 3, left: 12, right: 12 },
                    margin: { bottom: 8 },
                    borderRadius: 8,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                  uiBackground={{ color: GOLD }}
                >
                  <Label
                    value="NEW BEST!"
                    fontSize={mobile ? 18 : 14}
                    color={INK}
                    {...UI_FONT_BOLD}
                    textAlign="middle-center"
                    uiTransform={{ width: 'auto', height: mobile ? 24 : 20 }}
                  />
                </UiEntity>
              )}
              <Label
                value={'TIME  ' + (getLastRunMs() === null ? '--:--.--' : formatTime(getLastRunMs()!))}
                fontSize={mobile ? 32 : 26}
                color={Color4.White()}
                {...UI_FONT_BOLD}
                textAlign="middle-center"
                uiTransform={{ width: '100%', height: mobile ? 40 : 34 }}
              />
              <Label
                value={'Best  ' + (best === null ? '--:--.--' : formatTime(best))}
                fontSize={mobile ? 21 : 17}
                color={MUTED}
                {...UI_FONT_BODY}
                textAlign="middle-center"
                uiTransform={{ width: '100%', height: mobile ? 28 : 24, margin: { top: 2 } }}
              />
              {maze && boardFinishPlace() !== '' && (
                <Label
                  key="ui_win_place"
                  value={boardFinishPlace()}
                  fontSize={mobile ? 23 : 19}
                  color={GOLD}
                  {...UI_FONT_BOLD}
                  textAlign="middle-center"
                  uiTransform={{ width: '100%', height: mobile ? 32 : 28, margin: { top: 4 } }}
                />
              )}
            </UiEntity>
          )}

          <Label
            value={maze ? 'Retry ' + maze + '?' : daily ? 'Retry Daily?' : 'Reset Level?'}
            fontSize={mobile ? 24 : 19}
            color={MUTED}
            {...UI_FONT_BODY}
            textAlign="middle-center"
            uiTransform={{ width: '100%', height: mobile ? 32 : 28, margin: { bottom: 18 } }}
          />

          <UiEntity
            key="ui_win_actions"
            uiTransform={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              width: '100%',
            }}
          >
            {/* Primary button: HUD key-tile style (white rim, dark ring, PANEL_LIGHT fill, black Interstate Bold) */}
            <UiEntity
              key="ui_win_yes"
              uiTransform={{
                width: btnW,
                height: btnH,
                margin: { right: 12 },
                borderRadius: 14,
                borderWidth: 3,
                borderColor: GOLD_BORDER,
                padding: 4,
                pointerFilter: 'block',
              }}
              uiBackground={{ color: SLOT_BG }}
              onMouseDown={() => {
                playUiClick()
                if (!isScreenMaskActive()) requestMaskedReset('win')
              }}
            >
              <UiEntity
                uiTransform={{
                  width: '100%',
                  height: '100%',
                  borderRadius: 7,
                  justifyContent: 'center',
                  alignItems: 'center',
                  pointerFilter: 'none',
                }}
                uiBackground={{ color: PANEL_LIGHT }}
              >
                <Label
                  value="YES"
                  fontSize={mobile ? 24 : 19}
                  color={INK}
                  {...UI_FONT_BOLD}
                  textAlign="middle-center"
                  uiTransform={{ width: '100%', height: '100%' }}
                />
              </UiEntity>
            </UiEntity>

            {/* Secondary button: dark slate HUD tile with crisp subtle rim */}
            <UiEntity
              key="ui_win_no"
              uiTransform={{
                width: btnW,
                height: btnH,
                borderRadius: 14,
                borderWidth: 3,
                borderColor: SECONDARY_BORDER,
                justifyContent: 'center',
                alignItems: 'center',
                pointerFilter: 'block',
              }}
              uiBackground={{ color: SLOT_BG }}
              onMouseDown={() => {
                playUiClick()
                if (!isScreenMaskActive()) dismissWinModal()
              }}
            >
              <Label
                value="NO"
                fontSize={mobile ? 24 : 19}
                color={Color4.White()}
                {...UI_FONT_BOLD}
                textAlign="middle-center"
                uiTransform={{ width: '100%', height: '100%' }}
              />
            </UiEntity>
          </UiEntity>
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
