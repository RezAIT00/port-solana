// Same camera and traffic for the before/after caster and coverage checks.
// These are diagnostic captures only, separate from the live release runs.
import {options,withBrowser,load,measure} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const opt={...options(),warm:1,params:'quality=high&drs=0'};
const dir=opt.out==='out/engine/shots'?'out/engine/comparison':opt.out;
await mkdir(dir,{recursive:true});
const shots=(opt.shots||'sunset_sidewalk,las_palmas_street').split(',');
let cursor=0,report;
while(cursor<shots.length)await withBrowser(opt,async ctx=>{
  const {page}=ctx,first=cursor;
  report??={...ctx.settings,views:[]};
  if(report.build?.sha256!==ctx.settings.build?.sha256)throw Error('Build changed between leases');
  for(;cursor<shots.length;cursor++){
    // Keep per-camera variants together, including the paused traffic state.
    if(cursor>first&&ctx.lease.mode==='shared'&&await ctx.lease.writerWaiting())return;
    const shot=shots[cursor];
    const meta=await load(ctx,opt,shot);
    await page.evaluate(()=>{
      const g=window.__GAME__,clock=g.uniforms.uTime.value;
      g.state='paused';g.onBeforeRender(()=>g.uniforms.uTime.value=clock)
    });
    const variants=opt.cache?[['full','1','1','0'],['cached','1','1','1']]:
      [['original','0','0','0'],['culled','0','1','0'],['temporal','1','1','0']];
    for(const [label,coverage,casters,cache] of variants){
      const phase=await page.evaluate(async({coverage,casters,cache})=>{
        const g=window.__GAME__;
        g.params.coverage=coverage;g.params.casters=casters;g.params.shadowCache=cache;g.render.composer.reset();
        for(let i=0;i<48;i++)await g.yieldFrame();
        const shaders=g.renderer.info.programs.filter(p=>p.getUniforms().map.psE_phase);
        return {programs:shaders.length}
      },{coverage,casters,cache});
      const data=await measure(page,1.25);
      const png=path.join(dir,shot+'_'+label+'.png');
      await page.screenshot({path:png});
      console.log(shot,label,phase.programs,'programs with coverage,',data.calls,'calls',data.triangles,'tris',data.distributions.gpu_shadow);
      report.views.push({...meta,...data,label,png,phase});
      if(meta.errors.length||meta.pageErrors.length||data.issues.length||!phase.programs)process.exitCode=1;
      await writeFile(path.join(dir,'comparison.json'),JSON.stringify(report,null,2))
    }
  }
})
