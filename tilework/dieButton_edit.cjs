
const fs = require('fs');
const p = 'src/ui.tsx';
let t = fs.readFileSync(p, 'utf8');
const hash = require('crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
if (hash !== 'C815A789987F7D36EC5F08AF1A9F4F760C2866115FF63A7B9EBB866F0E93BB2B') { console.log('CHANGED since backup: ' + hash); process.exit(1); }
function rep(a, b) { const n = t.split(a).length - 1; if (n !== 1) { console.log('match count ' + n + ' for: ' + a.slice(0, 80)); process.exit(1); } t = t.replace(a, () => b); }
rep(" * ui.tsx — debug panel (level stats) + top-centre bar: overview eye, and to its right a gear button whose dropdown holds the\n * seed controls (moved here from the debug panel). Key 1 = random seed while the overview is closed (session.ts, unchanged).\n",
    " * ui.tsx — debug panel (level stats) + top-centre bar: overview eye, and to its right a die button that rerolls the seed\n * (same randomSeed() as key 1; session.ts, unchanged). The old gear dropdown (seed menu + Stats) is kept below but not shown.\n");
rep("function GearButton() {\n  return (\n    <TileButton id=\"ui_seed_gear\" onPress={() => { playUiClick(); menuOpen = !menuOpen }} fill={menuOpen ? MENU_OPEN_FILL : undefined}>\n      <UiEntity uiTransform={{ width: 36, height: 36, pointerFilter: 'none' }}\n        uiBackground={{ textureMode: 'stretch', texture: { src: 'assets/images/gear.png' }, color: INK }} />\n",
    "/** Die button in the gear's old spot, same tile frame and 36 px ink glyph: click = random new seed, exactly like key 1. */\nfunction DieButton() {\n  return (\n    <TileButton id=\"ui_seed_die\" onPress={() => { playUiClick(); randomSeed() }}>\n      <UiEntity uiTransform={{ width: 36, height: 36, pointerFilter: 'none' }}\n        uiBackground={{ textureMode: 'stretch', texture: { src: 'assets/images/die.png' }, color: INK }} />\n");
rep("/** Top-centre: overview eye, gear to its right.", "/** Top-centre: overview eye, die to its right.");
rep("        <GearButton />", "        <DieButton />");
rep("      <CloseCatcher />\n", "");
rep("      <SeedMenu />\n", "");
fs.writeFileSync(p, t, 'utf8');
console.log('ok');

