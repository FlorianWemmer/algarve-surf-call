#!/usr/bin/env node
// Does metrics.js measure what its header says, and does lossless.js lose nothing? Pictures made up here, whose numbers are
// known: node research/lab/render/metrics_check.js
const fs=require('fs'), os=require('os'), path=require('path'), assert=require('assert');
const M=require('./metrics.js'), PNG=require('./png.js');
const W=40, H=30, dir=fs.mkdtempSync(path.join(os.tmpdir(),'metrics-check-'));
const make=(f,w=W,h=H,ch=4)=>{ const data=new Uint8Array(w*h*ch).fill(255); for (let y=0;y<h;y++) for (let x=0;x<w;x++) { const c=f(x,y); for (let k=0;k<3;k++) data[(y*w+x)*ch+k]=c.length ? c[k] : c; } return {w,h,ch,data}; };
const save=(name,img)=>{ const f=path.join(dir,name); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,PNG.encode(img)); };
const near=(a,b,e,what)=>assert(Math.abs(a-b)<=e,`${what}: ${a}, expected ${b}`);
const L=v=>{ const c=v/255, y=c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4; return y>216/24389 ? 116*Math.cbrt(y)-16 : y*24389/27; };
const noisy=(x,y)=>(x*7919+y*104729+((x*y)%13)*37)%256;

const pics={
  red:[255,0,0], green:[0,255,0], blue:[0,0,255], white:255, grey:128,
  comb:x=>x%2 ? 120 : 100, level:(x,y)=>y%2 ? 120 : 100, half:x=>x<20 ? 60 : 200,
  noise:noisy, again:noisy, dot:(x,y)=>x===11 && y===7 ? [noisy(x,y)^1,noisy(x,y),noisy(x,y)] : noisy(x,y),
};
const jobs=Object.entries(pics).map(([k,f])=>{ save(k+'.raw.png',make(typeof f==='function' ? f : ()=>f)); return {out:k+'.png',route:k==='again' || k==='dot' ? 'noise?h=9&knob='+k : k+'?h=9'}; });
save('small.raw.png',make(noisy,20,20,3)); jobs.push({out:'small.png',route:'noise?h=9&knob=small'});
Object.assign(jobs.find(j=>j.out==='half.png'),{boxes:{dark:[0,0,20,30],lit:[20,0,40,30],out:[0,0,41,30],'al':{deep:[2,2,12,12]},'other':{no:[0,0,9,9]}},ratios:{r:['dark','lit']}});
// A film: the left quarter goes back and forth by 10, the second brightens evenly, the right half is still. The masks say
// that the water is the left half and the surf the left quarter.
const at=t=>x=>x<10 ? 100+10*(t%2) : x<20 ? 100+2*t : 50, T=12;
for (let t=0;t<T;t++) save(`film.film/${String(t).padStart(3,'0')}.png`,make(at(t)));
save('film.raw.png',make(at(0))); save('film.film/no-water.png',make(x=>x<20 ? 0 : 50)); save('film.film/no-surf.png',make(x=>x<10 ? 0 : at(T-1)(x)));
jobs.push({out:'film.png',route:'film?h=9',film:{frames:T,step:33},boxes:{even:[10,0,20,30]}});
fs.writeFileSync(path.join(dir,'jobs.json'),JSON.stringify(jobs));
fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({jobs:jobs.map((j,i)=>({i,type:'render',ok:true,size:'40x30',clock:'x',...j}))}));

M.run(dir,{jobs:2}).then(async({pictures:R})=>{
  const r=k=>R[k+'.png'], G=k=>r(k);
  // Lab of the sRGB corners (Lindbloom's calculator, D65).
  for (const [k,v] of Object.entries({red:[53.24,80.09,67.20],green:[87.73,-86.18,83.18],blue:[32.30,79.19,-107.86],white:[100,0,0],grey:[53.59,0,0]})) v.forEach((x,i)=>near(G(k).lab[i],x,.011,k+' Lab '+i));
  near(r('red').C,104.55,.02,'chroma'); near(r('grey').L50,53.59,.011,'median'); near(r('grey').Y,.21586,1e-5,'luminance');
  assert.deepEqual([r('white').white80,r('white').white70,r('green').white80,r('green').white70,r('grey').white80],[1,1,1,0,0]);
  assert.deepEqual([r('grey').step,r('grey').edge,r('grey').edge_share,r('grey').stripe,r('grey').sd5,r('grey').hp3],[0,null,0,0,0,0]);
  // Upright stripes one pixel wide: every step along a row is d, every second difference 2d, none along a column.
  const d=L(120)-L(100), rows=(W-1)*H, pairs=rows+W*(H-1);
  for (const [k,a,b] of [['comb','stripe','stripe_v'],['level','stripe_v','stripe']]) { near(r(k)[a],2*d,1e-3,k); assert.equal(r(k)[b],0); near(r(k).sd5,d*Math.sqrt(6)/5,1e-3,k+' sd5'); near(r(k).hp3,d/2,1e-3,k+' hp3'); near(r(k).edge,d,1e-3,k+' edge'); }
  near(r('comb').edge_share,rows/pairs,1e-5,'edge share'); near(r('comb').step,d*rows/pairs,1e-3,'step');
  // Percentiles are those of the sorted values.
  const all=[]; for (let y=0;y<H;y++) for (let x=0;x<W;x++) all.push(L(noisy(x,y))); all.sort((a,b)=>a-b);
  for (const [k,p] of [['L5',.05],['L50',.5],['L95',.95]]) near(r('noise')[k],all[Math.ceil(p*all.length)-1],.0101,k);
  // Boxes only see their own pixels; one that does not fit is an error; boxes under a text go to the pictures they name.
  const b=r('half').boxes; near(b.dark.L50,L(60),.011,'box'); assert.equal(b.dark.step,0); assert(b.out.error); assert(b.deep && !b.no);
  near(r('half').ratios.r,((60/255+.055)/1.055)**2.4/((200/255+.055)/1.055)**2.4,1e-4,'ratio');
  // Differences: none, one pixel by one level, another size.
  assert.deepEqual([r('again').diff.px,r('again').diff.changed,r('again').diff.dE,r('again').diff.box,r('again').same_as,r('again').diff.base],[0,0,0,null,'noise.png','noise.png']);
  assert.deepEqual([r('dot').diff.px,r('dot').diff.box,r('dot').same_as],[1,[11,7,12,8],undefined]); assert(r('dot').diff.dE>0 && r('dot').pixels!==r('noise').pixels);
  assert(/sizes differ/.test(r('small').diff.error)); assert(!r('noise').diff);
  // The film: back and forth keeps its size in the jitter, even brightening nearly vanishes there.
  const f=r('film').film, flip=L(110)-L(100); let even=0; for (let t=1;t<T;t++) even+=L(100+2*t)-L(98+2*t); even/=T-1;
  assert.deepEqual([f.wave,f.frames,f.water.share,f.surf.share,f.by_frame.length],['water',T,.5,.25,T-1]);
  near(f.surf.flicker,flip,.011,'flicker'); near(f.surf.jitter,flip,.011,'jitter'); near(f.water.mean,(flip+even)/2,.002,'mean flicker');
  near(f.boxes.even.flicker,even,.011,'even flicker'); assert(f.boxes.even.jitter<.1*even);
  // The same numbers from a folder of its own, against another run, and without masks.
  const two=await M.run(dir,{jobs:3,against:dir}); assert.equal(two.pictures['noise.png'].diff.px,0); assert.equal(two.pictures['dot.png'].diff.px,1);
  for (const k of ['no-water','no-surf']) fs.rmSync(path.join(dir,'film.film',k+'.png'));
  const g=(await M.run(dir,{jobs:1})).pictures['film.png'].film; assert.deepEqual([g.wave,g.moving.share],['moving',.5]);
  // Once frames are gone (run.js keeps every tenth) the numbers of the whole film stay.
  fs.rmSync(path.join(dir,'film.film','003.png')); assert.deepEqual((await M.run(dir,{jobs:1})).pictures['film.png'].film,g);
  fs.rmSync(path.join(dir,'metrics.json')); assert(/11 of 12 frames/.test((await M.run(dir,{jobs:1})).pictures['film.png'].film.error));
  // lossless.js: packed, as a whole and as a difference, and back: the same pixels. A file that was changed is refused.
  const X=require('./lossless.js'), cp=require('child_process').spawnSync;
  if (cp('cwebp',['-version']).status!==0 || cp('dwebp',['-version']).status!==0) console.log('metrics: no cwebp and dwebp here, lossless.js not checked');
  else {
    const all=fs.readdirSync(dir).filter(f=>f.endsWith('.raw.png')), was=new Map(all.map(f=>[f,M.read(path.join(dir,f))])), p=await X.pack(dir,{delta:true,jobs:2}), list=JSON.parse(fs.readFileSync(path.join(dir,'lossless.json'),'utf8')).files;
    assert.deepEqual([p.errors,p.packed,fs.readdirSync(dir).some(f=>f.endsWith('.raw.png'))],[[],all.length+T-1,false]);
    assert.deepEqual([list['dot.raw.png'].file,list['dot.raw.png'].base,list['small.raw.png'].base],['dot.raw.delta.webp','noise.raw.png',null]);
    assert.deepEqual((await X.unpack(dir,{jobs:2})).errors,[]);
    for (const [f,a] of was) { const b=M.read(path.join(dir,f)); assert(a.w===b.w && M.pixelHash(a)===M.pixelHash(b),f); }
    fs.copyFileSync(path.join(dir,'comb.raw.webp'),path.join(dir,'level.raw.webp')); assert(/level.*not the pixels/.test((await X.unpack(dir,{jobs:2})).errors.join()));
  }
// Whose job is whose, with the builds in the defaults: until 1 Jan 2027 the boxes of job 1 landed on the second build of job 0.
{
  const fs=require('fs'), path=require('path'), dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'metrics-jobs-')), A=require('assert/strict');
  const jobs=[{name:'x',boxes:{a:[0,0,9,9]}},{name:'y',boxes:{b:[1,1,9,9]},refs:['wave-pictures/6-spray']}], res=jobs.flatMap((j,k)=>['m','n'].map((b,n)=>({i:2*k+n,type:'render',ok:true,build:b,name:`${b}/${j.name}`,out:`${b}/${j.name}.png`,route:'amado?h=16'})));
  fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify({jobs:res}));
  for (const given of [{defaults:{build:['m','n']},jobs},{jobs:jobs.map(j=>({...j,build:['m','n']}))},jobs.flatMap(j=>[{...j,build:'m'},{...j,build:'n'}])]) { fs.writeFileSync(path.join(dir,'jobs.json'),JSON.stringify(given));
    A.deepEqual(require('./metrics.js').pictures(dir).map(p=>[p.name,Object.keys(p.boxes||{}).join(),!!p.refs]),[['m/x','a',false],['n/x','a',false],['m/y','b',true],['n/y','b',true]]); }
  fs.rmSync(dir,{recursive:true});
}
  fs.rmSync(dir,{recursive:true}); console.log('metrics: all as defined');
}).catch(e=>{ console.error('metrics:',e.message,'\n'+(e.stack||'').split('\n').slice(1,4).join('\n'),'\n',dir); process.exit(1); });
