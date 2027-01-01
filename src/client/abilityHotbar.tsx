/**
 * abilityHotbar.tsx — bottom-centre hotbar: DASH (E) left, ROLL (F) right (BURST is hidden unless CONFIG.abilities.burst.enabled). Ported from Pixelwars client/abilityHotbar.tsx
 * (look and geometry unchanged). Gold fill = recharge progress, seconds left shown while cooling. Gold tooltip chip tucked under
 * each slot while that ability is ready (tapping it fires it too). Mobile: circle buttons above the native jump button.
 * Burst is UI only here: no effect and no key (F is unassigned), so its slot is permanently dimmed and has no tooltip.
 * Dropped: the "alternate rounds" chip (Pixelwars round modes).
 */

import ReactEcs, { UiEntity, Label } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { getDashHud, triggerDash, getRollHud, triggerRoll, getBurstHud, requestBurst } from './abilityState'
import { getInteract, pressInteract, releaseInteract } from './interact'
import { isHoldingKey, getHeldKeyColor, getKeyChargeFraction, isKeyCharging, isKeyBurnoutFlash, pressKeyAction } from '../level/keyOrb'
import { CONFIG } from '../config'
import { UI_FONT_BOLD, UI_FONT_SYMBOL } from '../shared/uiFonts'

export const SLOT_BG = Color4.create(0.08, 0.08, 0.10, 1)
const GOLD = Color4.create(1.0, 0.8, 0.3, 1)
export const GOLD_BORDER = Color4.create(1, 1, 1, 0.95)
const GOLD_FILL = Color4.create(1, 1, 1, 0.9)
const WHITE_BORDER = Color4.create(1, 1, 1, 0.75)
const DIM_BORDER = Color4.create(1, 1, 1, 0.3)
const BLACK = Color4.create(0, 0, 0, 1)
const WHITE = Color4.White()
/** The one light panel colour shared by the hotbar, clock, score bar and summary tables. */
export const PANEL_LIGHT = WHITE
/** Dark ring between the light rim and a light fill (clock, top painters, overview buttons). */
export const TILE_RING = 6
const DIM = Color4.create(1, 1, 1, 0.35)
const CHIP_BG = Color4.create(0.1, 0.1, 0.1, 0.92) // = COUNTDOWN_BG in ui.tsx
/** Orb icon shown in the F slot while an orb is held (Luke, Dec 17), colour-matched to the held orb: magenta / blue / yellow / green / cyan / orange / violet. */
const ORB_ICON = 'assets/images/orb-icon.png'
const ORB_ICONS: Record<'magenta' | 'blue' | 'yellow' | 'green' | 'cyan' | 'orange' | 'violet', string> = {
  blue: 'assets/images/orb-icon-yellow.png',
  magenta: ORB_ICON,
  yellow: 'assets/images/orb-icon-yellow.png',
  green: 'assets/images/orb-icon-green.png',
  cyan: 'assets/images/orb-icon-cyan.png',
  orange: 'assets/images/orb-icon-orange.png',
  violet: 'assets/images/orb-icon-violet.png',
}
const ORB_ICON_SET = new Set<string>(Object.values(ORB_ICONS))
const isOrbIcon = (src: string | undefined) => src !== undefined && ORB_ICON_SET.has(src)

export const RADIUS = 18
const RADIUS_SM = 12
export const BORDER_W = 4
const FILL_INSET = BORDER_W + 2
const SLOT_MARGIN_X = 8

type Geo = {
  slot: number; icon: number; bottom: number; halfRow: number; tipH: number
  tipBorder: number; tipPadX: number; tipFont: number
  bridgeInner: number; bridgeW: number
  /** How far the chip's inner end tucks under the slot (px). = snowdrift's
   *  bridge depth into the button (desktop 24, mobile 38), so the chip's
   *  inner edge lands where snowdrift's gold connector starts. */
  tuck: number
}
const DESKTOP: Geo = { slot: 72, icon: 40, bottom: 30, halfRow: 80, tipH: 71, tipBorder: 3, tipPadX: 14, tipFont: 20, bridgeInner: 56, bridgeW: 50, tuck: 48 }
const MOBILE: Geo = { slot: 112, icon: 64, bottom: 0, halfRow: 128, tipH: 112, tipBorder: 4, tipPadX: 20, tipFont: 32, bridgeInner: 90, bridgeW: 80, tuck: 72 }

type Hud = { show: boolean; enabled: boolean; ready: boolean; cooldown: number; cooldownFrac: number; text?: string; recovering?: boolean; fillColor?: Color4; pulse?: boolean }
/** Walk-only brace. Slot tint only — no LOCK label, ring, disc, or volume mesh. */
const LOCK_TINT = Color4.create(1, 0.78, 0.35, 1)
/** Flagtag blue boomerang charge & burnout palette (flagtag src/shared/abilityLoad.ts). */
const CHARGE_BLUE = Color4.create(0.3, 0.6, 1.0, 0.75)
const CHARGE_BLUE_BORDER = Color4.create(0.3, 0.6, 1.0, 1.0)
const CHARGE_GOLD = Color4.create(1.0, 0.84, 0.0, 0.85)
const CHARGE_GOLD_BORDER = Color4.create(1.0, 0.84, 0.0, 1.0)
const BURNOUT_RED = Color4.create(1.0, 0.15, 0.1, 0.9)
const BURNOUT_RED_BORDER = Color4.create(1.0, 0.15, 0.1, 1.0)

export function KeyHint(props: { label: string }) {
  if (isMobile() || !props.label) return null
  return (
    <Label
      key={`ui_pvp_key_${props.label}`}
      value={`<b>${props.label}</b>`}
      fontSize={14}
      color={Color4.create(0, 0, 0, 1)}
      {...UI_FONT_BOLD}
      uiTransform={{ positionType: 'absolute', position: { top: 6, left: 10 }, width: 16, height: 16 }}
    />
  )
}

function Slot(props: { id: string; keyLabel: string; hud: Hud; glyph?: string; iconSrc?: string; onPress: () => void; onRelease?: () => void; chargeFill?: number; chargeColor?: Color4; borderOverride?: Color4; g: Geo; centerText?: boolean }) {
  const { hud, g } = props
  const hasCharge = props.chargeFill !== undefined && props.chargeColor !== undefined
  const fill = hasCharge ? Math.max(0, Math.min(1, props.chargeFill!)) : (!hud.enabled ? 0 : hud.ready ? 1 : Math.max(0, Math.min(1, 1 - hud.cooldownFrac)))
  const pulse = hud.pulse ? (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(Date.now() / 180))) : 1
  const border = props.borderOverride ?? (!hud.enabled ? DIM_BORDER : (hud.ready || hud.pulse) ? Color4.create(GOLD_BORDER.r, GOLD_BORDER.g, GOLD_BORDER.b, pulse) : WHITE_BORDER)
  const fillCol = hasCharge ? props.chargeColor! : (hud.fillColor ?? GOLD_FILL)
  return (
    <UiEntity
      key={`ui_pvp_slot_${props.id}`}
      uiTransform={{
        width: g.slot, height: g.slot, margin: { left: SLOT_MARGIN_X, right: SLOT_MARGIN_X },
        justifyContent: 'center', alignItems: 'center',
        borderRadius: RADIUS, borderWidth: BORDER_W, borderColor: border, pointerFilter: 'block',
      }}
      uiBackground={{ color: SLOT_BG }}
      onMouseDown={props.onPress}
      onMouseUp={props.onRelease}
      onMouseLeave={props.onRelease}
    >
      {fill > 0.01 && (hasCharge || !isOrbIcon(props.iconSrc)) && (
        <UiEntity
          key={`ui_pvp_fillFrame_${props.id}`}
          uiTransform={{
            positionType: 'absolute', width: '100%', height: '100%',
            padding: { top: FILL_INSET, bottom: FILL_INSET, left: FILL_INSET, right: FILL_INSET },
            flexDirection: 'column', justifyContent: 'flex-end', pointerFilter: 'none',
          }}
        >
          <UiEntity
            key={`ui_pvp_fill_${props.id}`}
            uiTransform={{ width: '100%', height: `${Math.round(fill * 100)}%`, borderRadius: RADIUS_SM }}
            uiBackground={{ color: fillCol }}
          />
        </UiEntity>
      )}
      <KeyHint label={props.keyLabel} />
      {/* Glyph / icon hide while cooling so the countdown is the only centre mark
          (Dash arrows especially — they clutter the seconds). */}
      {props.iconSrc ? (
        <UiEntity
          key={`ui_pvp_icon_${props.id}`}
          uiTransform={{ width: g.icon, height: g.icon, pointerFilter: 'none' }}
          uiBackground={{ textureMode: 'stretch', texture: { src: props.iconSrc }, color: isOrbIcon(props.iconSrc) ? WHITE : hud.enabled ? ((props.id === 'lunge' || props.id === 'roll') ? Color4.create(0, 0, 0, 1) : WHITE) : DIM }}
        />
      ) : null}
      {hud.text ? (
        <Label
          key={`ui_pvp_text_${props.id}`}
          value={`<b>${hud.text}</b>`}
          fontSize={Math.round(g.slot * (props.centerText ? 0.22 : 0.18))}
          color={hud.fillColor ? ((hud.fillColor.r > 0.7 && hud.fillColor.g > 0.6) ? BLACK : WHITE) : (fill > 0.2 ? BLACK : WHITE)}
          {...UI_FONT_BOLD}
          textAlign="middle-center"
          uiTransform={props.centerText
            ? { positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%' }
            : { positionType: 'absolute', position: { bottom: Math.round(g.slot * 0.06), left: 0 }, width: '100%', height: Math.round(g.slot * 0.22) }}
        />
      ) : null}
      {!props.iconSrc ? (
        <Label
          key={`ui_pvp_glyph_${props.id}`}
          value={props.glyph ?? ''}
          fontSize={Math.round(g.icon * 0.9)}
          color={!hud.enabled ? DIM : hud.ready ? BLACK : WHITE}
          {...UI_FONT_SYMBOL}
          textAlign="middle-center"
          uiTransform={{ width: g.icon, height: g.icon }}
        />
      ) : null}
    </UiEntity>
  )
}

function Tooltip(props: { id: string; side: 'left' | 'right'; text: string; onPress: () => void; g: Geo }) {
  const { g } = props
  const mobile = isMobile()
  return (
    <UiEntity
      key={`ui_pvp_tip_${props.id}`}
      uiTransform={{
        positionType: 'absolute',
        position: props.side === 'left' ? { bottom: g.bottom, right: '50%' } : { bottom: g.bottom, left: '50%' },
        // Underlap: inner end starts `tuck` px inside the slot footprint
        // (halfRow = slot outer edge) and hides behind the slot, which
        // paints later. Inner padding grows by `tuck` so the text clears.
        margin: props.side === 'left' ? { right: g.halfRow - g.tuck } : { left: g.halfRow - g.tuck },
        height: g.tipH, flexDirection: 'row', alignItems: 'center',
        padding: props.side === 'left'
          ? { left: g.tipPadX, right: g.tipPadX + g.tuck }
          : { left: g.tipPadX + g.tuck, right: g.tipPadX },
        borderRadius: RADIUS, borderWidth: g.tipBorder, borderColor: GOLD_BORDER, pointerFilter: 'block',
      }}
      uiBackground={{ color: WHITE }}
      onMouseDown={props.onPress}
    >
      <Label
        key={`ui_pvp_tipLabel_${props.id}`}
        value={mobile ? props.text : `<b>${props.text}</b>`}
        fontSize={g.tipFont}
        color={BLACK}
        {...UI_FONT_BOLD}
        textAlign="middle-left"
        uiTransform={{ width: 'auto', height: Math.round(g.tipFont * 1.6) }}
      />
    </UiEntity>
  )
}

function Bridge(props: { id: string; side: 'left' | 'right'; g: Geo }) {
  const { g } = props
  return (
    <UiEntity
      key={`ui_pvp_bridge_${props.id}`}
      uiTransform={{
        positionType: 'absolute',
        position: props.side === 'left' ? { bottom: g.bottom, right: '50%' } : { bottom: g.bottom, left: '50%' },
        margin: props.side === 'left' ? { right: g.bridgeInner } : { left: g.bridgeInner },
        width: g.bridgeW, height: g.tipH, pointerFilter: 'none',
      }}
      uiBackground={{ color: WHITE }}
    />
  )
}

/** Mobile circles (virtual px on the 1920x1080 canvas). Native jump button estimate: centre JUMP_CX_RIGHT from the
 *  right edge, JUMP_CY_BOTTOM from the bottom, diameter JUMP_D. Tune these in-world. */
const JUMP_CX_RIGHT = 150
const JUMP_CY_BOTTOM = 90
const JUMP_D = 170
const CIRCLE_D = 140 // ability circle diameter (≈ jump)
const CIRCLE_GAP = 12 // equal gap jump → lunge → burst
const CIRCLE_RING = 6
const CIRCLE_X_OFFSET = 70 // extra shift right of the jump centre line (centres 150 − 70 = 80 px from the right edge)
const CIRCLE_ICON_FRAC = 0.72 // icon size as a fraction of the circle diameter
const CIRCLE_READY = Color4.create(1.0, 0.78, 0.15, 1) // gold ring while ready
const CIRCLE_INK = Color4.create(0.13, 0.13, 0.15, 1)

function CircleButton(props: { id: string; hud: Hud; iconSrc?: string; onPress: () => void; onRelease?: () => void; chargeFill?: number; chargeColor?: Color4; borderOverride?: Color4; bottom: number; centerText?: boolean }) {
  const { hud } = props
  const hasCharge = props.chargeFill !== undefined && props.chargeColor !== undefined
  const cooling = hud.enabled && !hud.ready && hud.cooldown > 0
  const fill = hasCharge ? Math.max(0, Math.min(1, props.chargeFill!)) : (!hud.enabled ? 0 : hud.ready ? 1 : Math.max(0, Math.min(1, 1 - hud.cooldownFrac)))
  const pulse = hud.pulse ? (0.7 + 0.3 * (0.5 + 0.5 * Math.sin(Date.now() / 180))) : 1
  const ring = props.borderOverride ?? ((hud.ready || hud.pulse) ? Color4.create(CIRCLE_READY.r, CIRCLE_READY.g, CIRCLE_READY.b, pulse) : CIRCLE_INK)
  const fillCol = hasCharge ? props.chargeColor : hud.fillColor
  const iconCol = !hud.enabled || cooling ? Color4.create(0, 0, 0, 0.25) : Color4.create(0, 0, 0, 1)
  return (
    <UiEntity key={`ui_pvp_circle_${props.id}`}
      uiTransform={{ positionType: 'absolute', position: { right: JUMP_CX_RIGHT - CIRCLE_X_OFFSET - CIRCLE_D / 2, bottom: props.bottom }, width: CIRCLE_D, height: CIRCLE_D,
        borderRadius: CIRCLE_D / 2, borderWidth: CIRCLE_RING, borderColor: ring, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' }}
      uiBackground={{ color: isOrbIcon(props.iconSrc) ? SLOT_BG : hud.recovering ? LOCK_TINT : PANEL_LIGHT }}
      onMouseDown={props.onPress}
      onMouseUp={props.onRelease}
      onMouseLeave={props.onRelease}>
      {fill > 0.01 && fillCol && (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: CIRCLE_RING, bottom: CIRCLE_RING, left: CIRCLE_RING, right: CIRCLE_RING }, borderRadius: (CIRCLE_D - CIRCLE_RING * 2) / 2, flexDirection: 'column', justifyContent: 'flex-end', pointerFilter: 'none' }}>
          <UiEntity uiTransform={{ width: '100%', height: `${Math.round(fill * 100)}%`, borderRadius: (CIRCLE_D - CIRCLE_RING * 2) / 2 }} uiBackground={{ color: fillCol }} />
        </UiEntity>
      )}
      {props.iconSrc ? (
        <UiEntity uiTransform={{ width: Math.round(CIRCLE_D * CIRCLE_ICON_FRAC), height: Math.round(CIRCLE_D * CIRCLE_ICON_FRAC), pointerFilter: 'none' }}
          uiBackground={{ textureMode: 'stretch', texture: { src: props.iconSrc }, color: isOrbIcon(props.iconSrc) ? WHITE : iconCol }} />
      ) : null}
      {cooling && !props.centerText && <Label value={`${Math.ceil(hud.cooldown)}`} fontSize={Math.round(CIRCLE_D * 0.4)} color={CIRCLE_INK} {...UI_FONT_BOLD} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ positionType: 'absolute', position: { top: 0, left: 0 }, width: '100%', height: '100%', pointerFilter: 'none' }} />}
      {hud.text ? <Label value={hud.text} fontSize={Math.round(CIRCLE_D * (props.centerText ? 0.2 : 0.14))} color={CIRCLE_INK} {...UI_FONT_BOLD} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ positionType: 'absolute', position: props.centerText ? { top: 0, left: 0 } : { bottom: Math.round(CIRCLE_D * 0.08), left: 0 }, width: '100%', height: props.centerText ? '100%' : Math.round(CIRCLE_D * 0.18), pointerFilter: 'none' }} /> : null}
    </UiEntity>
  )
}

/** Render inside the full-screen UI root (src/ui.tsx). */
export function AbilityHotbar() {
  const lunge = getDashHud()
  const roll = getRollHud()
  const bomb = getBurstHud()
  const KP = CONFIG.key.pickup.prompt
  // General interaction button: always shown. Idle (dimmed, INTERACT (F)) until something is in range.
  const rawOffer = KP.enabled ? getInteract() : null
  // Throw / drop release flash (Luke, Dec 23): the interact system latches this frame's offer at the end of the frame, and the
  // F release that throws / drops the orb is handled there too, after keyInput() offered "Drop". So on the release frame the
  // latched offer still says "Drop" while the orb is no longer held, and the slot swapped the orb icon for a lit "F" (plus the
  // DROP (F) chip) for a frame. The orb's Drop offer is only valid while an orb is held: ignore a stale one.
  const offer = rawOffer !== null && rawOffer.label === KP.dropText && !isHoldingKey() ? null : rawOffer
  const keyMode = offer === null ? null : offer.label
  const keyHud: Hud = { show: true, enabled: keyMode !== null, ready: keyMode !== null, cooldown: 0, cooldownFrac: 0 }
  // While holding the orb, the F letter (desktop) / centre text (mobile) is replaced by the held orb icon; the DROP (F) chip stays.
  const orbHeld = isHoldingKey() && keyMode !== null
  const heldKeyCol = getHeldKeyColor() ?? 'magenta'
  const heldOrbIcon = ORB_ICONS[heldKeyCol]
  // Flagtag blue boomerang charge / burnout state for the F slot.
  const keyBurnout = isKeyBurnoutFlash()
  const keyCharging = isKeyCharging()
  const keyChargeActive = keyBurnout || keyCharging
  const keyChargeFrac = keyBurnout ? 1 : (keyCharging ? getKeyChargeFraction() : 0)
  const keyAtPeak = !keyBurnout && keyChargeFrac >= CONFIG.key.throw.peakFraction
  const keyChargeFill = keyBurnout ? BURNOUT_RED : (keyAtPeak ? CHARGE_GOLD : CHARGE_BLUE)
  const keyChargeBorder = keyBurnout ? BURNOUT_RED_BORDER : (keyAtPeak ? CHARGE_GOLD_BORDER : CHARGE_BLUE_BORDER)
  if (!lunge.show && !roll.show && !bomb.show && !KP.enabled) return null
  const g = isMobile() ? MOBILE : DESKTOP
  const mobile = isMobile()
  const nSlots = (lunge.show ? 1 : 0) + (roll.show ? 1 : 0) + (bomb.show ? 1 : 0) + (KP.enabled ? 1 : 0)
  const geo: Geo = { ...g, halfRow: (nSlots * (g.slot + SLOT_MARGIN_X * 2)) / 2 }
  const label = ''
  const lungeTip = lunge.show && lunge.ready
  const rollTip = roll.show && roll.ready
  const bombTip = bomb.show && bomb.ready
  // Paint order = snowdrift: bridge + tooltips first (behind), slots last (on top)
  // where the chip kisses the button edge. Tooltips on the outer sides.
  if (mobile) {
    // Mobile: circle buttons in a column on the native jump button's centre line.
    // Lunge just above jump, Roll above that, Burst above that.
    const cb = (n: number) => JUMP_CY_BOTTOM + JUMP_D / 2 + CIRCLE_GAP + n * (CIRCLE_D + CIRCLE_GAP)
    return (
      <UiEntity key="ui_pvp_root" uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, pointerFilter: 'none' }}>
        {lunge.show && <CircleButton id="lunge" hud={lunge} iconSrc="assets/images/lunge_chevron.png" onPress={triggerDash} bottom={cb(0)} />}
        {roll.show && <CircleButton id="roll" hud={roll} iconSrc="assets/images/roll_icon.png" onPress={triggerRoll} bottom={cb(lunge.show ? 1 : 0)} />}
        {bomb.show && <CircleButton id="burst" hud={bomb} iconSrc="assets/images/burst_solid.png" onPress={requestBurst} bottom={cb((lunge.show ? 1 : 0) + (roll.show ? 1 : 0))} />}
        {KP.enabled && <CircleButton id="key" hud={{ ...keyHud, text: orbHeld ? undefined : keyMode ?? undefined }} iconSrc={orbHeld ? heldOrbIcon : undefined} onPress={pressInteract} onRelease={releaseInteract} chargeFill={keyChargeActive ? keyChargeFrac : undefined} chargeColor={keyChargeActive ? keyChargeFill : undefined} borderOverride={keyChargeActive ? keyChargeBorder : undefined} bottom={cb((lunge.show ? 1 : 0) + (roll.show ? 1 : 0) + (bomb.show ? 1 : 0))} centerText />}
      </UiEntity>
    )
  }
  return (
    <UiEntity
      key="ui_pvp_root"
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, pointerFilter: 'none' }}
    >
      {lungeTip && <Tooltip id="lunge" side="left" text="DASH (E)" onPress={triggerDash} g={geo} />}
      {rollTip && <Tooltip id="roll" side="right" text="ROLL (F)" onPress={triggerRoll} g={geo} />}
      {KP.enabled && keyMode !== null && !rollTip && !keyChargeActive && <Tooltip id="key" side="right" text={keyMode.toUpperCase() + ' (' + KP.keyLabel + ')'} onPress={orbHeld && !CONFIG.seedMaze.enabled ? pressKeyAction : pressInteract} g={geo} />}
      {bombTip && !rollTip && <Tooltip id="burst" side="right" text="BURST" onPress={requestBurst} g={geo} />}
      <UiEntity
        key="ui_pvp_row"
        uiTransform={{
          positionType: 'absolute', position: { bottom: geo.bottom, left: 0 }, width: '100%',
          flexDirection: 'column', alignItems: 'center', pointerFilter: 'none',
        }}
      >
        {label !== '' && (
          <UiEntity
            key="ui_pvp_round"
            uiTransform={{ height: 28, padding: { left: 12, right: 12 }, margin: { bottom: 8 }, borderRadius: 14, justifyContent: 'center', alignItems: 'center' }}
            uiBackground={{ color: CHIP_BG }}
          >
            <Label value={label} fontSize={14} color={label === 'PAINT ONLY' ? WHITE : GOLD} {...UI_FONT_BOLD} textAlign="middle-center" />
          </UiEntity>
        )}
        <UiEntity key="ui_pvp_slots" uiTransform={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}>
          {lunge.show && <Slot id="lunge" keyLabel="" hud={lunge} iconSrc="assets/images/lunge_chevron.png" onPress={triggerDash} g={geo} />}
          {roll.show && <Slot id="roll" keyLabel="" hud={roll} iconSrc="assets/images/roll_icon.png" onPress={triggerRoll} g={geo} />}
          {KP.enabled && <Slot id="key" keyLabel="" hud={keyHud} glyph={keyMode !== null && !orbHeld ? KP.keyLabel : ''} iconSrc={orbHeld ? heldOrbIcon : undefined} onPress={pressInteract} onRelease={releaseInteract} chargeFill={keyChargeActive ? keyChargeFrac : undefined} chargeColor={keyChargeActive ? keyChargeFill : undefined} borderOverride={keyChargeActive ? keyChargeBorder : undefined} g={geo} centerText />}
          {bomb.show && <Slot id="burst" keyLabel="" hud={bomb} iconSrc="assets/images/burst.png" onPress={requestBurst} g={geo} />}
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}
