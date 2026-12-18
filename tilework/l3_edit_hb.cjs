const {edit}=require('./l3_edit_helper.cjs');
edit('src/client/abilityHotbar.tsx', [
[`import { isHoldingKey } from '../level/keyOrb'`, `import { isHoldingKey, getHeldKeyColor } from '../level/keyOrb'`],
[`/** Magenta orb icon shown in the F slot while the key orb is held (Luke, Dec 17). */\nconst ORB_ICON = 'assets/images/orb-icon.png'`,
 `/** Orb icon shown in the F slot while an orb is held (Luke, Dec 17), colour-matched to the held orb: magenta / yellow / green. */\nconst ORB_ICON = 'assets/images/orb-icon.png'\nconst ORB_ICONS: Record<'magenta' | 'yellow' | 'green', string> = {\n  magenta: ORB_ICON,\n  yellow: 'assets/images/orb-icon-yellow.png',\n  green: 'assets/images/orb-icon-green.png',\n}\nconst isOrbIcon = (src: string | undefined) => src !== undefined && (src === ORB_ICONS.magenta || src === ORB_ICONS.yellow || src === ORB_ICONS.green)`],
[`props.iconSrc !== ORB_ICON`, `!isOrbIcon(props.iconSrc)`],
[`color: props.iconSrc === ORB_ICON ? WHITE : hud.enabled`, `color: isOrbIcon(props.iconSrc) ? WHITE : hud.enabled`],
[`uiBackground={{ color: props.iconSrc === ORB_ICON ? SLOT_BG :`, `uiBackground={{ color: isOrbIcon(props.iconSrc) ? SLOT_BG :`],
[`color: props.iconSrc === ORB_ICON ? WHITE : iconCol`, `color: isOrbIcon(props.iconSrc) ? WHITE : iconCol`],
[`  const orbHeld = isHoldingKey() && keyMode !== null\n`, `  const orbHeld = isHoldingKey() && keyMode !== null\n  const heldOrbIcon = ORB_ICONS[getHeldKeyColor() ?? 'magenta']\n`],
[`iconSrc={orbHeld ? ORB_ICON : undefined}`, `iconSrc={orbHeld ? heldOrbIcon : undefined}`, 2],
]);
