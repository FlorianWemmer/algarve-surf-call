// A branch's own engine/ocean_check.js, every assertion of it, about four times as fast:   node quick_ocean.js <path of ocean_check.js>
//
// The check runs the scene's code at the top of a new context, where every name is looked up on the global object. Run as
// the body of a function it makes the same assertions (branch claude/pipeline-checks, commit 9a20a9f4: 6.6 million on
// ship-r7i, the same digest over all their inputs). Branches from before that commit get the change here, in memory. A check
// that is written differently runs as it is. The farm asks the untouched file again when this one fails.
const fs=require('fs'), path=require('path'), Module=require('module');
const file=path.resolve(process.argv[2]), text=fs.readFileSync(file,'utf8');
const slow=/vm\.runInNewContext\(source\.replace\('\/\*GRID\*\/null','\{\}'\)\+(\s*)'\\n;\(\{([\w$,\s]+)\}\)'\)/;
const quick=text.replace(slow,(_,gap,names)=>`vm.runInNewContext('(Math=>{'+source.replace('/*GRID*/null','{}')+${gap}'\\n;return {${names}}})(Math)')`);
console.error(quick===text ? 'quick_ocean: as it is' : 'quick_ocean: in a function');
const m=new Module(file,null); m.filename=file; m.paths=Module._nodeModulePaths(path.dirname(file)); process.argv=[process.argv[0],file,...process.argv.slice(3)]; process.mainModule=m;
if (process.env.QUICK_OCEAN_SHOW) process.stdout.write(quick); else m._compile(quick,file);
