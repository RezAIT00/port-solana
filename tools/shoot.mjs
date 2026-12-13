import {mkdir,writeFile,readFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {readerSliceMs} from './gpu-lease.mjs';
import {runDrive} from './drive.mjs';
import {captureLaunch} from './launch.mjs';
import {standard,legacy} from './standard.mjs';
import {load,measure,options,withBrowser} from './harness.mjs';
const opt=options(),out=path.resolve(opt.out);
opt.trackGpu=true;
opt.perf=!!opt.perf&&opt.perf!=='0'&&!opt['no-perf'];
if(opt.gate){
  if(!opt.perf||opt.cam||opt.only||opt.reuse)throw Error('Use --gate --perf with the full game and independent cameras');
  Object.assign(opt,{shots:'rain_street_night,downtown_aerial'+(opt.downwash?',vehicle_downwash':''),warm:10,seconds:10,w:1920,h:1080,params:'quality=high&drs=0'});
  opt.file??=true
}
await mkdir(out,{recursive:true});
const shots=opt.shots?.split(',').flatMap(name=>name==='all'?standard:name==='legacy'?legacy:[name])??[opt.cam?null:'beach_drive'];
let report,cursor=0;
const retries=new Set();
while(cursor<shots.length)await withBrowser(opt,async ctx=>{
  report??={gpu:ctx.gpu,...ctx.settings,contextPerShot:!opt.reuse,headless:ctx.headless,width:+opt.w,height:+opt.h,shots:[]};
  if(report.build?.sha256!==ctx.settings.build?.sha256)throw Error('Build changed between leases');
  const first=cursor;
  const batch={mode:ctx.lease.mode,waitMs:ctx.lease.waitMs,first:cursor,count:0};
  (report.leases??=[]).push(batch);
  for(;cursor<shots.length;cursor++){
    const i=cursor-first,shot=shots[cursor];
    // Keep a single browser and lease across the visual suite. Only give
    // way at a shot boundary after two minutes of active writer contention.
    if(i&&!opt.gate&&(ctx.lease.mode==='shared'?await ctx.lease.writerWaiting(readerSliceMs):
      Date.now()+1000*(45+Number(opt.warm)+Number(opt.seconds))>=ctx.lease.expiresAt))return;
    // Navigation can keep a prior city's buffers alive until the next major
    // collection. A clean context isolates each independently loaded view.
    if((i||retries.has(shot))&&!opt.reuse){
      await ctx.page.context().close();
      ctx.page=await ctx.browser.newPage({viewport:{width:+opt.w,height:+opt.h},deviceScaleFactor:1});
    }
    const name=(shot||'cam').replace(/[^A-Za-z0-9_-]/g,'_');
    const png=path.join(out,name+'.png');
    try{
      if(!opt['check-ready'])await ctx.meter.quiet();
      let liftoff;
      const capture=shot==='orbital_port_launch'&&!opt.cam?async()=>{liftoff=await captureLaunch(ctx.page,png)}:null;
      const data=await load(ctx,opt,shot,capture);
      // A cold compile may take longer than an outside capture's idle gap.
      // Check again after warmup, before the timed interval ever starts.
      if(opt['check-ready'])await ctx.meter.quiet();
      await ctx.meter.start();
      let result;
      try{result=await measure(ctx.page,opt.seconds)}
      finally{Object.assign(result||{},await ctx.meter.end(report,name,result?.stalls))}
      if(opt.gate){
        // The unconditional one-percent tail includes frames below 25 ms.
        // Read it only after the isolated timer and counter boundary.
        result.tail=await ctx.page.evaluate(()=>{
          const frames=__GAME__.profiler.stopSample(),size=Math.ceil(frames.length*.01);
          const slow=frames.slice().sort((a,b)=>b.ms-a.ms).slice(0,size);
          const byCascade={};
          for(const f of frames){
            const group=byCascade[f.cascade??'unknown']??={n:0,tail:0,shadow:0,ms:0,peakTris:0};
            group.n++;group.shadow+=f.shadow||0;group.ms+=f.ms;group.peakTris=Math.max(group.peakTris,f.shadowTriangles||0)
          }
          for(const f of slow)byCascade[f.cascade??'unknown'].tail++;
          return {slow,byCascade}
        })
      }
      if(!liftoff)await ctx.page.screenshot({path:png,timeout:60000});
      const missing=data.errors.filter(e=>e.startsWith('Module load failed'));
      if(missing.length){
        data.error=missing.join('\n');result.frameGate=false;
        console.error(name,data.error)
      }
      const row={...data,...result,liftoff,png};
      if(opt.gate&&opt.align&&result.contended&&!result.contention?.unavailable&&!retries.has(name)&&
        !data.errors.length&&!data.pageErrors.length&&!result.issues.length&&ctx.lease.expiresAt-Date.now()>226000){
        // A dirty sample is retained in full. Never re-roll a clean miss.
        const retained=path.join(out,name+'-contended.png');
        await rename(png,retained);row.png=retained;
        (report.contendedAttempts??=[]).push(row);
        await writeFile(path.join(out,'contended-attempts.json'),JSON.stringify(report.contendedAttempts,null,2));
        retries.add(name);
        report.contended=report.shots.some(s=>s.contended)?true:report.shots.some(s=>s.contended!==false)?null:false;
        cursor--;continue
      }
      report.shots.push(row);
      if(data.errors.length||data.pageErrors.length||result.issues.length)process.exitCode=1
    }catch(e){
      if(report.contended!==true)report.contended=null;
      report.perfLocked=opt.perf;
      report.shots.push({shot,error:e.stack,contended:null,perfLocked:opt.perf});
      process.exitCode=1
    }
    batch.count=cursor-first+1;
    await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2))
  }
  if(opt.gate){
    await ctx.page.context().close();
    ctx.page=await ctx.browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
    const drive=await runDrive(ctx,opt);
    if(!drive.driveGate||report.shots.filter(s=>s.shot!=='vehicle_downwash').some(s=>s.contended!==false||!s.frameGate||s.scale!==1||s.live?.length!==10||
      s.calls>2500||s.triangles>8e6)||drive.live?.length!==10)process.exitCode=1
    // An opted-in RC build records per-owner revisions in its manifest.
    // Use a fresh context for the separate, abbreviated integration pass.
    // It cannot replace (or contaminate) any completed release sample.
    const manifest=await readFile(path.join(out,'build.json'),'utf8').then(JSON.parse,e=>{if(e.code!=='ENOENT')throw e});
    if(!opt['gate-only']&&manifest?.versions&&manifest.sha256===report.build?.sha256){
      if(ctx.lease.expiresAt-Date.now()<135000)console.warn('No time for an additional integration pass under this lease.');
      else{
        const {survey}=await import('./survey.mjs'),{notify}=await import('./landing-report.mjs');
        await ctx.page.context().close();
        ctx.page=await ctx.browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
        const dir=path.join(out,'sweep');
        await survey({...opt,gate:false,shots:'all',frames:40,out:dir},ctx);
        await notify(dir,manifest.tag,manifest.versions,['RC '+manifest.id.slice(0,10)])
      }
    }
  }
  console.log(JSON.stringify(report,null,2))
})

