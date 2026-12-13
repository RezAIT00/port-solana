// Offline integration table for the shared board. Never writes board files.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const gateViews=['rain_street_night','downtown_aerial','seabreeze_60s'];
const release=process.argv.includes('--gate');
const [folder='out/engine/verified',routes=folder]=process.argv.slice(2).filter(a=>a!=='--gate');
async function read(dir,file){
  return JSON.parse((await readFile(path.join(dir,file),'utf8')).replace(/^\uFEFF/,''))
}
const fixed=await read(folder,'report.json');
let drive;
try{drive=await read(folder,'drive.json')}catch(e){if(e.code!=='ENOENT')throw e}
if(drive&&drive.build?.sha256!==fixed.build?.sha256)throw Error('Different drive build');
if(drive)fixed.shots.unshift(drive);
const motion=routes==='-'?{segments:[]}:await read(routes,'bench.json');
if(fixed.build&&motion.build&&fixed.build.sha256!==motion.build.sha256)throw Error('Benchmark and shots used different builds');
import {budget,flightBudget} from './budgets.mjs';
const name=s=>s.shot||s.segment;
const frames=[...fixed.shots,...motion.segments];
const usable=frames.filter(s=>s.draws&&s.modules&&s.live);
const owners=Object.keys(budget);
const errors=[...frames,...[motion]].flatMap(s=>[...(s.errors||[]),...(s.pageErrors||[]),...(s.issues||[]),...(s.error?[s.error]:[])]);
const warnings=[...frames,motion].flatMap(s=>s.warnings||[]);
const status=[],total=[],visible=[],shadow=[],cost=[],slow=[];
for(const s of usable){
  // A camera sweep is one boot. The transport metadata is repeated on
  // each row so an individual shot can still be inspected in isolation.
  const ready=fixed.sharedScene&&s!==fixed.shots[0]?undefined:s.readyMs;
  if(s.calls>2500||s.triangles>8e6||s.cpuMs>8||s.fps<60||s.low1<55||ready>25000||s.scale<1){
    total.push([name(s),s.fps,s.low1,s.cpuMs,s.scale,s.calls,s.triangles,ready??'–'])
  }
  if(s.low1<55&&s.slowest){
    const f=s.slowest;
    const stages=['scene','post',...owners].map(k=>[k,f[k]||0]);
    stages.push(['outside measured frame',Math.max(0,f.ms-f.cpu)],
      ['other frame work',Math.max(0,f.cpu-stages.slice(0,owners.length+2).reduce((sum,[,t])=>sum+t,0))]);
    const hot=stages.sort((a,b)=>b[1]-a[1]).filter(([,v])=>v>1).slice(0,3);
    slow.push([name(s),f.ms,hot.map(([k,t])=>k+' '+t.toFixed(1)).join(', ')])
  }
  const flight=s.mode==='flight'||s.shot==='sky_lanes_dusk'||s.shot==='spires_skybridge';
  for(const [owner,[dc,tri,cpu]] of Object.entries(flight?flightBudget:budget)){
    const d=s.draws[owner];
    if(d){
      if(d.calls>dc||d.triangles>tri)visible.push(owner+' at '+name(s));
      if(d.calls+d.shadowCalls>dc||d.triangles+d.shadowTriangles>tri)shadow.push(owner+' at '+name(s))
    }
    if(s.modules[owner]>cpu)cost.push(owner+' at '+name(s)+' ('+s.modules[owner]+' ms)')
  }
  const ui=(s.modules.ui||0)+(s.modules.audio||0);
  if(ui>(flight?.4:.5))cost.push('ui + audio at '+name(s)+' ('+ui.toFixed(2)+' ms)')
}
for(const owner of owners){
  const loaded=usable.filter(s=>s.live.includes(owner));
  const updates=loaded.map(s=>s.modules[owner]||0);
  const max=Math.max(0,...updates);
  status.push([owner,loaded.length+'/'+frames.length,
    (updates.reduce((a,b)=>a+b,0)/Math.max(1,loaded.length)).toFixed(2),max,
    max?name(loaded[updates.indexOf(max)]):'–'])
}
const lines=[];
function table(cols,rows){
  const line=arr=>'| '+arr.join(' | ')+' |';
  lines.push(line(cols),line(cols.map(()=>'---')),...rows.map(line),'')
}
function stats(s){
  const fmt=m=>!m?'–':m.calls+'/'+Math.round(m.triangles/1000)+(m.shadowCalls?' +'+m.shadowCalls+'/'+Math.round(m.shadowTriangles/1000):'');
  const label=s.png?'['+name(s)+'](./'+encodeURIComponent(path.basename(s.png))+')':name(s);
  return [label,...columns.map(k=>fmt(s.draws[k])),s.fps,s.low1,s.calls,s.triangles]
}
function section(title,rows){
  if(!rows.length)return;
  lines.push('### '+title,'');
  table(['View',...columns,'fps','1% low','All calls','All triangles'],rows.filter(s=>s.draws).map(stats))
}
const columns=['city','buildings','nature','vehicles','characters','gameplay','env','materials','engine'];
const list=a=>a.join(', ')||'none';
lines.push('Edge '+fixed.width+'×'+fixed.height+' on '+fixed.gpu+'. '+usable.length+'/'+frames.length+
  ' complete, '+errors.length+' errors and '+warnings.length+' warnings. '+(fixed.build?'Build SHA-256 `'+fixed.build.sha256+'`.':''),
  '', 'Visible geometry over budget — '+list(visible)+'. Including shadow redraws — '+list(shadow)+'. Per-module update over budget — '+list(cost)+'.',
  '', 'Each module cell gives final-frame visible calls / thousands of triangles plus shadow calls / thousands of triangles. All calls and triangles are frame averages across all passes. Audio and DOM UI submit no independent world draws. Materials includes street dressing. The 1% low is 1000 divided by the mean duration of the slowest 1% of frames.', '');
// One assignment per frame. Never add render to its nested scene and post
// timers, or count the entire frame against the most recent draw.
const byStage=new Map(),traces=[];
for(const s of usable){
  for(const event of s.stalls||[]){
    const e={...event,view:name(s)};
    let stage=e.stage,owner=stage;
    if(['gap','scene','post','other'].includes(stage)){
      owner=stage==='gap'?'engine / browser':'engine';
      stage=({gap:'between frames',scene:'scene submission',post:'post processing',other:'other frame work'})[stage];
      if(e.longDraw&&e.longDraw.ms>e.ms*.4){
        owner=e.longDraw.object==='Road wear'?'materials / gameplay':e.longDraw.owner;stage='draw wait'
      }else if(e.slowGL&&e.slowGL.ms>e.ms*.4){
        stage=e.slowGL.method;
        if(stage==='readPixels'&&e.syncCalls>0&&e.syncCalls===e.asyncTransfers){
          stage='async pixel-pack submission';owner='env / engine'
        }
      }
    }else stage='module update';
    const key=stage+' / '+owner;
    if(!byStage.has(key))byStage.set(key,{owner,stage,n:0,duration:0,gc:0,links:0,peak:e});
    const r=byStage.get(key);r.n++;r.duration+=e.ms;r.links+=e.programCompiles;
    if(e.gcHint==='heap decreased')r.gc++;
    if(e.ms>r.peak.ms)r.peak=e;
    traces.push({...e,owner,interval:stage})
  }
}
const missing=gateViews.filter(key=>!fixed.shots.some(s=>s.shot===key&&s.draws));
function verified(view){
  if(!view.perfLocked||view.contended!==false)return false;
  const data=view.contention;
  // Historical reports remain viewable under their own policy. Publication
  // requires complete telemetry, checked against both strict boundaries.
  if(!release&&!data?.policy)return true;
  return data?.policy==='foreign-browser-2pct-8ms'&&data.windowMs>0&&data.samples>0&&
    !data.unavailable&&data.foreignMs>=0&&data.foreignMs<=data.windowMs*.02&&
    data.peakBurstMs>=0&&data.peakBurstMs<=8&&Array.isArray(data.competing)&&Array.isArray(data.bursts)&&
    data.bursts.every(b=>b.gpuMs>0&&b.gpuMs<=8&&b.pid>0)&&
    Math.abs(data.bursts.reduce((sum,b)=>sum+b.gpuMs,0)-data.foreignMs)<.00005&&
    Math.abs(data.competing.reduce((sum,p)=>sum+p.gpuMs,0)-data.foreignMs)<.00005
}
const notIsolated=fixed.shots.filter(s=>gateViews.includes(s.shot)&&!verified(s));
const failures=fixed.shots.filter(s=>gateViews.includes(s.shot)&&(
  !s.frameGate||!(s.fps>=60&&s.low1>=55)||s.scale!==1||s.issues?.length||
  !(s.p99Ms<20)||s.over50!==0||!((s===drive?s.warm:fixed.warm)>=10)||
  s.calls>2500||s.triangles>8e6||
  s===drive&&(s.seconds!==60||!(s.duration>=59.95)||s.width!==1920||s.height!==1080||
    !(s.distance>=1250&&s.displacementKmh>=75)||s.crashes!==0)
));
const complete=!fixed.sharedScene&&fixed.width===1920&&fixed.height===1080&&
  (new URLSearchParams(fixed.params).get('quality')||'high')==='high'&&
  new URLSearchParams(fixed.params).get('drs')==='0'&&!missing.length;
const passed=complete&&!notIsolated.length&&!failures.length&&!errors.length&&usable.length===frames.length&&usable.every(s=>owners.every(k=>s.live.includes(k)));
if(fixed.sharedScene&&!release){
  const clean=usable.filter(s=>s.perfLocked&&s.contended===false);
  lines.push('### Continuous camera sweep','',
    'One shared scene, '+fixed.shots[0].readyMs+' ms to ready. All '+usable.length+' camera samples include the original boot metadata. Only the first cut counts towards the startup budget. This run cannot certify the independent three-view gate.',
    clean.length+' uncontended views, '+clean.filter(s=>s.frameGate).length+' passing frame pacing. Contended views included for diagnosis — '+list(usable.filter(s=>s.contended).map(name))+'.','')
}else lines.push('### Physical drive and fixed shot release gate — '+(passed?'PASS':'BLOCKED'),'',
  '60 fps average and 55 fps 1% low on the 60-second Seabreeze drive, rain_street_night and downtown_aerial at 1080p high. Failing views — '+list(failures.map(name))+'. Missing — '+list(missing)+'.',
  '10 s warm-up, p99 below 20 ms, no frames over 50 ms. Missing frame pacing data invalidates a release result.',
  'High at 1.0 scale with drs=0, ≤2500 calls and ≤8M triangles. The physical drive must cover ≥1250 m at ≥75 km/h net with zero collisions. A stopped or obstructed route is invalid.',
  'Unlocked, contended or unverified gate samples — '+list(notIsolated.map(name))+'. Use --perf --quiet 120. Only timed samples with the lock and contended:false can pass.',
  'Samples exceeding the contention limit — '+list(usable.filter(s=>s.contended).map(name))+'.','');
const paced=usable.filter(s=>s.p99Ms!=null);
if(paced.length){
  lines.push('### Frame pacing','',
    'Elapsed frame times include waits between animation callbacks. Bytes measure geometry submissions to the GL context. A program link and a draw that waits are recorded separately.','');
  table(['View','Average FPS','1% low','p99 ms','Peak ms','>50 ms','Links','Peak geometry MiB','CPU ms','GPU ms','Calls','Triangles'],paced.map(s=>[
    name(s),s.fps,s.low1,s.p99Ms,s.distributions?.ms?.max,s.over50,s.distributions?.links?.sum,
    ((s.distributions?.bytes?.max||0)/1048576).toFixed(2),s.cpuMs,s.gpuMs,s.calls,s.triangles
  ]))
}
if(traces.length){
  const totals=[...byStage.values()].sort((a,b)=>b.duration-a.duration);
  const rows=totals.map(({owner,stage,n,duration,gc,links,peak:p})=>[
    owner,stage,n,duration.toFixed(1),p.ms,p.view,links,gc,p.textureUploads+'/'+p.geometryUploads,
    p.slowGL&&p.slowGL.ms>(p.longDraw?.ms||0)?p.slowGL.method:
      p.longDraw?[p.longDraw.object,p.longDraw.material].join(' / '):'–'
  ]);
  lines.push('### Top stall causes and owners','',
    'Grouped by the longest observed interval for each of '+traces.length+' frames over 25 ms. Owner indicates where to investigate. A blocked draw can be waiting for unrelated work. Heap drops above 0.5 MiB are GC hints only. The link and heap-drop counts are group totals. Uploads and material refer to the worst frame.','');
  table(['Owner','Interval','Frames','Sum ms','Peak ms','Worst view','Links','Heap drops','Tex / geo','Draw or GL call'],rows);
}
// Always replace the previous file, including after a clean rerun.
await writeFile(path.join(folder,'stalls.json'),JSON.stringify(traces.sort((a,b)=>b.ms-a.ms),null,2))
if(release&&!passed)process.exitCode=1;
const timed=usable.filter(s=>s.contention||s.contended!=null);
if(timed.length){
  lines.push('### Browser GPU contention','',
    timed.some(s=>s.contention?.policy)?
    'The project lease must be exclusive. Total foreign browser GPU time above 2% of the sample, or any one PID above 8 ms between consecutive reads, invalidates the interval. Windows GPU Engine provides 3D, compute and copy totals. Raw bursts, PIDs and poll durations remain in JSON.':
    'These historical samples used the previous browser activity threshold. No retroactive reclassification.', '');
  table(['View','Locked','Contended','Foreign %','Peak burst ms','Other PIDs and GPU ms','Wait s'],timed.map(s=>[
    name(s),s.perfLocked?'yes':'no',s.contended===null?'unknown':s.contended?'yes':'no',s.contention?.foreignPct??'–',s.contention?.peakBurstMs??'–',
    s.contention?.unavailable?'Counter unavailable':list((s.contention?.competing||[]).map(x=>x.pid+' ('+x.gpuMs+')')),
    (s.lockWaitMs/1000).toFixed(1)
  ]))
}
const monitored=usable.filter(s=>s.host?.samples);
if(monitored.length){
  lines.push('### Host load','',
    'Windows CPU values are duration-weighted averages and peak sample intervals. The queue gives runnable threads waiting for a core. Page input measures pages fetched from disk across the host. stall.hostWindow covers overlapping counter samples, 50 ms target cadence under the current policy. These coincide with a stall and cannot identify a cause on their own.','');
  table(['View','CPU %','Peak CPU %','Peak queue','Min free MiB','Peak page input / s'],monitored.map(({host:h,...s})=>
    [name(s),h.cpuPct,h.peakCpuPct,h.peakQueue,h.minFreeMiB,h.peakPagesInSec]))
}
const measured=usable.filter(s=>s.distributions?.gpu_frame);
if(measured.length){
  lines.push('### GPU timing and submissions','',
    'Timer queries rotate among total GPU work, shadow atlas, main scene after shadows, and post. GPU values give mean / p99 milliseconds. Upload counts and submitted buffer KiB are per-frame means. Links, sync-related API submissions and probe draws are totals over each sample. The second Sync value counts nonblocking submissions including pixel-pack readbacks, fences and zero-timeout polls.','');
  const fmt=d=>d?d.mean+' / '+d.p99:'–';
  table(['View','Frame','Shadow','Scene','Post','Tex / buf uploads','KiB','Links','Sync','Probe draws'],
    measured.map(s=>{
      const d=s.distributions;
      return [name(s),fmt(d.gpu_frame),fmt(d.gpu_shadow),fmt(d.gpu_scene),fmt(d.gpu_post),
        d.tex.mean+' / '+d.buf.mean,(d.bytes.mean/1024).toFixed(1),d.links.sum,d.syncs.sum+' / '+(d.asyncTransfers?.sum??'–'),d.pmrem.sum]
    }))
}
section('Views and physical drive',fixed.shots);
section('Moving segments',motion.segments);
lines.push('### Integration costs','');
table(['Module','Loaded','Mean update ms','Max mean ms','Costliest run'],status);
if(total.length){
  lines.push('### Budget exceptions','', 'This list also checks mean CPU ≤8 ms and ready time ≤25 s separately from the frame pacing criteria.','');
  table(['View','Avg fps','1% low','CPU ms','Scale','Calls','Triangles','Ready ms'],total)
}
if(slow.length){
  lines.push('### Slowest frame in each run below 55 fps at the 1% low','',
    'Values indicate elapsed time inside a stage. They can include driver waits, garbage collection or process preemption.','');
  table(['View','Frame ms','Largest measured intervals in ms'],slow)
}
await writeFile(path.join(folder,'audit.md'),lines.join('\n'));
console.log(usable.length,'runs,',errors.length,'errors,',warnings.length,'warnings,',total.length,'budget exceptions');
if(errors.length||usable.length!==frames.length||usable.some(s=>owners.some(k=>!s.live.includes(k))))process.exitCode=1
