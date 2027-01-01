// Slots shared by everything that runs on this machine: how many browsers at once, one translation at a time, one
// process at a time on a build's checkout. Several run.js take them from one folder (env SLOTS).
//
//   const release=await take('gpu',8,'0002-ship'); ... release();
//
// A slot is a file <folder>/<name>.<k>.held, made with link(), so that it is never there without its content: who holds
// it. Its owner touches it every 5 s. It counts as free when its process is gone, or has not touched it for 90 s (a
// process number that was given to somebody else). Who waits has a file <name>.<order>.<pid>.<n>.waits; the lowest order
// goes first, then who came first. All of this only limits the load, or keeps two processes apart who would wait
// anyway: nothing here is deleted but these files.
const fs=require('fs'), os=require('os'), path=require('path');
const FOLDER=path.resolve(process.env.SLOTS||path.join(os.tmpdir(),'surf-render-slots'));
const STALE=90e3, BEAT=5e3, LOOK=120;
const sleep=ms=>new Promise(r=>setTimeout(r,ms)), clean=s=>String(s).replace(/[^\w-]+/g,'-').slice(0,80);
const alive=pid=>{ try { process.kill(pid,0); return true; } catch(e) { return e.code==='EPERM'; } };
const held=new Set(), waits=new Set(); let n=0, beat=null;
const now=()=>Date.now();

// The file of a slot or a waiter says nothing about a living process: old, empty, garbage, or its process is gone.
function dead(file) {
  try {
    const text=fs.readFileSync(file,'utf8'), pid=+text.split(' ')[0], age=now()-fs.statSync(file).mtimeMs;
    return !(pid>0) || !alive(pid) || age>STALE;
  } catch(e) { return e.code!=='ENOENT' ? false : null; }        // null: not there
}
function touch() {
  const t=new Date();
  for (const f of [...held,...waits]) try { fs.utimesSync(f,t,t); } catch(_) {}
  if (!held.size && !waits.size) { clearInterval(beat); beat=null; }
}
function keep() { if (!beat) { beat=setInterval(touch,BEAT); beat.unref?.(); } }
// Removes a dead file. It is moved aside first: if somebody took the slot in between, it is put back.
function clear(file) {
  const aside=`${file}.${process.pid}.${++n}.old`;
  try { fs.renameSync(file,aside); } catch(_) { return; }
  if (dead(aside)===false) { try { fs.linkSync(aside,file); } catch(_) {} }
  try { fs.unlinkSync(aside); } catch(_) {}
}
function tryTake(name,count) {
  for (let k=0;k<count;k++) {
    const file=path.join(FOLDER,`${name}.${k}.held`), state=dead(file);
    if (state===false) continue;
    if (state) clear(file);
    const mine=path.join(FOLDER,`${name}.${process.pid}.${++n}.new`);
    try { fs.writeFileSync(mine,`${process.pid} ${new Date().toISOString()}`); fs.linkSync(mine,file); held.add(file); keep(); return file; }
    catch(_) {} finally { try { fs.unlinkSync(mine); } catch(_) {} }
  }
  return null;
}
function waiters(name) {
  let all=[]; try { all=fs.readdirSync(FOLDER); } catch(_) {}
  return all.filter(f=>f.startsWith(name+'.') && f.endsWith('.waits')).sort().filter(f=>{
    const p=path.join(FOLDER,f); if (waits.has(p)) return true;
    const state=dead(p); if (state) try { fs.unlinkSync(p); } catch(_) {} return state===false; });
}
async function take(name,count,order='5') {
  name=clean(name); fs.mkdirSync(FOLDER,{recursive:true});
  const mine=path.join(FOLDER,`${name}.${clean(order)}.${String(now()).padStart(14,'0')}.${process.pid}.${++n}.waits`), base=path.basename(mine);
  fs.writeFileSync(mine,`${process.pid}`); waits.add(mine); keep();
  try {
    for (;;) {
      // As many of the first in the row may try as there are slots; who takes one leaves the row.
      if (waiters(name).indexOf(base)<count) { const file=tryTake(name,count); if (file) { let done=false; return ()=>{ if (done) return; done=true; held.delete(file); try { fs.unlinkSync(file); } catch(_) {} }; } }
      await sleep(LOOK);
    }
  } finally { waits.delete(mine); try { fs.unlinkSync(mine); } catch(_) {} }
}
// Whether somebody more urgent than `order` waits for a slot of this name.
const wanted=(name,order)=>{ const first=waiters(clean(name))[0]; return !!first && first.slice(clean(name).length+1).split('.')[0]<clean(order); };
process.on('exit',()=>{ for (const f of [...held,...waits]) try { fs.unlinkSync(f); } catch(_) {} });
module.exports={take,wanted,FOLDER};
