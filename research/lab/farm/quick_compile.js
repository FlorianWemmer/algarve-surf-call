// A branch's own research/lab/gpu/compile_check.js, several programs at a time:   node quick_compile.js <path of compile_check.js> [key ...]
//
// That script (its form since 2 Jan 2027) measures its heavy programs one after another, each in a Chrome of its own, whose GPU process
// it reads. Here COMPILE_JOBS of them (default 4) run side by side, by its own check(), untouched. On a busy computer a compiler has fewer
// threads at work and a program reads up to 15 % lower (2 Jan 2027: 291 MB and 258), so a reading beside others counts only when it leaves
// room, under ROOM of the limit. A program over that, or one that fails, is measured again alone, as the script does, and that counts.
// An older script, or one written differently, runs as it is.
// COMPILE_KEPT=<folder>: a program that passed with the same room is not measured again while everything that
// can change the answer is the same: both stages as they go to Chrome, this script, the limit, Chrome, Playwright, the system. The log
// says "kept" and when it was measured. A no is never kept.
const fs=require('fs'), os=require('os'), path=require('path'), Module=require('module'), {createHash}=require('crypto'), {execFileSync}=require('child_process');
const file=path.resolve(process.argv[2]), text=fs.readFileSync(file,'utf8'), LOOP='for (const key of keys) if (!await check(key)) failed++;';
const known=text.split(LOOP).length===2 && ['async function check(key) {','{parts,programs}=','limit=+process.env.COMPILE_MB'].every(x=>text.split(x).length===2);
const quick=(known ? text.replace(LOOP,()=>'failed=await globalThis.__side({keys,check,limit,program:key=>({...programs[key],code:["vertex","fragment"].map(s=>wgsl(parts,programs[key][s]))})});') : text).replace(/^#!.*/,'');
console.log(known ? 'quick_compile: side by side' : 'quick_compile: as it is');

const KEPT=process.env.COMPILE_KEPT, JOBS=Math.max(1,+process.env.COMPILE_JOBS||4), DAYS=14, ROOM=.8;
globalThis.__side=async({keys,check,limit,program})=>{
  const asked=process.env.CHROME||(process.platform==='darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  let here=null;                                   // what this computer adds to the answer; unknown: nothing is kept
  if (KEPT) try { here=[text,fs.readFileSync(__filename,'utf8'),limit,String(execFileSync(asked,['--version'],{stdio:['ignore','pipe','ignore'],timeout:20000})).trim(),
    require(require.resolve('playwright-core/package.json',{paths:[path.dirname(require.resolve('playwright',{paths:module.paths.concat((process.env.NODE_PATH||'').split(path.delimiter))}))]})).version,process.platform,process.arch,os.release()]; } catch(e) { console.log('quick_compile: nothing kept: '+e.message.slice(0,120)); }
  const place=key=>path.join(KEPT,createHash('sha256').update(JSON.stringify([here,program(key)])).digest('hex').slice(0,32)+'.json');
  // check() prints its reading and returns only yes or no.
  const say=console.log, read=new Map();
  console.log=(...a)=>{ const m=String(a[0]).match(/^(\w+)\s+([\d.]+) s\s+(\d+) MB  ok$/); if (m) read.set(m[1],{seconds:+m[2],mb:+m[3]}); say(...a); };
  const pass=async(key,beside)=>{
    if (here) try { const k=JSON.parse(fs.readFileSync(place(key),'utf8')); if (k.mb>0 && k.mb<=ROOM*limit) { say(`${key.padEnd(15)} ${k.seconds.toFixed(1).padStart(6)} s ${String(k.mb).padStart(5)} MB  ok, kept from ${k.at}`); return true; } } catch(_) {}
    const ok=await check(key), r=read.get(key);
    if (ok && here && r && r.mb>0 && r.mb<=ROOM*limit) try { fs.mkdirSync(KEPT,{recursive:true}); const to=place(key); fs.writeFileSync(to+'.'+process.pid,JSON.stringify({key,...r,at:new Date().toISOString().slice(0,16)+'Z'})); fs.renameSync(to+'.'+process.pid,to); } catch(_) {}
    return ok && !(beside && !(r && r.mb<=ROOM*limit));
  };
  const row=[...keys], no=[]; let failed=0;
  await Promise.all(Array.from({length:Math.min(JOBS,row.length)},async()=>{ for (let key; (key=row.shift())!==undefined;) if (!await pass(key,JOBS>1 && keys.length>1)) no.push(key); }));
  if (no.length && JOBS>1 && keys.length>1) { say(`again, alone: ${no.join(' ')}`); for (const key of no) if (!await pass(key,false)) failed++; } else failed=no.length;
  if (KEPT) try { for (const f of fs.readdirSync(KEPT)) if (Date.now()-fs.statSync(path.join(KEPT,f)).mtimeMs>DAYS*864e5) fs.unlinkSync(path.join(KEPT,f)); } catch(_) {}
  console.log=say; return failed;
};
const m=new Module(file,null); m.filename=file; m.paths=Module._nodeModulePaths(path.dirname(file)); process.argv=[process.argv[0],file,...process.argv.slice(3)]; process.mainModule=m;
m._compile(quick,file);
