/**
 * ui.tsx — debug panel (level stats) + top-centre bar: overview eye, and to its right a die button that rerolls the seed
 * (same randomSeed() as key 1; session.ts, unchanged). The old gear dropdown (seed menu + Stats) is kept below but not shown.
 */
import ReactEcs, { Button, Input, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { CONFIG } from './config'
import { GRID_W, SCENE_SIZE } from './level/generator'
import { SKY_PARCELS } from './level/level'
import { info, nextSeed, prevSeed, randomSeed, resetSeed, requestSeed } from './level/state'
import { OverviewEye, OverviewRow, TileButton, TOP_BTN, TOP_GAP } from './client/overviewUi'
import { AbilityHotbar } from './client/abilityHotbar'
import { getHoldDebugText } from './level/keyOrb'
import { playUiClick } from './client/audio'
import { waterState } from './client/water'
import { DrownBar, DrownDeathOverlay } from './client/drown'
import { WinModal } from './client/winUi'
import { DailyTimerHud } from './client/dailyTimerUi'
import { UI_FONT_BOLD, UI_FONT_BODY, UI_FONT_SYMBOL } from './shared/uiFonts'
import { DailyLeaderboardPanel } from './client/leaderboardUi'
import { toggleDailyLeaderboard, isDailyLeaderboardOpen, closeDailyLeaderboard } from './level/daily'
import { ResetConfirmPanel, isResetConfirmOpen, toggleResetConfirm, closeResetConfirm } from './client/resetConfirmUi'
import { ScreenMask, initScreenMask } from './client/screenMaskUi'

const INK = Color4.create(0.13, 0.13, 0.15, 1)
const MENU_OPEN_FILL = Color4.create(1, 0.88, 0.15, 1) // same yellow plate as the eye while overview is on
const MENU_W = 300
const CLUSTER_W = TOP_BTN * 3 + TOP_GAP * 2 // eye + die + leaderboard star, centred as a group

let menuOpen = false
let seedText = ''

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

/** The old debug panel's lines, as small wrapped text (used by the gear menu's Stats section and the optional old panel). */
function StatsLines(size: number) {
  const s = info
  const blue = Color4.create(0.6, 0.8, 1, 1)
  return [
    <Label key="grid" value={`${GRID_W}x${GRID_W} grid · ${SKY_PARCELS}x${SKY_PARCELS} parcels (${SCENE_SIZE} m)`} fontSize={size} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left" />,
    <Label key="tiles" value={`${s.tiles} tiles · ${s.ramps} ramps · flat tiles L-1/L0/L+1: ${s.levels.join(' / ')}`} fontSize={size} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left" />,
    <Label key="gen" value={`gen ${s.genMs} ms (${s.slices} slices)${s.fallback ? ' · FALLBACK layout' : ''}`} fontSize={size} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left" />,
    !s.shift.on
      ? <Label key="tiers" value="tiers: off (main grid only)" fontSize={size} {...UI_FONT_BODY} color={blue} textAlign="top-left" />
      : [
        <Label key="tiers" value={`tiers ${s.shift.tiers}/${CONFIG.levels.count}: ${s.shift.perTier}`} fontSize={size} {...UI_FONT_BODY} color={blue} textAlign="top-left" />,
        <Label key="cross" value={`${s.shift.tiles} tiles total · ${s.shift.under} crossings · ${s.shift.ms} ms`} fontSize={size} {...UI_FONT_BODY} color={blue} textAlign="top-left" />,
        <Label key="trans" value={`transitions a ${s.shift.a} / a-mirror ${s.shift.am} / b ${s.shift.b}${s.shift.note ? ' · ' + s.shift.note : ''}`} fontSize={size} {...UI_FONT_BODY} color={blue} textAlign="top-left" />,
      ],
    <Label key="dress" value={dressLine()} fontSize={size} {...UI_FONT_BODY} color={Color4.White()} textAlign="top-left" />,
  ]
}

let statsOpen = false

/** Collapsible Stats section at the bottom of the gear dropdown. */
function StatsSection() {
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', margin: { top: 8 } }}>
      <UiEntity
        uiTransform={{ width: '100%', height: 28, padding: { left: 8, right: 8 }, alignItems: 'center', borderRadius: 8, pointerFilter: 'block' }}
        uiBackground={{ color: Color4.create(1, 1, 1, 0.12) }}
        onMouseDown={() => { playUiClick(); statsOpen = !statsOpen }}
      >
        <Label value={(statsOpen ? '▾ ' : '▸ ') + 'Stats'} fontSize={13} color={Color4.White()} {...UI_FONT_SYMBOL} textAlign="middle-left" uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }} />
      </UiEntity>
      {statsOpen && (
        <UiEntity uiTransform={{ flexDirection: 'column', margin: { top: 4 }, padding: { left: 4, right: 4 } }}>
          {StatsLines(11)}
        </UiEntity>
      )}
    </UiEntity>
  )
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

/** Die button in the gear's old spot, same tile frame and 36 px ink glyph. Click (Luke, Dec 17) opens the
 *  "Do you want to reset?" YES/NO drop-down (resetConfirmUi.tsx) instead of resetting; YES there runs randomSeed()
 *  (Retry Daily in daily mode, random reroll otherwise), exactly as the die did before. Yellow plate while it is open. */
function DieButton() {
  return (
    <TileButton id="ui_seed_die" onPress={() => { playUiClick(); if (!isResetConfirmOpen()) closeDailyLeaderboard(); toggleResetConfirm() }}
      fill={isResetConfirmOpen() ? MENU_OPEN_FILL : undefined}>
      <UiEntity uiTransform={{ width: 36, height: 36, pointerFilter: 'none' }}
        uiBackground={{ textureMode: 'stretch', texture: { src: 'assets/images/die.png' }, color: Color4.White() }} />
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

/** Top-centre: overview eye, die to its right. The overview zoom / rotate row opens to the LEFT of the eye.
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
        <DieButton />
      </UiEntity>
      <UiEntity uiTransform={{ width: TOP_BTN, height: TOP_BTN, margin: { left: TOP_GAP } }}>
        <LeaderboardStarButton />
      </UiEntity>
    </UiEntity>
  )
}

function applyTypedSeed(v: string): void {
  const n = parseInt(v.replace(/[^0-9]/g, ''), 10)
  if (Number.isFinite(n) && n >= 1) { requestSeed(n); seedText = '' }
}

const mbtn = { width: (MENU_W - 20 - 8) / 2, height: 38, margin: { right: 8, top: 8 } }

/** Dropdown under the gear: seed status, typed seed + Go, Random (key 1), Next, Prev, Config seed. */
/** Menu left offset from screen centre: normally the gear's left edge; shifted left if the menu would leave a narrow canvas. */
function menuLeft(): number {
  const c = UiCanvasInformation.getOrNull(engine.RootEntity)
  const uiW = c && c.height > 0 ? (c.width / c.height) * 1080 : 1280
  return Math.min(TOP_GAP / 2, uiW / 2 - MENU_W - 8)
}

function SeedMenu() {
  if (!menuOpen) return null
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        // gear's left edge = screen centre + TOP_GAP / 2; the menu hangs from there and grows to the right, away from the
        // overview row (left of the eye). If it would run off a narrow screen, shift it left but keep 8 px from the edge.
        position: { top: 8 + TOP_BTN + 8, left: '50%' }, margin: { left: menuLeft() },
        width: MENU_W, flexDirection: 'column', padding: 10, borderRadius: 18,
        borderWidth: 4, borderColor: Color4.create(1, 1, 1, 0.95), pointerFilter: 'block',
      }}
      uiBackground={{ color: Color4.create(0.08, 0.08, 0.10, 0.96) }}
    >
      <Label value={seedHead()} fontSize={16} color={Color4.create(0.7, 1, 0.8, 1)} {...UI_FONT_BOLD} textAlign="middle-left" uiTransform={{ height: 24 }} />
      <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', margin: { top: 6 } }}>
        <Input
          placeholder="Type a seed"
          value={seedText}
          fontSize={15}
          color={Color4.White()}
          onChange={(v) => { seedText = v }}
          onSubmit={(v) => applyTypedSeed(v)}
          uiTransform={{ width: MENU_W - 20 - 70 - 8, height: 38, margin: { right: 8 }, padding: { left: 8, right: 8 } }}
          uiBackground={{ color: Color4.create(1, 1, 1, 0.12) }}
        />
        <Button value="Go" variant="primary" fontSize={14} uiTransform={{ width: 70, height: 38 }} onMouseDown={() => applyTypedSeed(seedText)} />
      </UiEntity>
      <UiEntity uiTransform={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Button value="Random seed (1)" variant="primary" fontSize={13} uiTransform={mbtn} onMouseDown={randomSeed} />
        <Button value="Next seed" variant="secondary" fontSize={13} uiTransform={mbtn} onMouseDown={nextSeed} />
        <Button value="Prev seed" variant="secondary" fontSize={13} uiTransform={mbtn} onMouseDown={prevSeed} />
        <Button value={`Config seed (${CONFIG.seed})`} variant="secondary" fontSize={13} uiTransform={mbtn} onMouseDown={resetSeed} />
      </UiEntity>
      <StatsSection />
    </UiEntity>
  )
}

/** Invisible full-screen layer under the top bar: a click outside the menu closes it. */
function CloseCatcher() {
  if (!menuOpen) return null
  return (
    <UiEntity
      uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'block' }}
      onMouseDown={() => { menuOpen = false }}
    />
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
      <DailyLeaderboardPanel />
      <AbilityHotbar />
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

export function setupUi(): void {
  initScreenMask()
  ReactEcsRenderer.setUiRenderer(Root)
}
