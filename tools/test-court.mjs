// Match Nature's and Gameplay's instrumented first entry. Keep a separate
// Edge process, temporary profile and WebGL context for every five-second cut.
import {entry} from '../out/nature/r4/arrival.mjs';
import {options,withBrowser} from './harness.mjs';
import {gpuLock} from './gpu-lease.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const opt=options(),out=path.resolve(opt.out),rows=[];
Object.assign(opt,{perf:true,trackGpu:true,params:'quality=high&drs=0&seed=1',
  w:1920,h:1080,diagnostic:true,warm:4,timeout:180000,quiet:5});
const runs=Math.min(3,Math.max(1,+opt.runs||3));
const lease=await gpuLock();
try{
  for(let i=1;i<=runs&&lease.expiresAt-Date.now()>60000;i++){
    const folder=path.join(out,'edge'+i);
    await mkdir(folder,{recursive:true});
    await withBrowser(opt,async ctx=>{
      const {page,browser}=ctx,cdp=await browser.newBrowserCDPSession();
      const pid=(await cdp.send('SystemInfo.getProcessInfo')).processInfo.find(p=>p.type==='browser').id;
      await cdp.detach();
      await page.addInitScript(()=>{
        const log=window.__lens=[];
        function sample(){
          if(window.__inCourt){
            const g=__GAME__,m=g.render.meter.stats;
            log.push([__STATS__.frames,g.uniforms.uExposure.value,m.lastFetch,m.lastCut,m.paused,m.resolved])
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      });
      await entry(ctx,opt,folder);
      const t=JSON.parse(await readFile(path.join(folder,'trace1.json'),'utf8'));
      const {stats,log}=await page.evaluate(()=>({stats:__GAME__.render.meter.stats,log:__lens}));
      const resumed=log.filter(v=>v[2]>t.first),gap=resumed[0]?.[2]-t.first;
      const peakStep=values=>Math.max(...values.slice(1).map((v,j)=>Math.abs(Math.log2(v[1]/values[j][1]))));
      const row={pid,gpu:t.contention.gpuPid,build:ctx.settings.build?.sha256,locked:t.perfLocked,contended:t.contended,
        frames:t.frames,over50:t.over50,max:t.slowest.ms,p99:t.p99Ms,links:t.distributions.links.sum,
        first:t.first,last:t.end,firstFetchAfter:gap,meters:stats,peakAfterEV:peakStep(resumed),
        errors:[...t.issues,...t.errors,...t.pageErrors],host:t.host};
      row.ok=row.locked&&row.contended===false&&row.over50===0&&row.max<=50&&gap>=30&&
        row.peakAfterEV<.1&&!row.errors.length&&t.live.length===10;
      await writeFile(path.join(folder,'lens.json'),JSON.stringify(log));rows.push(row);
      console.log(i,pid,row.over50,row.max,row.p99,gap,stats.peakFetchMs,row.contended);
      if(i===1){
        // Keep the same weather and view while advancing the clock. Only the
        // initial night setup is snapped, the rest uses Env's live adaptation.
        const frame=async()=>page.evaluate(async()=>{
          const g=__GAME__,m=g.render.meter.stats;
          for(let j=0;j<90;j++)await g.yieldFrame();
          return {time:g.time.hours,exposure:g.uniforms.uExposure.value,ev:g.env.camera.ev100,
            luminance:g.env.camera.meteredLuminance,resolved:m.resolved}
        });
        await page.evaluate(()=>{__GAME__.env.setWeather('clear',0);__GAME__.env.setTime(2)});
        const night=await frame();
        await page.screenshot({path:path.join(folder,'night.png')});
        const ramp=await page.evaluate(async()=>{
          const g=__GAME__,values=[],start=performance.now();
          while(true){
            const t=Math.min(1,(performance.now()-start)/8000);
            g.time.hours=2+10*t;await g.yieldFrame();
            values.push([g.time.hours,g.uniforms.uExposure.value,g.env.camera.ev100,g.render.meter.stats.resolved]);
            if(t>=1)break
          }
          return values
        });
        const noon=await frame();
        await page.screenshot({path:path.join(folder,'day.png')});
        row.ramp={night,noon,frames:ramp.length,peakEV:peakStep(ramp)};
        row.ok&&=noon.resolved>night.resolved+10&&noon.ev>night.ev+6&&row.ramp.peakEV<.15;
        await writeFile(path.join(folder,'ramp.json'),JSON.stringify(ramp))
      }
      await writeFile(path.join(out,'court.json'),JSON.stringify(rows,null,2))
    })
  }
  if(rows.length!==runs||rows.some(r=>!r.ok))process.exitCode=1
}finally{await lease.release()}
