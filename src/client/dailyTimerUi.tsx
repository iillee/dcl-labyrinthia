/**
 * dailyTimerUi.tsx — daily puzzle HUD (Luke, Dec 17): compact top-centre panel just under the overview eye / die row.
 * "Daily · Dec 17", the run timer M:SS.cc, and "Best M:SS.cc" for today's best (this session). Hidden when daily mode is off.
 * Centred with left 50% + negative margin, so it sits in the same place on ultrawide and 16:9 screens.
 */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { CONFIG } from '../config'
import { UI_FONT_BOLD, UI_FONT_BODY } from '../shared/uiFonts'
import { getPracticeSeed, isDailyMode, getDailyDateInfo, getRunElapsedMs, getTimerState, getBestMs, formatTime, mazeRunLabel } from '../level/daily'

const W = 176
const TOP = 86 // top bar: top 8 + 68 px buttons = 76, plus a 10 px gap

export function DailyTimerHud() {
  const practice = getPracticeSeed()
  if ((!practice && !isDailyMode()) || !CONFIG.daily.showHudTimer) return null
  const st = getTimerState()
  const best = getBestMs()
  const timeCol = st === 'finished' ? Color4.create(0.82, 0.45, 1, 1) : Color4.White()
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute', position: { top: TOP, left: '50%' }, margin: { left: -W / 2 }, width: W,
        flexDirection: 'column', alignItems: 'center', padding: { top: 6, bottom: 6, left: 10, right: 10 },
        borderRadius: 12, pointerFilter: 'none',
      }}
      uiBackground={{ color: Color4.create(0.08, 0.08, 0.10, 0.72) }}
    >
      <Label value={practice ? 'Practice · ' + practice : mazeRunLabel() ?? 'Daily · ' + getDailyDateInfo().label} fontSize={13} color={Color4.create(1, 0.85, 0.4, 1)} {...UI_FONT_BOLD} textAlign="middle-center"
        uiTransform={{ width: '100%', height: 18 }} />
      <Label value={formatTime(getRunElapsedMs())} fontSize={26} color={timeCol} {...UI_FONT_BOLD} textAlign="middle-center"
        uiTransform={{ width: '100%', height: 32 }} />
      <Label value={practice ? 'Unranked' : 'Best ' + (best === null ? '--:--.--' : formatTime(best))} fontSize={13} color={Color4.create(0.85, 0.85, 0.9, 1)} {...UI_FONT_BODY} textAlign="middle-center"
        uiTransform={{ width: '100%', height: 18 }} />
    </UiEntity>
  )
}
