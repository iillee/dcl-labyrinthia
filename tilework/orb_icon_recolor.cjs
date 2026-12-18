const z=require('zlib'),fs=require('fs');
function decode(file){const b=fs.readFileSync(file);let p=8,idat=[],W,H,ct;while(p<b.length){const l=b.readUInt32BE(p),t=b.toString('ascii',p+4,p+8);if(t==='IHDR'){W=b.readUInt32BE(p+8);H=b.readUInt32BE(p+12);ct=b[p+17];}if(t==='IDAT')idat.push(b.slice(p+8,p+8+l));p+=12+l}
if(ct!==6)throw new Error('not RGBA');const raw=z.inflateSync(Buffer.concat(idat));const bpp=4,stride=W*bpp;const out=Buffer.alloc(H*stride);let q=0;for(let y=0;y<H;y++){const f=raw[q++];for(let x=0;x<stride;x++){const v=raw[q++];const a=x>=bpp?out[y*stride+x-bpp]:0,u=y>0?out[(y-1)*stride+x]:0,ul=(x>=bpp&&y>0)?out[(y-1)*stride+x-bpp]:0;let r;if(f===0)r=v;else if(f===1)r=v+a;else if(f===2)r=v+u;else if(f===3)r=v+((a+u)>>1);else{const pp=a+u-ul,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-ul);r=v+(pa<=pb&&pa<=pc?a:pb<=pc?u:ul)}out[y*stride+x]=r&255}}return {W,H,px:out}}
const T=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c}return t})();
function crc(buf){let c=-1;for(const b of buf)c=T[(c^b)&255]^(c>>>8);return (c^-1)>>>0}
function chunk(type,data){const o=Buffer.alloc(12+data.length);o.writeUInt32BE(data.length,0);o.write(type,4,'ascii');data.copy(o,8);o.writeUInt32BE(crc(o.slice(4,8+data.length)),8+data.length);return o}
function encode(W,H,px){const stride=W*4;const raw=Buffer.alloc(H*(stride+1));for(let y=0;y<H;y++){raw[y*(stride+1)]=0;px.copy(raw,y*(stride+1)+1,y*stride,(y+1)*stride)}const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',z.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])}
function rgb2hsv(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d>0){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h*=60;if(h<0)h+=360}return [h,mx===0?0:d/mx,mx]}
function hsv2rgb(h,s,v){const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;let r,g,b;if(h<60)[r,g,b]=[c,x,0];else if(h<120)[r,g,b]=[x,c,0];else if(h<180)[r,g,b]=[0,c,x];else if(h<240)[r,g,b]=[0,x,c];else if(h<300)[r,g,b]=[x,0,c];else [r,g,b]=[c,0,x];return [r+m,g+m,b+m].map(q=>Math.round(q*255))}
const hex=s=>[0,2,4].map(i=>parseInt(s.slice(i,i+2),16));
const src=decode('assets/images/orb-icon.png');
const srcHue=rgb2hsv(...hex('FF0090'))[0];
console.log('src',src.W,src.H,'magenta hue',srcHue.toFixed(2));
for(const [name,col] of [['yellow','FFE000'],['green','00E65B']]){
  const dst='assets/images/orb-icon-'+name+'.png'; if(fs.existsSync(dst)) throw new Error('exists '+dst);
  const dh=rgb2hsv(...hex(col))[0]-srcHue; const out=Buffer.from(src.px);
  for(let i=0;i<out.length;i+=4){ if(out[i+3]===0){out[i]=out[i+1]=out[i+2]=0;continue} const [h,s,v]=rgb2hsv(out[i],out[i+1],out[i+2]); const [r,g,b]=hsv2rgb(((h+dh)%360+360)%360,s,v); out[i]=r;out[i+1]=g;out[i+2]=b }
  fs.writeFileSync(dst,encode(src.W,src.H,out));
  const chk=decode(dst); let alphaDiff=0; for(let i=3;i<out.length;i+=4) if(chk.px[i]!==src.px[i]) alphaDiff++;
  const p=(x,y)=>[...chk.px.slice((y*chk.W+x)*4,(y*chk.W+x)*4+4)];
  console.log(dst,chk.W,chk.H,'target hue',(rgb2hsv(...hex(col))[0]).toFixed(2),'alpha diffs',alphaDiff,'corner',p(2,2),'edge',p(256,60),'center',p(256,256),'highlight',p(190,170), fs.statSync(dst).size);
}
