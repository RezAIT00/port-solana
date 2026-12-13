// Exercise the release decision with tiny synthetic reports, never timing a
// GPU or altering a captured benchmark. Each failed condition is independent.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rmdir,unlink} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const dir=await mkdtemp(path.join(tmpdir(),'ps-audit-test-'));
const tool=fileURLToPath(new URL('./audit.mjs',import.meta.url));
const live=['materials','env','city','buildings','nature','vehicles','characters','gameplay','audio','ui'];
const settings={warm:10,width:1920,height:1080,build:{sha256:'fixture'},params:'quality=high&drs=0'};
const shot=name=>({shot:name,...settings,live,modules:{},draws:{},fps:60,low1:55,calls:1,triangles:3,
  contention:{policy:'foreign-browser-2pct-8ms',samples:8,windowMs:400,foreignMs:8,peakBurstMs:8,
    competing:[{pid:1,gpuMs:8}],bursts:[{pid:1,gpuMs:8}]},
  frameGate:true,p99Ms:19.99,over50:0,scale:1,errors:[],perfLocked:true,contended:false,lockWaitMs:0});
async function verify(expected,change=()=>{}){
  const report={...settings,shots:[shot('rain_street_night'),shot('downtown_aerial')]};
  const drive={...shot('seabreeze_60s'),seconds:60,duration:60,distance:1385,crashes:0,displacementKmh:83,driveGate:true};
  change(report,drive);
  for(const [name,data] of Object.entries({report,drive})){
    await writeFile(path.join(dir,name+'.json'),JSON.stringify(data))
  }
  const run=spawnSync(process.execPath,[tool,dir,'-','--gate'],{windowsHide:true,encoding:'utf8'});
  assert.equal(run.status,expected?0:1,run.stderr);
  assert.match(await readFile(path.join(dir,'audit.md'),'utf8'),expected?/gate — PASS/:/gate — BLOCKED/)
}
await verify(true);
await verify(false,(_,d)=>delete d.contention);
await verify(false,(_,d)=>d.contention.windowMs=399);
await verify(false,r=>r.shots[0].contention.peakBurstMs=8.0001);
await verify(false,r=>r.shots[0].contention.competing=[]);
await verify(false,(_,d)=>d.contended=null);
await verify(false,(_,d)=>d.contended=true);
await verify(false,r=>r.sharedScene=true);
await verify(false,(_,d)=>d.over50=1);
await verify(false,r=>r.shots[1].p99Ms=20);
await verify(false,r=>r.warm=9.99);
await verify(false,(_,d)=>delete d.p99Ms);
await verify(false,r=>r.shots[0].perfLocked=false);
await verify(false,r=>delete r.shots[1].contended);
await verify(false,r=>r.shots[1].low1=54.99);
await verify(false,r=>r.shots.pop());
await verify(false,(_,d)=>d.duration=12);
await verify(false,(_,d)=>d.distance=50);
await verify(false,(_,d)=>d.crashes=1);
await verify(false,r=>r.params='quality=high&drs=1');
await verify(false,r=>r.shots[1].triangles=8000001);
await verify(false,r=>r.shots[0].calls=2501);
await verify(false,r=>delete r.shots[0].fps);
await verify(false,(_,d)=>d.live=live.slice(1));
await verify(false,r=>r.shots[0].scale=.9);
await verify(false,r=>r.shots[0].errors.push('shader error'));
for(const f of ['report.json','drive.json','audit.md','stalls.json'])await unlink(path.join(dir,f));
await rmdir(dir);
console.log('Passed release boundary, isolation, duration, scale, missing data and error checks.')
