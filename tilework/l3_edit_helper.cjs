const fs=require('fs');
function edit(file, pairs){let s=fs.readFileSync(file,'utf8');for(const [a,b,n] of pairs){const c=s.split(a).length-1; if(c!==(n??1)) throw new Error(file+': expected '+(n??1)+' got '+c+' for: '+a.slice(0,90)); s=s.split(a).join(b);} fs.writeFileSync(file,s); console.log('edited',file);}
module.exports={edit};
