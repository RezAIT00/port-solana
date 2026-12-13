import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {withBrowser,load,options} from './harness.mjs';

const opt=options(),dir=path.resolve(process.argv.includes('--out')?opt.out:'out/engine/groves');
opt.warm=1;
opt.params='quality=high&drs=0&scale=1&hud=1&time=16.6&weather=clear&perf=1&seed=1&'+opt.params;
await mkdir(dir,{recursive:true});
await withBrowser(opt,async ctx=>{
  const meta=await load(ctx,opt);
  const result=await ctx.page.evaluate(async()=>{
    const g=window.__GAME__,r=g.renderer,c=g.camera,stats=window.__STATS__;
    const pool=g.nature.waterMaterial('pool'),boot=g.render.uploads.stats.poolProgram;
    const original=r.renderBufferDirect;
    const seen=[];
    r.renderBufferDirect=function(camera,scene,geo,mat,o){
      if(mat!==pool)return original.apply(this,arguments);
      const start=performance.now(),before=r.info.programs.length;
      const out=original.apply(this,arguments);
      seen.push({frame:stats.frames,ms:performance.now()-start,name:o.name,
        program:r.properties.get(mat).currentProgram.id,linked:r.info.programs.length-before});
      return out
    };
    try{
      g.env.setTime(22.1);
      c.fov=96;c.updateProjectionMatrix();g.debug.fixed=true;
      c.position.set(-785.44,80,329.13);c.lookAt(-785.44,0,365);
      g.debug.pose.position.copy(c.position);g.debug.pose.quaternion.copy(c.quaternion);
      g.render.composer.reset();g.profiler.startSample();
      for(let i=0;i<150;i++)await g.yieldFrame();
      const s=g.profiler.stopSample();
      return {boot,first:seen[0],draws:seen.length,changes:seen.filter(e=>e.program!==boot||e.linked),
        peakMs:Math.max(0,...seen.map(e=>e.ms)),programAdds:s.reduce((n,e)=>n+e.links,0),
        meter:g.render.meter.stats,issues:g.errors,uploads:g.render.uploads.stats,live:g.modules.map(m=>m.name)}
    }finally{r.renderBufferDirect=original}
  });
  await ctx.page.screenshot({path:path.join(dir,'groves.png')});
  await writeFile(path.join(dir,'pool.json'),JSON.stringify({...ctx.settings,...meta,...result},null,2));
  console.log(JSON.stringify(result).slice(0,900));
  assert.ok(result.draws>0);assert.equal(result.changes.length,0);assert.ok(result.meter.resolved>0);
  assert.equal(result.live.length,10);assert.deepEqual([...result.issues,...meta.errors,...meta.pageErrors],[])
})
