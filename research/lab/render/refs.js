#!/usr/bin/env node
// The reference photos of wave-pictures/ (on main) beside the renders of a run, and their numbers.
//
//   in a job file, per job or in its defaults:   "refs": ["wave-pictures/1-lip-and-barrel", "wave-pictures/4-light-and-transparency/<file>.jpg"]
//                                                "refs_crop": [x0,y0,x1,y1]    the part of this render that shows the wave, in pixels of the raw picture
//   node research/lab/render/refs.js numbers FILE.json [--boxes boxes.json]       the photos measured with metrics.js
//
// sheet.js writes sheet-refs.webp from them: photos first, then the renders with the same refs, all equally high, and above
// them what wave-pictures/README.md says every render of that kind must show. Waves are small in our views: without refs_crop a
// wave of 100 pixels stands beside one of 1000. It compares shape, light and mechanics by eye;
// scale and crop differ, so it measures nothing.
// Only photos that wave-pictures/index.json on origin/main lists as public and with a credit are taken, and the credit is
// printed under each. Anything else is refused: the private set (private/pictures/) never goes near a branch of pictures.
// numbers: whole photos, and the boxes of {"<folder>/<file>": {"boxes": {"lip": [x0,y0,x1,y1]}, "ratios": {"lip": ["lip","face"]}, "differences": {...}}}
// in pixels of the photo. Use relations between boxes as targets, not L* or b* themselves: place, sky and camera change those.
// Edges, stripes and fine detail depend on the size of the photo and its sharpness, so they are left out.
const fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process'), {pathToFileURL}=require('url');
const ROOT=path.resolve(__dirname,'../../..'), HOME='wave-pictures/';
const git=(...a)=>execFileSync('git',['-C',ROOT,...a],{maxBuffer:1<<28,stdio:['ignore','pipe','pipe']});
let index=null;
function load() {
  if (index) return index;
  const read=()=>JSON.parse(git('show','origin/main:'+HOME+'index.json'));
  let list; try { list=read(); } catch(_) { git('fetch','-q','--no-tags','origin','+refs/heads/main:refs/remotes/origin/main'); list=read(); }
  let text=''; try { text=String(git('show','origin/main:'+HOME+'README.md')); } catch(_) {}
  // "## 1. Lip and barrel" ... "- what a render must show": the points of a folder by its number, without the picture lists.
  const must={}; for (const s of text.split(/^## /m)) { const n=s.match(/^(\d+)\. (.*)/); if (!n) continue;
    const part=s.split('What every render must show:**')[1]?.split(/\n(?:\||In the private set|###|\*\*)/)[0]||''; must[n[1]]={title:n[2].trim(),points:[...part.matchAll(/^- (.*)$/gm)].map(m=>m[1].replace(/\*\*|`/g,''))}; }
  return index={pictures:list.pictures.filter(p=>p.set==='public' && p.credit?.author && p.credit?.license && p.credit?.source),must};
}
// The entries of index.json for a list of files and folders. Throws for anything that is not a public photo of that folder.
function resolve(list) {
  const {pictures}=load(), out=new Map();
  for (const r of [].concat(list)) {
    const s=String(r), p=path.posix.normalize(s).replace(/\/$/,''), name=p.slice(HOME.length);
    const found=p.startsWith(HOME) && !p.includes('..') ? pictures.filter(x=>x.file===name || x.folder===name) : [];
    if (!found.length) throw new Error(`refs: "${s}" is no public photo or folder of ${HOME} on main (index.json)`);
    for (const x of found) out.set(x.file,x);
  }
  return [...out.values()];
}
const blob=x=>git('show','origin/main:'+HOME+x.file);
// Width and height of a JPEG, from its frame header.
function jpegSize(b) { for (let i=2;i<b.length-9;) { if (b[i]!==0xff) { i++; continue; } const m=b[i+1]; if (m>=0xc0 && m<=0xcf && ![0xc4,0xc8,0xcc].includes(m)) return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)]; i+=2+(m===0xff || m>=0xd0 && m<=0xd9 ? 0 : b.readUInt16BE(i+2)); } throw new Error('not a JPEG'); }
// Writes the photos into a folder of their own and returns [{file, w, h, entry}].
function put(entries,dir) { fs.mkdirSync(dir,{recursive:true}); return entries.map(entry=>{ const b=blob(entry), file=path.join(dir,entry.file.replace(/\//g,'_')); fs.writeFileSync(file,b); const [w,h]=jpegSize(b); return {file,w,h,entry}; }); }
const credit=c=>`Photo: ${c.author}, ${c.license}${c.license_url ? ` (${c.license_url.replace(/^https?:\/\//,'')})` : ''}, ${c.source.replace(/^https?:\/\//,'')}`;

// How far one box lies from another in colour: [L*, a*, b*] of the first minus the second. For a render: the same from "lab" of its boxes.
const differences=(d,b)=>d ? {differences:Object.fromEntries(Object.entries(d).map(([k,[x,y]])=>[k,b?.[x]?.lab && b?.[y]?.lab ? b[x].lab.map((v,i)=>+(v-b[y].lab[i]).toFixed(1)) : null]))} : {};
async function numbers(file,boxes={}) {
  const C=require('./chrome.js'), M=require('./metrics.js'), dir=fs.mkdtempSync(path.join(os.tmpdir(),'refs-')), b=await C.playwright().chromium.launch({...C.launchOptions(),args:['--disable-gpu','--force-color-profile=srgb','--no-sandbox','--allow-file-access-from-files']});
  try {
    const list=put(load().pictures,dir), html=path.join(dir,'page.html'); fs.writeFileSync(html,'<!doctype html>'); const p=await b.newPage(); await p.goto(pathToFileURL(html).href);
    for (const x of list) { x.png=x.file.replace(/\.\w+$/,'.png'); fs.writeFileSync(x.png,Buffer.from((await p.evaluate(async u=>{ const i=new Image(); i.src=u; await i.decode(); const c=document.createElement('canvas'); c.width=i.naturalWidth; c.height=i.naturalHeight; c.getContext('2d').drawImage(i,0,0); return c.toDataURL('image/png'); },`data:image/jpeg;base64,${fs.readFileSync(x.file,'base64')}`)).split(',')[1],'base64')); }
    const P=M.pool(M.WORKERS), res=await Promise.all(list.map(x=>P.run('picture',{file:x.png,...boxes[x.entry.file]}))); P.close();
    const keep=r=>Object.fromEntries(['L5','L50','L95','lab','C','Y','white80','white70'].filter(k=>k in r).map(k=>[k,r[k]])), out={};
    list.forEach((x,i)=>{ if (res[i].error) throw new Error(x.entry.file+': '+res[i].error); const r=res[i].out; out[x.entry.file]={w:x.w,h:x.h,colour_valid_for:x.entry.colour_valid_for,...keep(r),...r.boxes ? {boxes:Object.fromEntries(Object.entries(r.boxes).map(([k,v])=>[k,v.error ? v : {at:v.at,...keep(v)}]))} : {},...r.ratios ? {ratios:r.ratios} : {},...differences(boxes[x.entry.file]?.differences,r.boxes)}; });
    fs.writeFileSync(file,JSON.stringify({about:'Numbers of the public photos in wave-pictures/, made by research/lab/render/refs.js with the definitions at the top of metrics.js. Whole photos include sky, sand and people. Take relations (ratios between boxes) as targets, never L* or b* themselves.',pictures:out},null,1)+'\n'); return list.length;
  } finally { await b.close(); fs.rmSync(dir,{recursive:true,force:true}); }
}
module.exports={resolve,put,credit,load};
if (require.main===module) {
  const [what,file,flag,more]=process.argv.slice(2); if (what!=='numbers' || !file || (flag && flag!=='--boxes')) { console.error('usage: node refs.js numbers FILE.json [--boxes boxes.json]'); process.exit(2); }
  numbers(file,more ? JSON.parse(fs.readFileSync(more,'utf8')) : {}).then(n=>{ console.log(`${n} photos measured: ${file}`); process.exit(0); }).catch(e=>{ console.error('refs.js:',e.message); process.exit(1); });
}
