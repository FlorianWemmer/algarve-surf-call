// The steps of main's research/lab/wavecheck/run_all.sh, several cases at a time:   node wave_all.js <tools> <checkout> <workdir>
//
// <tools> holds run_all.sh, wavecheck.js and analyse.py of main, untouched: run_all.sh gives the cases and the settings, the other
// two measure and compare. Same files, same lines in run.log, same exit codes: 2 the page does not build, 3 analyse.py failed,
// 4 a shader without a translation (everything stops), 1 a case failed. Two things are different:
// - each measurement takes a slot of the graphics card (slots.js) beside the pictures of other jobs, LANES at once (default 5);
// - one that fails beside others is measured once more alone, and only that counts.
// KNOWN are the run_all.sh this was written from. The farm runs any other one as it is (--knows <tools> answers by the exit code).
const fs=require('fs'), os=require('os'), path=require('path'), net=require('net'), http=require('http'), {spawn}=require('child_process'), {createHash}=require('crypto');
const KNOWN=['658f1f91a7f1e9510a17e1d2a75f027f362e17ea'], env=process.env, HOME=os.homedir();
const sha=f=>{ try { return createHash('sha1').update(fs.readFileSync(f)).digest('hex'); } catch(_) { return null; } };
if (process.argv[2]==='--knows') process.exit(KNOWN.includes(sha(path.join(process.argv[3],'run_all.sh'))) ? 0 : 1);
const [TOOLS,CO,WORK]=process.argv.slice(2).map(p=>path.resolve(p)), KIT=env.KIT||path.join(HOME,'surf-gpu-kit/research/lab/render');
const S=require(path.join(KIT,'slots.js')), script=fs.readFileSync(path.join(TOOLS,'run_all.sh'),'utf8');
const CASES=(env.CASES||script.match(/^CASES=\$\{CASES:-"([^"]+)"\}/m)[1]).split(/\s+/).filter(Boolean), TN=script.match(/^TN=(\S+)/m)[1], LIMIT=+(env.CASE_LIMIT||480);
const SLOTS=Math.max(1,+(env.GPU_SLOTS||7)), LANES=Math.max(1,Math.min(SLOTS,+(env.LANES||5))), PRIO=env.PRIO||'5', T0=Date.now();
const say=line=>{ console.log(line); fs.appendFileSync(path.join(WORK,'run.log'),line+'\n'); }, note=line=>fs.appendFileSync(path.join(WORK,'run.log'),line+'\n');
let rc=0;
const text=f=>{ try { return fs.readFileSync(f,'utf8'); } catch(_) { return ''; } }, tail=(f,n)=>text(f).trimEnd().split('\n').slice(-n).join(' ');

// A step in a process group of its own, its output in one file. Nothing stays behind when this process ends.
const running=new Set(), kill=pid=>{ try { process.kill(-pid,'SIGKILL'); } catch(_) {} };
function step(cmd,args,to,more={},cwd,limit) {
  return new Promise(res=>{
    const f=fs.openSync(to,'w'), ch=spawn(cmd,args,{cwd,env:{...env,...more},detached:true,stdio:['ignore',f,f]}); fs.closeSync(f); running.add(ch.pid);
    const timer=limit && setTimeout(()=>kill(ch.pid),limit*1000);
    ch.on('error',e=>{ clearTimeout(timer); running.delete(ch.pid); fs.appendFileSync(to,String(e.message)); res(127); });
    ch.on('close',code=>{ clearTimeout(timer); kill(ch.pid); running.delete(ch.pid); res(code ?? 137); });
  });
}
// Their browsers leave the processor to page builds, translations and checks, as run.js's do (YIELD there).
const LOW=process.platform==='darwin' && env.YIELD!=='0' && fs.existsSync('/usr/sbin/taskpolicy') ? ['/usr/sbin/taskpolicy','-c',env.YIELD||'utility'] : [], low=(args,...more)=>{ const a=[...LOW,process.execPath,...args]; return step(a[0],a.slice(1),...more); };
const end=code=>{ for (const pid of running) kill(pid); process.exit(code); };
for (const x of ['SIGTERM','SIGINT','SIGHUP']) process.on(x,()=>end(143));

(async()=>{
  fs.mkdirSync(path.join(WORK,'lab'),{recursive:true}); fs.writeFileSync(path.join(WORK,'run.log'),'');
  await step('git',['-C',CO,'log','--oneline','-1'],path.join(WORK,'run.log')); fs.writeFileSync(path.join(WORK,'run.log'),'checkout '+text(path.join(WORK,'run.log')));
  const build=path.join(WORK,'build.log');
  if (await step('python3',[path.join(KIT,'build_page.py'),'.'],build,{},CO)) { console.log('page build failed: '+tail(build,3)); end(2); }
  const port=await new Promise(r=>{ const s=net.createServer().listen(0,'127.0.0.1',()=>{ const {port}=s.address(); s.close(()=>r(port)); }); });
  step('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],path.join(WORK,'serve.log'),{},path.join(CO,'web'));
  for (let i=0;i<50;i++) { if (await new Promise(r=>http.get(`http://127.0.0.1:${port}/index.html`,q=>{ q.resume(); r(q.statusCode===200); }).on('error',()=>r(false)))) break; await new Promise(r=>setTimeout(r,100)); }
  const page={BASE:`http://127.0.0.1:${port}`,GPU:'1',CHROME:'chrome',KIT,PROFILES:path.join(WORK,'profiles')};

  // One measurement: the wave check of a case, or its wave lab. Resolves to null when it is good, else to its line for run.log.
  const measure=(kind,c)=>{
    const [spot,day,hour]=c.split(':'), name=`${spot}-${day.slice(5,7)}${day.slice(8,10)}-${hour}`;
    if (kind==='wavecheck') { const log=path.join(WORK,name+'.log');
      return async()=>{ const r=await low([path.join(TOOLS,'wavecheck.js'),path.join(WORK,name),spot,day,hour],log,page,undefined,LIMIT); if (!r) return null;
        const t=text(log), no=/has no translation for program/.test(t);
        return {untranslated:no,line:`${name}: wavecheck failed (exit ${r}): ${t.split('\n').find(l=>/ERROR|ERR /.test(l)) || tail(log,2)}`}; }; }
    const log=path.join(WORK,`lab-${name}.log`);
    return async()=>{ const r=await low(['lab/lab.js',path.join(WORK,'lab',name+'-fine'),`${spot}?d=${day}&h=${hour}`,'2026-12-31T12:00'],log,
      {...page,BUILD:'fine',WARM:env.LAB_WARM||path.join(WORK,'warm/lab-fine'),TN,TIMEOUT:'300'},KIT,LIMIT); return !r || /no throwing column/.test(text(log)) ? null : {line:`${name}: wave lab failed: ${tail(log,2)}`}; };
  };
  // The long ones first, so that the lanes end together.
  const row=[...CASES.map(c=>['wavecheck',c]),...(env.NOLAB ? [] : CASES.map(c=>['lab',c]))], bad=[], left=new Map(CASES.map(c=>[c,env.NOLAB ? 1 : 2]));
  const ready=c=>{ left.set(c,left.get(c)-1); if (!left.get(c)) { const [spot,day,hour]=c.split(':'); note(`${spot}-${day.slice(5,7)}${day.slice(8,10)}-${hour} done`); } };
  await Promise.all(Array.from({length:Math.min(LANES,row.length)},async()=>{
    for (let t;(t=row.shift());) { const release=await S.take('gpu',SLOTS,PRIO); let no; try { no=await measure(...t)(); } finally { release(); }
      if (no?.untranslated) { say(no.line); console.log('stopped: translate the shaders of this build first'); end(4); }
      if (no && LANES>1) bad.push(t); else { if (no) { say(no.line); rc=1; } ready(t[1]); } }
  }));
  for (const t of bad) { const release=await S.take('gpu',SLOTS,PRIO), no=await measure(...t)().finally(release); note(`${t[1]}: ${t[0]} measured again alone: ${no ? 'failed again' : 'good'}`); if (no) { say(no.line); rc=1; } ready(t[1]); }
  fs.rmSync(path.join(WORK,'pagedata.json'),{force:true});
  const [at,sums]=[path.join(WORK,'summary.txt'),Date.now()];
  if (await step('python3',[path.join(TOOLS,'analyse.py'),WORK,CO],at)) { console.log('analyse failed: '+tail(at,3)); end(3); }
  note(`${LANES} at once, ${((Date.now()-T0)/1000).toFixed(0)} s, of them ${((Date.now()-sums)/1000).toFixed(1)} s for analyse.py`);
  console.log(`wavecheck done: ${path.join(WORK,'summary.json')}`); end(rc);
})().catch(e=>{ console.log('wave_all.js: '+e.stack); end(1); });
