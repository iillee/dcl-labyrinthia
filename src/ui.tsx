/** Labyrinthia HUD and seed controls. */
import ReactEcs, { Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { CONFIG } from './config'
import { GRID_W, SCENE_SIZE } from './level/generator'
import { SKY_PARCELS } from './level/level'
import { info } from './level/state'
import { OverviewEye, OverviewRow, TileButton, TOP_BTN, TOP_GAP } from './client/overviewUi'
import { AbilityHotbar } from './client/abilityHotbar'
import { getHoldDebugText } from './level/keyOrb'
import { playUiClick } from './client/audio'
import { waterState } from './client/water'
import { DrownBar, DrownDeathOverlay } from './client/drown'
import { WinModal } from './client/winUi'
import { DailyTimerHud } from './client/dailyTimerUi'
import { UI_FONT_BOLD, UI_FONT_BODY } from './shared/uiFonts'
import { DailyLeaderboardPanel } from './client/leaderboardUi'
import { toggleDailyLeaderboard, isDailyLeaderboardOpen, closeDailyLeaderboard } from './level/daily'
import { ResetConfirmPanel, isResetConfirmOpen, toggleResetConfirm, closeResetConfirm } from './client/resetConfirmUi'
import { ScreenMask, initScreenMask } from './client/screenMaskUi'
import { boardNote } from './seedMaze/board'
import { mazeState } from './seedMaze/state'
import { DebugDrainButton } from './client/debugDrainUi' // TEMP debug drain

const MENU_OPEN_FILL = Color4.create(1, 0.88, 0.15, 1) // same yellow plate as the eye while overview is on
const CLUSTER_W = TOP_BTN * 3 + TOP_GAP * 2 // eye, restart, leaderboard (reroll hidden for now)


function seedHead(): string {
  const s = info
  return s.status === 'built' ? `Seed ${s.requestedSeed}${s.winningSeed !== s.requestedSeed ? ` → ${s.winningSeed}` : ''}`
    : s.status === 'generating' ? `Generating seed ${s.requestedSeed}…`
      : s.status === 'failed' ? `No valid level from seed ${s.requestedSeed}`
        : 'Waiting for seed…'
}

function dressLine(): string {
  const d = info.dress
  return !d.on ? 'dress: off'
    : `dress ${d.swapped}/${d.eligible} (${Math.round(100 * d.swapped / Math.max(1, d.eligible))}%)${d.byVariant ? ' · ' + d.byVariant : ''}`
}

function Panel() {
  const s = info
  if (!CONFIG.debugPanel) return null
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 70, left: 12 }, width: 380, flexDirection: 'column', padding: 10, pointerFilter: 'none' }}
      uiBackground={{ color: Color4.create(0, 0, 0, 0.55) }}
    >
      <Label value="Labyrinthia" fontSize={18} color={Color4.White()} {...UI_FONT_BOLD} textAlign="top-left" />
      <Label value={seedHead()} fontSize={16} color={Color4.create(0.7, 1, 0.8, 1)} {...UI_FONT_BOLD} textAlign="top-left" />
      <Label
        value={`${GRID_W}x${GRID_W} grid · ${SKY_PARCELS}x${SKY_PARCELS} parcels (${SCENE_SIZE} m) · ${s.tiles} tiles · ${s.ramps} ramps`}
        fontSize={12} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left"
      />
      <Label
        value={`flat tiles L-1/L0/L+1: ${s.levels.join(' / ')} · gen ${s.genMs} ms (${s.slices} slices)${s.fallback ? ' · FALLBACK layout' : ''}`}
        fontSize={12} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left"
      />
      <Label
        value={!s.shift.on ? 'tiers: off (main grid only)'
          : `tiers ${s.shift.tiers}/${CONFIG.levels.count}: ${s.shift.perTier}\n${s.shift.tiles} tiles total · ${s.shift.under} crossings · transitions a ${s.shift.a} / a-mirror ${s.shift.am} / b ${s.shift.b} · ${s.shift.ms} ms${s.shift.note ? ' · ' + s.shift.note : ''}`}
        fontSize={12} {...UI_FONT_BODY} color={Color4.create(0.6, 0.8, 1, 1)} textAlign="top-left"
      />
      <Label value={dressLine()} fontSize={12} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left" />
    </UiEntity>
  )
}

function SeedButton({ action }: { action: 'reset' | 'reroll' }) {
  const reset = action === 'reset'
  return (
    <TileButton id={reset ? 'ui_seed_reset' : 'ui_seed_die'}
      onPress={() => { playUiClick(); closeDailyLeaderboard(); toggleResetConfirm(action) }}
      fill={isResetConfirmOpen(action) ? MENU_OPEN_FILL : undefined}>
      <UiEntity uiTransform={{ width: 36, height: 36, pointerFilter: 'none' }}
        uiBackground={{ textureMode: 'stretch', texture: { src: reset ? 'assets/images/restart.png' : 'assets/images/die.png' }, color: Color4.White() }} />
    </TileButton>
  )
}

/** Star button (Luke, Dec 17): same tile frame as the eye / die, opens the Daily Leaderboard; yellow plate while it is open. */
function LeaderboardStarButton() {
  return (
    <TileButton id="ui_leaderboard_star" onPress={() => { playUiClick(); if (!isDailyLeaderboardOpen()) closeResetConfirm(); toggleDailyLeaderboard() }}
      fill={isDailyLeaderboardOpen() ? MENU_OPEN_FILL : undefined}>
      <UiEntity uiTransform={{ width: 40, height: 40, pointerFilter: 'none' }}
        uiBackground={{ textureMode: 'stretch', texture: { src: 'assets/images/star.png' }, color: Color4.White() }} />
    </TileButton>
  )
}

/** Top-centre: overview eye, restart, reroll and leaderboard. The overview zoom / rotate row opens to the LEFT of the eye.
 *  The row measures the canvas, so it also fits ultrawide. */
function TopBar() {
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 8, left: 0 }, width: '100%', height: TOP_BTN, flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}
    >
      <UiEntity uiTransform={{ width: TOP_BTN, height: TOP_BTN }}>
        <OverviewRow desktop={!isMobile()} clusterW={CLUSTER_W} />
        <OverviewEye />
      </UiEntity>
      <UiEntity uiTransform={{ width: TOP_BTN, height: TOP_BTN, margin: { left: TOP_GAP } }}>
        <SeedButton action="reset" />
      </UiEntity>
      {/* Reroll button hidden for deploy (Luke, Dec 29). Restore: <SeedButton action="reroll" /> slot here and CLUSTER_W x4. */}
      <UiEntity uiTransform={{ width: TOP_BTN, height: TOP_BTN, margin: { left: TOP_GAP } }}>
        <LeaderboardStarButton />
        {!CONFIG.seedMaze.enabled && <DebugDrainButton />} {/* TEMP debug drain: right of the star */}
      </UiEntity>
    </UiEntity>
  )
}

/** Blue full-screen tint while the player's head is under the water (Flagtag UnderwaterLayer). */
function UnderwaterTint() {
  if (!waterState.underwater) return null
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none' }}
      uiBackground={{ color: Color4.create(0.15, 0.35, 0.55, 0.45) }}
    />
  )
}

function Root() {
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, pointerFilter: 'none' }}>
      <UnderwaterTint />
      <DrownDeathOverlay />
      <Panel />
      <TopBar />
      <DailyTimerHud />
      {CONFIG.seedMaze.enabled && <SeedMazeLabel />}
      {CONFIG.seedMaze.enabled && <DrainNote />}
      <DailyLeaderboardPanel />
      <AbilityHotbar />
      {info.fallbackWarning !== '' && (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 68, left: 0 }, width: '100%', justifyContent: 'center', pointerFilter: 'none' }}>
          <UiEntity uiTransform={{ padding: { top: 5, bottom: 5, left: 12, right: 12 }, borderRadius: 8 }} uiBackground={{ color: Color4.create(0.55, 0.25, 0.05, 0.85) }}>
            <Label value={info.fallbackWarning} fontSize={13} color={Color4.White()} {...UI_FONT_BOLD} textAlign="middle-center" />
          </UiEntity>
        </UiEntity>
      )}
      {getHoldDebugText() !== '' && (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 70, left: 0 }, width: '100%', justifyContent: 'center', pointerFilter: 'none' }}>
          <UiEntity uiTransform={{ padding: { top: 6, bottom: 6, left: 14, right: 14 }, borderRadius: 10 }} uiBackground={{ color: Color4.create(0, 0, 0, 0.6) }}>
            <Label value={getHoldDebugText()} fontSize={18} color={Color4.White()} {...UI_FONT_BOLD} textAlign="middle-center" />
          </UiEntity>
        </UiEntity>
      )}
      <DrownBar />
      <ScreenMask />
      {/* Reset UI drawn above the mask so it stays visible while the mask slides in under it. */}
      <ResetConfirmPanel />
      <WinModal />
    </UiEntity>
  )
}

/** Seed maze test: which seed this is and who is around. Under the top bar, out of the way while a panel is open there. */
function SeedMazeLabel() {
  if (isDailyLeaderboardOpen() || isResetConfirmOpen()) return null
  const m = mazeState
  const players = m.connected ? `${m.here} other players here, ${m.elsewhere} in other seeds` : 'Connecting to other players…'
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: CONFIG.daily.showHudTimer ? 180 : 86, left: 0 }, width: '100%', justifyContent: 'center', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ padding: { top: 6, bottom: 6, left: 14, right: 14 }, borderRadius: 10 }} uiBackground={{ color: Color4.create(0, 0, 0, 0.6) }}>
        <Label value={`Seed ${m.seed}  ·  ${players}`} fontSize={16} color={Color4.White()} {...UI_FONT_BOLD} textAlign="middle-center" />
      </UiEntity>
    </UiEntity>
  )
}

/** Seed maze: depth, time and place, for a few seconds after an orb went into its bowl. Below the seed label. */
function DrainNote() {
  const text = boardNote()
  if (text === null || isDailyLeaderboardOpen() || isResetConfirmOpen()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: CONFIG.daily.showHudTimer ? 226 : 132, left: 0 }, width: '100%', justifyContent: 'center', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ padding: { top: 8, bottom: 8, left: 20, right: 20 }, borderRadius: 12 }} uiBackground={{ color: Color4.create(0.08, 0.08, 0.1, 0.85) }}>
        <Label value={text} fontSize={isMobile() ? 26 : 24} color={Color4.create(1, 0.8, 0.3, 1)} {...UI_FONT_BOLD} textAlign="middle-center" textWrap="nowrap" />
      </UiEntity>
    </UiEntity>
  )
}

export function setupUi(): void {
  initScreenMask()
  ReactEcsRenderer.setUiRenderer(Root)
}
