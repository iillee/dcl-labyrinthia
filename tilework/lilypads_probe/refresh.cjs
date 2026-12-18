
const fs = require('fs');
let t = fs.readFileSync('src/client/lilypads.ts', 'utf8');
t = t.replace("import { getWaterLevel, getWaterLevelVersion, getBaseWaterLevel } from './water'", "let __wy = 0\nexport function __setWaterY(y: number) { __wy = y }\nconst getWaterLevel = () => __wy, getWaterLevelVersion = () => 0, getBaseWaterLevel = () => __wy");
t = t.replace("from '../config'", "from '../../src/config'").replace("from '../level/generator'", "from '../../src/level/generator'").replace("from '../level/tiles'", "from '../../src/level/tiles'");
fs.writeFileSync('tilework/lilypads_probe/lilypads_copy.ts', t);
console.log('copy refreshed');

