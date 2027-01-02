#!/usr/bin/env node
// The raw pictures of a run as lossless WebP: the same pixels in less than half the bytes, for a slow upload.
//
//   node research/lab/render/lossless.js pack OUT [--delta] [--keep] [--jobs N]
//   node research/lab/render/lossless.js unpack OUT [--jobs N]
//   node research/lab/render/lossless.js png OUT [--jobs N]
//
// png: every PNG of the run written again with better row filters: the same file name, the same pixels (each one compared
// before the old file goes), 61 % of Chrome's bytes, 0.3 s per picture. run.js does it after every run that is not packed.
// pack: every <out>.raw.png and every frame in <out>.film/ becomes .webp beside it. The PNG is deleted (not with --keep), but
// only after the WebP was decoded again and every byte of red, green, blue and alpha was the same; otherwise the PNG stays and
// the run ends with exit code 1. Needs cwebp and dwebp (libwebp). Run metrics.js and sheet.js first.
// --delta: a variant whose base is in the same run (metrics.js: the first picture of its view) is written as the difference to
// it, <out>.raw.delta.webp, where that is smaller: per channel (variant - base + 128) mod 256, so unchanged pixels are mid-grey.
// That is a picture to look at, but not the picture: unpack gives that back. In sweeps it is 5 to 10 % of the PNG.
// OUT/lossless.json lists what was packed, with its base, a hash of the pixels and the bytes before and after. The files listed
// in results.json follow.
// unpack: writes every PNG of lossless.json again, if its pixels have the hash they had before, and leaves the WebP files.
// The PNG has the same pixels, not the same bytes in the file. Reading needs dwebp, or python3 with Pillow.
//
// Measured on 30 raw pictures (1 Jan 2027, M3 Pro, one core; share of Chrome's PNG, seconds per picture):
//   cwebp -z 0: 49 %, 0.05 s    -z 1: 43 %, 0.18 s (used)    -z 2: 42 %, 0.27 s    -z 6: 41 %, 0.48 s    -z 9: 41 %, 7 to 10 s
//   PNG again with better row filters: 62 %, 0.37 s (zlib 6); 59 %, 2.5 s (zlib 9)    Chrome's canvas as WebP: 49 %, 0.12 s
const fs=require('fs'), path=require('path'), {spawnSync}=require('child_process');
const {isMainThread}=require('worker_threads'), M=require('./metrics.js'), PNG=require('./png.js');
const EFFORT='1';
const rgba=({w,h,ch,data})=>{ if (ch===4) return Buffer.from(data.buffer,data.byteOffset,data.length); const o=Buffer.alloc(w*h*4,255); for (let i=0,q=0;q<o.length;i+=3,q+=4) { o[q]=data[i]; o[q+1]=data[i+1]; o[q+2]=data[i+2]; } return o; };
const pam=(w,h,data)=>Buffer.concat([Buffer.from(`P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`),data]);
// Three colours minus or plus the base, in the bytes of a copy; alpha stays as it is.
const shift=(a,b,sign)=>{ const o=Buffer.from(a); for (let i=0;i<o.length;i+=4) { o[i]=a[i]+sign*(b[i]-128); o[i+1]=a[i+1]+sign*(b[i+1]-128); o[i+2]=a[i+2]+sign*(b[i+2]-128); } return o; };

const TASKS={
  pack({png,base,delta}) {
    const img=M.read(png), now=rgba(img), stem=png.replace(/\.png$/,''), before=fs.statSync(png).size;
    const write=(file,input,from,check)=>{
      const r=spawnSync('cwebp',['-quiet','-lossless','-exact','-z',EFFORT,'-o',file,'--',from],{input}); if (r.status!==0) throw new Error(r.error?.code==='ENOENT' ? 'cwebp is not installed' : 'cwebp: '+String(r.stderr).slice(0,200));
      const back=M.read(file); if (back.w!==img.w || back.h!==img.h || !check(back.data).equals(now)) { fs.rmSync(file); throw new Error('not the same pixels after decoding: '+path.basename(file)); }
      return {file,bytes:fs.statSync(file).size};
    };
    let best=null;
    if (delta && base) { const b=M.read(base);
      if (b.w===img.w && b.h===img.h) { const B=rgba(b); best={...write(stem+'.delta.webp',pam(img.w,img.h,shift(now,B,-1)),'-',d=>shift(Buffer.from(d.buffer,d.byteOffset,d.length),B,1)),base}; } }
    if (!best || best.bytes>.3*before) { const full=write(stem+'.webp',undefined,png,d=>Buffer.from(d.buffer,d.byteOffset,d.length));
      if (best) fs.rmSync((best.bytes<full.bytes ? full : best).file); if (!best || best.bytes>=full.bytes) best=full; }
    return {...best,before,pixels:M.pixelHash(img)};
  },
  png({png}) {
    const old=fs.readFileSync(png), img=PNG.decode(old), now=PNG.encode(img,6), back=PNG.decode(now), B=d=>Buffer.from(d.buffer,d.byteOffset,d.length);
    if (back.w!==img.w || back.h!==img.h || back.ch!==img.ch || !B(back.data).equals(B(img.data))) throw new Error('not the same pixels after decoding: '+path.basename(png));
    if (now.length>=old.length) return {bytes:old.length,before:old.length};
    fs.writeFileSync(png+'.part',now); fs.renameSync(png+'.part',png); return {bytes:now.length,before:old.length};
  },
  unpack({file,base,png,pixels}) {
    const img=M.read(file); if (base) img.data=new Uint8Array(shift(rgba(img),rgba(M.read(base)),1));
    if (M.pixelHash(img)!==pixels) throw new Error('not the pixels that were packed: '+path.basename(file));
    fs.writeFileSync(png,PNG.encode(img,1,[2])); return {};
  },
};
M.serve(__filename,TASKS);

// results.json names the files that are there.
function rename(out,names) {
  const f=path.join(out,'results.json'); let r; try { r=JSON.parse(fs.readFileSync(f,'utf8')); } catch(_) { return; }
  for (const j of r.jobs||[]) if (j.files) j.files=j.files.map(x=>names.get(x)||x);
  fs.writeFileSync(f,JSON.stringify(r,null,1));
}
async function pack(out,{delta=false,keep=false,jobs=M.WORKERS}={}) {
  const t0=performance.now(), rel=f=>path.relative(out,f), list=M.pictures(out).filter(p=>p.ok && p.file), base=M.bases(list), todo=[];
  list.forEach((p,i)=>{ if (p.file.endsWith('.raw.png')) todo.push({png:p.file,base:base[i]?.file.endsWith('.raw.png') ? base[i].file : null,delta});
    if (p.film && fs.existsSync(p.film)) for (const f of fs.readdirSync(p.film).filter(f=>f.endsWith('.png'))) todo.push({png:path.join(p.film,f)}); });
  // What run.js packed while the pictures were made: the PNG is still that file, its WebP is there.
  const early=path.join(out,'ahead.json'); let ahead={}; try { ahead=JSON.parse(fs.readFileSync(early,'utf8')); } catch(_) {}
  const made=({png})=>{ const a=ahead[rel(png)]; try { const s=fs.statSync(png); return a && !delta && s.size===a.size && s.mtimeMs===a.time && fs.statSync(path.join(out,a.file)).size===a.bytes ? {...a,file:path.join(out,a.file)} : null; } catch(_) { return null; } };
  const P=M.pool(Math.max(1,jobs),__filename), res=await Promise.all(todo.map(t=>made(t)||P.run('pack',t))); P.close(); fs.rmSync(early,{force:true});
  const good=todo.map((t,i)=>[t,res[i]]).filter(([,r])=>!r.error), bad=todo.map((t,i)=>[t,res[i]]).filter(([,r])=>r.error), sum=k=>good.reduce((a,[,r])=>a+r[k],0);
  const files={}; for (const [t,r] of good) files[rel(t.png)]={file:rel(r.file),base:r.base ? rel(r.base) : null,pixels:r.pixels,bytes:r.bytes,png:r.before};
  const old=path.join(out,'lossless.json'); let before={}; try { before=JSON.parse(fs.readFileSync(old,'utf8')).files; } catch(_) {}
  fs.writeFileSync(old,JSON.stringify({what:'raw pictures as lossless WebP; get the PNGs back with: node research/lab/render/lossless.js unpack <this folder>',files:{...before,...files}},null,1)+'\n');
  if (!keep) { rename(out,new Map(good.map(([t,r])=>[rel(t.png),rel(r.file)]))); for (const [t] of good) fs.rmSync(t.png); }
  return {packed:good.length,deltas:good.filter(([,r])=>r.base).length,bytes:sum('bytes'),before:sum('before'),errors:bad.map(([t,r])=>rel(t.png)+': '+r.error),seconds:(performance.now()-t0)/1000};
}
async function unpack(out,{jobs=M.WORKERS}={}) {
  const t0=performance.now(), {files}=JSON.parse(fs.readFileSync(path.join(out,'lossless.json'),'utf8')), P=M.pool(Math.max(1,jobs),__filename), at=f=>path.join(out,f);
  // The base of a difference first, then the difference on top of the base's new PNG.
  const res=new Map(), done=png=>{ if (!res.has(png)) res.set(png,(async()=>{ const f=files[png]; if (f.base && files[f.base]) await done(f.base);
    return {png,...await P.run('unpack',{file:at(f.file),base:f.base && at(f.base),png:at(png),pixels:f.pixels})}; })()); return res.get(png); };
  const all=await Promise.all(Object.keys(files).map(done)); P.close();
  return {unpacked:all.filter(r=>!r.error).length,errors:all.filter(r=>r.error).map(r=>r.png+': '+r.error),seconds:(performance.now()-t0)/1000};
}
// Written for speed (zlib says so in its first two bytes, 78 01): half the bytes can go. The ones that Chrome's screenshot writes (78 9c)
// have good filters already: 2 Jan 2027, 60 of them in 10 to 20 s for 0.4 %.
function quickly(file) {
  const f=fs.openSync(file), b=Buffer.alloc(4096); try { const n=fs.readSync(f,b,0,4096,0);
    for (let p=8;p+10<=n;p+=12+b.readUInt32BE(p)) if (b.latin1Slice(p+4,p+8)==='IDAT') return b[p+9]!==0x9c; return true; } finally { fs.closeSync(f); }
}
async function png(out,{jobs=M.WORKERS}={}) {
  const t0=performance.now(), todo=[], walk=d=>{ for (const e of fs.readdirSync(d,{withFileTypes:true})) e.isDirectory() ? walk(path.join(d,e.name)) : e.name.endsWith('.png') && todo.push(path.join(d,e.name)); }; walk(out);
  const all=todo.length, slack=todo.filter(quickly); todo.splice(0,all,...slack);
  const P=M.pool(Math.max(1,jobs),__filename), res=await Promise.all(todo.map(f=>P.run('png',{png:f}))); P.close();
  const good=res.filter(r=>!r.error), sum=k=>good.reduce((a,r)=>a+r[k],0);
  return {packed:good.length,deltas:0,bytes:sum('bytes'),before:sum('before'),errors:todo.flatMap((f,i)=>res[i].error ? [path.relative(out,f)+': '+res[i].error] : []),seconds:(performance.now()-t0)/1000};
}
module.exports={pack,unpack,png};

if (require.main===module && isMainThread) {
  const a=process.argv.slice(2), flag=k=>{ const i=a.indexOf(k); return i>=0 && !!a.splice(i,1); }, opt=k=>{ const i=a.indexOf(k); return i<0 ? null : a.splice(i,2)[1]; };
  const o={delta:flag('--delta'),keep:flag('--keep')}, n=opt('--jobs'); if (n) o.jobs=+n;
  const [what,out]=a; if (!['pack','unpack','png'].includes(what) || !out || a.length!==2) { console.error('usage: node lossless.js pack OUT [--delta] [--keep] [--jobs N] | unpack OUT [--jobs N] | png OUT [--jobs N]'); process.exit(2); }
  ({pack,unpack,png})[what](out,o).then(r=>{
    console.log(what!=='unpack' ? `${r.packed} pictures${what==='pack' ? ` (${r.deltas} as differences)` : ''} ${(r.before/1e6).toFixed(1)} -> ${(r.bytes/1e6).toFixed(1)} MB (${(100*r.bytes/r.before).toFixed(1)} %), pixels checked, in ${r.seconds.toFixed(1)} s` : `${r.unpacked} PNGs back, pixels checked, in ${r.seconds.toFixed(1)} s`);
    for (const e of r.errors) console.error('NOT '+({pack:'packed ',unpack:'unpacked ',png:'made smaller '})[what]+e); process.exit(r.errors.length ? 1 : 0);
  }).catch(e=>{ console.error('lossless.js:',e.message); process.exit(1); });
}
