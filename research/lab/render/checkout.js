// A new checkout that takes hardly any room: an APFS clone of the one used last, then only what the two commits have different.
//
//   node checkout.js <repository> <new folder> <commit> <folder with checkouts>...     or require('./checkout.js')
//
// 860 checkouts of 67 to 86 MB were 72 GB on 2 Jan 2027, nearly all of it the same files again and again. A clone shares its
// blocks with its neighbour until one of them is written. Nothing of the neighbour is trusted: git compares every file with the
// commit by content (the index that comes along is of other inodes), writes what differs, and removes what is not in git.
// So the folder is what `git worktree add` makes. It gets its name when it is complete; until then it is <folder>.part.
// Elsewhere than on a Mac, and when anything goes wrong, it is `git worktree add`. Exit 0: the folder is there.
// The date of <folder>/.git is when the checkout was last used: the farm cleans by it, git does not read it.
const fs=require('fs'), path=require('path'), {execFileSync}=require('child_process');
const git=(dir,...a)=>{ const o=typeof a[0]==='object' ? a.shift() : {}; return execFileSync('git',['-c','gc.auto=0','-c','maintenance.auto=false','-C',dir,...a],{encoding:'utf8',maxBuffer:1<<28,stdio:[o.input ? 'pipe' : 'ignore','pipe','pipe'],...o}).trim(); };
const touch=dir=>{ const t=new Date(); try { fs.utimesSync(path.join(dir,'.git'),t,t); } catch(_) {} };
const gone=dir=>fs.rmSync(dir,{recursive:true,force:true});

// Complete checkouts next to the new one: of the six used last, those first that share the large folders with the commit.
const LARGE=['web/land','web/gpu','web/algarve.jpg','web/terrain.png','data/archive','data/runs','data/geo','wave-pictures','shared/forecasts'];
function neighbours(repo,dir,sha,folders) {
  const found=[];
  for (const f of folders) for (const n of fs.existsSync(f) ? fs.readdirSync(f) : []) {
    const d=path.join(f,n); if (d===dir || /\.(part|trash)/.test(n)) continue;
    try { const s=fs.statSync(path.join(d,'.git')); if (s.isFile()) found.push([s.mtimeMs,d]); } catch(_) {}
  }
  const last=found.sort((a,b)=>b[0]-a[0]).slice(0,6).map(x=>x[1]), of=[sha,...last.map(d=>{ try { return git(d,'rev-parse','HEAD'); } catch(_) { return 'none'; } })];
  const ids=git(repo,{input:of.flatMap(c=>LARGE.map(p=>c+':'+p)).join('\n')+'\n'},'cat-file','--batch-check=%(objectname)').split('\n'), n=LARGE.length;
  const alike=k=>LARGE.filter((_,i)=>ids[i]===ids[(k+1)*n+i]).length;
  return last.map((d,k)=>[alike(k),d]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
}
// The whole folder in one call of the system, 0.01 s (cp makes one per file, 0.3 s).
const CLONE="import ctypes,os,sys; sys.exit(ctypes.CDLL(None).clonefile(os.fsencode(sys.argv[1]),os.fsencode(sys.argv[2]),0)!=0)";
function clone(repo,dir,sha,from) {
  const part=dir+'.part', index=path.resolve(from,git(from,'rev-parse','--git-path','index'));
  gone(part); gone(dir);
  // Locked, or a `git worktree prune` beside us would forget it while its folder still has the other name.
  git(repo,'worktree','add','-q','-f','-f','--lock','--no-checkout','--detach',dir,sha);
  try {
    const admin=git(dir,'rev-parse','--absolute-git-dir');
    try { execFileSync('python3',['-c',CLONE,from,part],{stdio:'ignore'}); } catch(_) { gone(part); execFileSync('cp',['-c','-R','-p',from,part],{stdio:['ignore','ignore','pipe']}); }
    fs.rmSync(path.join(part,'.git')); fs.copyFileSync(path.join(dir,'.git'),path.join(part,'.git'));
    fs.copyFileSync(index,path.join(admin,'index'));
    try { git(part,'update-index','-q','--refresh'); } catch(_) {}          // 1: some files are not what the index says; the next line writes them
    git(part,'reset','-q','--hard',sha); git(part,'clean','-qffdx');
    fs.rmSync(path.join(dir,'.git')); fs.rmdirSync(dir); fs.renameSync(part,dir); touch(dir);
    git(repo,'worktree','unlock',dir);
  } catch(e) { gone(part); gone(dir); try { git(repo,'worktree','unlock',dir); } catch(_) {} try { git(repo,'worktree','prune'); } catch(_) {} throw e; }
}
// Returns how it was made: 'cloned' or 'written'.
function make(repo,dir,sha,folders) {
  dir=path.resolve(dir); fs.mkdirSync(path.dirname(dir),{recursive:true});
  if (process.platform==='darwin' && process.env.CLONE!=='0') for (const from of neighbours(repo,dir,sha,folders).slice(0,2)) try { clone(repo,dir,sha,from); return 'cloned'; } catch(e) { if (/No space left/.test(String(e.stderr||e))) throw e; }
  gone(dir+'.part'); gone(dir); git(repo,'worktree','add','-q','-f','-f','--detach',dir,sha);
  return 'written';
}
module.exports={make,touch};
if (require.main===module) { const [repo,dir,sha,...folders]=process.argv.slice(2);
  if (!sha) { console.error('node checkout.js <repository> <new folder> <commit> <folder with checkouts>...'); process.exit(2); }
  try { console.log(make(repo,dir,sha,folders)); } catch(e) { console.error(String(e.stderr||e.message||e).trim()); process.exit(1); } }
