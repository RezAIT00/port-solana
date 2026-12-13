// Probe the first on-demand skid decal without waiting for traffic to brake.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {options,withBrowser,load} from './harness.mjs';
const opt={...options(),warm:.5,params:'trace=1&quality=high&drs=0'};
const dir=opt.out==='out/engine/shots'?'out/engine/diagnostics':opt.out;
await mkdir(dir,{recursive:true});
await withBrowser(opt,async ctx=>{
  const meta=await load(ctx,opt,'downtown_street');
  const result=await ctx.page.evaluate(async()=>{
    const g=window.__GAME__,stats=window.__STATS__;
    const before=stats.programs;
    const batches=g.scene.children.filter(o=>/Street dressing|Road wear/.test(o.name)).map(o=>o.name);
    stats.slowDraws.length=0;
    g.profiler.startSample();
    const mark=g.materials.decals.add('skid',[217,1.95,-160],[0,1,0],[.25,2.4]);
    for(let i=0;i<45;i++)await g.yieldFrame();
    const frames=g.profiler.stopSample();
    mark.remove();
    return {before,after:stats.programs,batches,slowDraws:stats.slowDraws,
      maxFrame:Math.max(...frames.map(s=>s.ms)),stalls:frames.map(f=>f.stall).filter(Boolean)}
  });
  await writeFile(path.join(dir,'decal.json'),JSON.stringify({...meta,...ctx.settings,...result},null,2));
  console.log(JSON.stringify(result).slice(0,1000));
  assert.deepEqual(meta.errors,[]);assert.deepEqual(meta.pageErrors,[]);
  assert.equal(result.after,result.before,'Unexpected program after first road decal');
})
