/**
 * leaderboardUi.tsx — Daily Leaderboard panel (Luke, Dec 17), opened by the star button in the top bar.
 * Modelled on Cryocene's leaderboard (dcl-snowdrift src/client/ui/layers/layer.leaderboard.tsx): dark card just below the
 * top button row, gold heading, "# / Player / Time" column header, alternating row tint, the local player's name in gold,
 * small X close in the top-right corner. Framed in Labyrinthia's HUD key-tile style (winUi.tsx) and set in Interstate.
 * Rows come only from real data. Daily game: this player's finished runs today (daily.ts). Seed maze: the saved board of this
 * maze (seedMaze/board.ts), by drains and then time, with a Depth column and your own row below when you are not in the top.
 */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { boardRows } from '../seedMaze/board'
import { playUiClick } from './audio'
import { RADIUS, BORDER_W, GOLD_BORDER, SLOT_BG, TILE_RING } from './abilityHotbar'
import { UI_FONT_BOLD, UI_FONT_BODY } from '../shared/uiFonts'
import {
  getDailyLeaderboardEntries, isDailyLeaderboardOpen, closeDailyLeaderboard, getDailyDateInfo, formatTime, mazeRunLabel,
} from '../level/daily'

const WHITE = Color4.White()
const DIM = Color4.create(1, 1, 1, 0.55)
const GOLD = Color4.create(1, 0.8, 0.3, 1)
const SILVER = Color4.create(0.8, 0.82, 0.87, 1)
const BRONZE = Color4.create(0.85, 0.55, 0.32, 1)
const PANEL_INNER = Color4.create(0.11, 0.11, 0.14, 0.97)
const ROW_TINT = Color4.create(1, 1, 1, 0.05)
const CLOSE_BG = Color4.create(1, 1, 1, 0.1)

const TOP = 86 // below the top bar (top 8 + 68 px buttons = 76) plus a 10 px gap, as Cryocene lands below its button row
const SHOW = 10

function rankColor(i: number): Color4 {
  return i === 0 ? GOLD : i === 1 ? SILVER : i === 2 ? BRONZE : WHITE
}

function clipName(name: string, max: number): string {
  return name.length > max ? name.slice(0, Math.max(1, max - 1)) + '…' : name
}

export function DailyLeaderboardPanel() {
  if (!isDailyLeaderboardOpen()) return null
  const mobile = isMobile()
  const panelW = mobile ? 470 : 500
  const rowH = mobile ? 38 : 32
  const rowFont = mobile ? 21 : 17
  const headFont = mobile ? 17 : 14
  const colRank = mobile ? 56 : 48
  const colTime = mobile ? 120 : 110
  const nameLen = mazeRunLabel() ? (mobile ? 12 : 17) : mobile ? 16 : 20
  const closePx = mobile ? 38 : 30
  const d = getDailyDateInfo()
  const maze = mazeRunLabel()
  const colDepth = mobile ? 110 : 96
  const board = maze ? boardRows() : null
  const rows = board ? board.rows : getDailyLeaderboardEntries().slice(0, SHOW).map((r, i) => ({ place: i + 1, name: r.name, depth: '', ms: r.timeMs, mine: !!r.isLocal }))
  const dateLabel = (maze ?? d.label + ', ' + d.key.slice(0, 4)).toUpperCase()

  const cell = (k: string, w: number, value: string, color: Color4, font: number, align: 'middle-left' | 'middle-right', bold: boolean) => (
    <Label key={k} value={value} fontSize={font} color={color} {...(bold ? UI_FONT_BOLD : UI_FONT_BODY)} textAlign={align}
      textWrap="nowrap" uiTransform={{ width: w, minWidth: w, height: rowH, flexShrink: 0 }} />
  )

  return (
    <UiEntity
      key="ui_daily_lb_anchor"
      uiTransform={{ positionType: 'absolute', position: { top: TOP, left: 0 }, width: '100%', flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}
    >
      {/* HUD key-tile frame: crisp white rim + dark SLOT_BG ring */}
      <UiEntity
        key="ui_daily_lb_frame"
        uiTransform={{ width: panelW, borderRadius: RADIUS, borderWidth: BORDER_W, borderColor: GOLD_BORDER, padding: TILE_RING, pointerFilter: 'block' }}
        uiBackground={{ color: SLOT_BG }}
      >
        <UiEntity
          key="ui_daily_lb_panel"
          uiTransform={{
            width: '100%', flexDirection: 'column', alignItems: 'stretch',
            padding: { top: 16, bottom: 18, left: 18, right: 18 },
            borderRadius: RADIUS - BORDER_W - TILE_RING, positionType: 'relative', pointerFilter: 'block',
          }}
          uiBackground={{ color: PANEL_INNER }}
        >
          <Label key="ui_daily_lb_title" value={maze ? 'LEADERBOARD' : 'DAILY LEADERBOARD'} fontSize={mobile ? 26 : 22} color={GOLD} {...UI_FONT_BOLD}
            textAlign="middle-center" uiTransform={{ width: '100%', height: mobile ? 34 : 30, margin: { top: 4 } }} />
          <Label key="ui_daily_lb_date" value={dateLabel} fontSize={mobile ? 17 : 14} color={DIM} {...UI_FONT_BODY}
            textAlign="middle-center" uiTransform={{ width: '100%', height: mobile ? 24 : 20, margin: { bottom: 10 } }} />

          {rows.length > 0 && (
            <UiEntity key="ui_daily_lb_head" uiTransform={{ width: '100%', height: rowH - 6, flexDirection: 'row', alignItems: 'center' }}>
              {cell('ui_daily_lb_h_rank', colRank, '#', WHITE, headFont, 'middle-left', true)}
              <Label key="ui_daily_lb_h_name" value="Player" fontSize={headFont} color={DIM} {...UI_FONT_BOLD} textAlign="middle-left"
                uiTransform={{ flexGrow: 1, height: rowH - 6 }} />
              {maze && cell('ui_daily_lb_h_depth', colDepth, 'Depth', DIM, headFont, 'middle-right', true)}
              {cell('ui_daily_lb_h_time', colTime, 'Time', DIM, headFont, 'middle-right', true)}
            </UiEntity>
          )}

          {rows.map((r, i) => (
            <UiEntity
              key={`ui_daily_lb_row_${i}`}
              uiTransform={{ width: '100%', height: rowH, flexDirection: 'row', alignItems: 'center', borderRadius: 6, padding: { left: 6, right: 6 } }}
              uiBackground={{ color: i % 2 === 0 ? ROW_TINT : Color4.create(1, 1, 1, 0) }}
            >
              {cell(`ui_daily_lb_r${i}_rank`, colRank - 6, `${r.place}`, rankColor(r.place - 1), rowFont, 'middle-left', true)}
              <Label key={`ui_daily_lb_r${i}_name`} value={clipName(r.name, nameLen)} fontSize={rowFont} color={r.mine ? GOLD : WHITE}
                {...UI_FONT_BODY} textAlign="middle-left" textWrap="nowrap" uiTransform={{ flexGrow: 1, height: rowH }} />
              {maze && cell(`ui_daily_lb_r${i}_depth`, colDepth, r.depth, r.depth === 'Finished' ? GOLD : WHITE, rowFont, 'middle-right', false)}
              {cell(`ui_daily_lb_r${i}_time`, colTime - 6, formatTime(r.ms), WHITE, rowFont, 'middle-right', true)}
            </UiEntity>
          ))}

          {rows.length === 0 && (
            <UiEntity key="ui_daily_lb_empty" uiTransform={{ width: '100%', flexDirection: 'column', alignItems: 'center', padding: { top: 14, bottom: 10, left: 8, right: 8 } }}>
              <Label value={maze ? 'No times recorded yet' : 'No times recorded yet today'} fontSize={mobile ? 22 : 18} color={WHITE} {...UI_FONT_BOLD}
                textAlign="middle-center" uiTransform={{ width: '100%', height: mobile ? 30 : 26 }} />
              <Label value={maze ? 'Put an orb in its bowl to claim #1!' : 'Finish the daily puzzle to claim #1!'} fontSize={mobile ? 19 : 15} color={DIM} {...UI_FONT_BODY}
                textAlign="middle-center" uiTransform={{ width: '100%', height: mobile ? 28 : 22, margin: { top: 4 } }} />
            </UiEntity>
          )}

          {board && !board.saved && (
            <Label key="ui_daily_lb_offline" value="Connecting… only your own runs are shown" fontSize={mobile ? 17 : 14} color={DIM} {...UI_FONT_BODY}
              textAlign="middle-center" uiTransform={{ width: '100%', height: mobile ? 26 : 22, margin: { top: 8 } }} />
          )}

          {/* Close: small X in the top-right corner (Cryocene) */}
          <UiEntity
            key="ui_daily_lb_close"
            uiTransform={{ positionType: 'absolute', position: { top: 10, right: 10 }, width: closePx, height: closePx, borderRadius: 8, alignItems: 'center', justifyContent: 'center', pointerFilter: 'block' }}
            uiBackground={{ color: CLOSE_BG }}
            onMouseDown={() => { playUiClick(); closeDailyLeaderboard() }}
          >
            <Label value="X" fontSize={Math.round(closePx * 0.55)} color={WHITE} {...UI_FONT_BOLD} textAlign="middle-center"
              uiTransform={{ width: closePx, height: closePx, pointerFilter: 'none' }} />
          </UiEntity>
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
