// Reproduce the first-use stall from switching to rain after a dry boot.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {withBrowser,options,load} from './harness.mjs';

const opt=options();
opt.only=opt.only||'env';opt.warm=1;
const params=new URLSearchParams(opt.params);
params.set('quality','high');params.set('drs','0');params.set('trace','1');
opt.params=params.toString();
const folder=path.resolve(opt.out==='out/engine/shots'?'out/engine/weather':opt.out);
await mkdir(folder,{recursive:true});
await withBrowser(opt,async ctx=>{
  const meta=await load(ctx,opt,'night_neon');
  const report=await ctx.page.evaluate(async()=>{
    const g=window.__GAME__,stats=window.__STATS__,steps=[];
    const before=stats.programs;
    for(const weather of ['clear','rain','storm','clear']){
      stats.slowDraws.length=0;
      g.profiler.startSample();
      g.env.setWeather(weather,0);
      if(weather==='storm')g.env.strike();
      for(let i=0;i<100;i++)await g.yieldFrame();
      const rows=g.profiler.stopSample();
      steps.push({weather,programs:stats.programs,wet:g.uniforms.uWetness.value,
        peakPost:Math.max(...rows.map(r=>r.post)),peakScene:Math.max(...rows.map(r=>r.scene)),
        draws:stats.slowDraws.slice()})
    }
    return {before,steps,issues:g.errors}
  });
  const result={...meta,...ctx.settings,...report};
  await writeFile(path.join(folder,'weather.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(report));
  assert.ok(report.steps[0].wet<=.05&&report.steps[1].wet>.05);
  assert.equal(report.steps[1].programs,report.before,'New shader compiled on clear to rain transition');
  assert.deepEqual(report.issues,[]);assert.deepEqual(meta.errors,[]);assert.deepEqual(meta.pageErrors,[])
})
