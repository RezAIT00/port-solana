// Fast camera scouting. This is a single continuous game, so scene edits
// persist across cuts. Use shoot.mjs for isolated screenshots and benchmarks.
import {options,load,withBrowser,measure} from './harness.mjs';
import {captureLaunch} from './launch.mjs';
import {standard,legacy} from './standard.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function survey(opt,session){
const compact=!!session;
if(compact&&(!opt.perf||session.lease.mode!=='exclusive'))throw Error('Timed sweep requires an exclusive lease');
const run=compact?async (_,fn)=>fn(session):withBrowser;
if(opt.perf){
  Object.assign(opt,{perf:true,trackGpu:true,w:1920,h:1080,warm:compact?1.5:10,seconds:compact?1.5:5,params:'quality=high&drs=0'});
  if(opt.only||opt.cam)throw Error('Use the full game for the camera sweep');
}
const dir=path.resolve(opt.out==='out/engine/shots'?'out/engine/survey':opt.out);
await mkdir(dir,{recursive:true});
const names=(opt.shots||'all').split(',').flatMap(k=>k==='all'?standard:k==='legacy'?legacy:k);
if(names.some(k=>!/^[\w-]+$/.test(k)))throw Error('Expected a list of camera names');
const scripted=['drone_murmuration','orbital_port_launch','holo_market_night','citizen_closeup','android_closeup',
  'flying_car_closeup','maglev_spine','enforcer_chase'];
names.sort((a,b)=>scripted.indexOf(a)-scripted.indexOf(b));
if(opt.perf&&names.length>18)throw Error('Split long camera sweeps across leases');
if(!opt.perf)opt.warm=.1;
let cursor=0,report;
while(cursor<names.length)await run(opt,async ctx=>{
  const {page}=ctx,first=cursor;
  if(!compact)await ctx.meter?.quiet();
  // A scripted first shot can install a persistent camera follower at boot.
  // On a resumed suite, enter that shot through the same disposable hook as
  // the other cuts so the train cannot take over the subsequent pursuit.
  const neutral=names.length-first>1&&scripted.includes(names[first]);
  const meta=await load(ctx,{...opt,warm:.1},neutral?'sky_lanes_dusk':names[first]);
  if(neutral)await page.evaluate(()=>{window.lens=__GAME__.camera.fov});
  const timing={...ctx.settings,warm:opt.warm,seconds:opt.seconds,diagnostic:compact,gpu:ctx.gpu,contextPerShot:false,sharedScene:true,width:+opt.w,height:+opt.h,shots:[]};
  report??={...meta,build:ctx.settings.build,gpu:ctx.gpu,sharedScene:true,boots:[],views:[]};
  if(report.build?.sha256!==ctx.settings.build?.sha256)throw Error('Build changed between leases');
  report.boots.push({shot:meta.shot,firstView:names[first],readyMs:meta.readyMs,waitMs:ctx.lease.waitMs});
  if(first){
    report.sharedScene=false;
    report.errors.push(...meta.errors);report.pageErrors.push(...meta.pageErrors);
    report.warnings.push(...meta.warnings)
  }
  if(opt.stream&&!first){
    // Exercise the actual resident city trees between cuts at fixed 60 Hz.
    // No GPU frame-time claims. Each owner has already uploaded its tiers.
    report.flight=await page.evaluate(()=>{
      const g=window.__GAME__,tiles=g.buildings.tiles.filter(t=>t.cancel),p=g.camera.position,old=p.clone();
      let holes=0,absent=0,maxBacklog=0,near=0,mid=0,far=0;
      const begin=g.lod.streamStats.updates;
      for(let i=0;i<=1650;i++){
        p.set(205,300,-1200+i*(80/60));g.lod.update(1/60);
        maxBacklog=Math.max(maxBacklog,g.lod.streamStats.pending);
        for(const tile of tiles){
          const [a,b,c]=tile.levels;
          const x=!!(a?.visible&&a.parent),y=!!(b?.visible&&b.parent),z=!!(c.visible&&c.parent);
          if(x+y+z!==1)holes++;
          if(!c.parent)absent++;
          near+=x;mid+=y;far+=z
        }
      }
      p.copy(old);g.lod.update(1/60);
      return {tiles:tiles.length,metres:2200,altitude:300,speed:80,holes,absent,near,mid,far,maxBacklog,
        changes:g.lod.streamStats.updates-begin,maxCallbackMs:g.lod.streamStats.maxCallbackMs}
    });
    const f=report.flight;console.log('Flight streaming',f);
    if(f.holes||f.absent||!f.near||!f.mid||!f.far||!f.changes)process.exitCode=1
  }
  for(;cursor<names.length;cursor++){
    const i=cursor-first,name=names[cursor];
    if(i&&ctx.lease.mode==='shared'&&await ctx.lease.writerWaiting())return;
    if(compact&&ctx.lease.expiresAt-Date.now()<17500)throw Error('Insufficient time left for another timed cut');
    const begin=Date.now();
    const result=await page.evaluate(async({name,i,frames})=>{
      const g=window.__GAME__,c=g.camera,d=g.debug,s=d.shots.get(name);
      if(!s)throw Error('Unknown camera '+name);
      if(!i)window.lens=s.setup?60:c.fov;
      else{
        window.stopShot?.();
        g.params.shot=name;
        c.fov=window.lens;c.updateProjectionMatrix();
        g.env?.setTime(s.time??17.8);g.env?.setWeather(s.weather||'clear',0);
        const before=g.onBeforeRender,list=[];
        g.onBeforeRender=fn=>{const off=before(fn);list.push(off);return off};
        try{await s.setup?.(g)}finally{g.onBeforeRender=before}
        window.stopShot=()=>{for(const off of list)off()};
        c.position.fromArray(s.pos);c.lookAt(...s.target);c.updateMatrixWorld();
        d.pose.position.copy(c.position);d.pose.quaternion.copy(c.quaternion);
        d.fixed=true;g.time.paused=true;g.render.composer.reset()
      }
      let maxCalls=0,maxTriangles=0,peakDraws;
      const ownerPeaks={};
      for(let n=0;n<frames;n++){
        await g.yieldFrame();
        if(n<Math.min(16,frames>>1))continue;
        const s=window.__STATS__;
        for(const owner in s.draws){
          const d=s.draws[owner];
          const high=ownerPeaks[owner]??={visibleCalls:0,visibleTriangles:0,calls:0,triangles:0};
          high.visibleCalls=Math.max(high.visibleCalls,d.calls);
          high.visibleTriangles=Math.max(high.visibleTriangles,d.triangles);
          high.calls=Math.max(high.calls,d.calls+d.shadowCalls);
          high.triangles=Math.max(high.triangles,d.triangles+d.shadowTriangles)
        }
        maxCalls=Math.max(maxCalls,s.calls);
        if(s.triangles>maxTriangles){maxTriangles=s.triangles;peakDraws=structuredClone(s.draws)}
      }
      const {draws,calls,triangles}=window.__STATS__;
      return {name,maxCalls,maxTriangles,peakDraws,ownerPeaks,position:c.position.toArray(),fov:c.fov,issues:g.errors,live:g.modules.map(m=>m.name),draws,calls,triangles}
    },{name,i:i+Number(neutral),frames:+opt.frames||56});
    const png=path.join(dir,name+'.png');
    if(name==='orbital_port_launch')result.liftoff=await captureLaunch(page,png);
    if(!result.liftoff)await page.screenshot({path:png});
    if(opt.perf){
      // Time a fully settled view. Captures, including the timed launch cue,
      // finish before sampling. Keep streamed state across all 18 cuts.
      await page.waitForTimeout(Math.max(500,1000*opt.warm-(Date.now()-begin)));
      await ctx.meter.start();
      const sample=await measure(page,opt.seconds);
      const gpu=await ctx.meter.end(timing,name,sample.stalls);
      result.maxCalls=Math.max(result.maxCalls,sample.distributions.calls?.max||0);
      result.maxTriangles=Math.max(result.maxTriangles,sample.distributions.triangles?.max||0);
      timing.shots.push({...meta,shot:name,params:'quality=high&drs=0',png,...sample,...gpu});
      await writeFile(path.join(dir,'report.json'),JSON.stringify(timing,null,2));
      console.log(name,sample.fps,sample.low1,'p99',sample.p99Ms,'peak',sample.distributions.ms.max,'over50',sample.over50);
      if(!compact&&(!sample.frameGate||gpu.contended!==false||sample.issues.length||sample.scale!==1||
        sample.live.length!==10||sample.calls>2500||sample.triangles>8e6))process.exitCode=1
    }
    report.views.push(result);
    await writeFile(path.join(dir,'survey.json'),JSON.stringify(report,null,2));
    if(meta.errors.length||meta.pageErrors.length||result.issues.length)process.exitCode=1
  }
  const columns=['city','buildings','nature','vehicles','characters','gameplay','env','materials','engine'];
  const text=['# MERIDIAN camera survey','',
    (report.boots.length===1?'One continuous game':report.boots.length+' shared phases')+' at '+opt.w+' × '+opt.h+'. Counts are a single settled frame per view including shadow passes. Each module cell is calls / thousands of triangles. DOM UI and audio have no independent draws. Actor state can persist across camera cuts. This survey does not establish frame rates.','',
    '| Camera | '+columns.join(' | ')+' | Calls | Triangles |','| --- |'+' --- |'.repeat(columns.length+2)];
  for(const s of report.views){
    const counts=columns.map(k=>{
      const d=s.draws[k];return d?(d.calls+d.shadowCalls)+'/'+Math.round((d.triangles+d.shadowTriangles)/1000):'–'
    });
    text.push('| ['+s.name+'](./'+s.name+'.png) | '+counts.join(' | ')+' | '+s.calls+' | '+s.triangles+' |')
  }
  text.push('','## Peak geometry','','Each number is a maximum across settled frames, including staggered shadow updates. Calls and triangles can peak at different times. Timed sweeps include the subsequent sample in the total maxima. Per-area peaks cover the pre-capture frames.','',
    '| Camera | Peak calls | Peak triangles |','| --- | ---: | ---: |');
  for(const v of report.views)text.push('| '+v.name+' | '+v.maxCalls+' | '+v.maxTriangles+' |');
  await writeFile(path.join(dir,'survey.md'),text.join('\n'));
  console.log(report.views.length,'views',report.errors.length,'errors',report.pageErrors.length,'page errors',report.warnings.length,'warnings')
})


return report
}
if(import.meta.main)await survey(options());
