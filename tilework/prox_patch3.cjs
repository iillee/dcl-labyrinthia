const fs=require('fs');const f='src/level/keyOrb.ts';let s=fs.readFileSync(f,'utf8');
const a="  picking = false; held = false; dropping = false\n  fall = null\n";
if(s.split(a).length!==2) throw new Error('nomatch');
s=s.replace(a,()=>a+"  for (const u of ALL_UNITS()) u.pickupDisarmed = false // new level / cleared orb: nothing dropped to step away from\n");
fs.writeFileSync(f,s);console.log('ok');
