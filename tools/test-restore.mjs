import {withBrowser,load,options} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const opt=options(),out=path.resolve(opt.out==='out/engine/shots'?'out/engine/restore':opt.out);
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  const report=await load(ctx,opt,opt.shots||'tower_base');
  async function capture(key){
    const stats=await page.evaluate(async trace=>{
      const g=window.__GAME__,s=window.__STATS__;
      g.time.paused=true;
      // Sample after presentation in this very animation callback. The WebGL
      // default framebuffer is discarded after the browser composites it.
      await g.yieldFrame();
      const c=document.createElement('canvas');c.width=64;c.height=36;
      const r=c.getContext('2d');r.drawImage(g.renderer.domElement,0,0,64,36);
      const rgb=r.getImageData(0,0,64,36).data;
      let y=0,sky=0;
      for(let i=0;i<rgb.length;i+=4){
        const L=rgb[i]*.2126+rgb[i+1]*.7152+rgb[i+2]*.0722;
        y+=L;if(i<rgb.length/3)sky+=L
      }
      const probes=[];
      if(trace&&g.scene.environment?.renderTarget){
        const data=new Uint16Array(32*32*4);
        for(let face=0;face<6;face++){
          g.renderer.readRenderTargetPixels(g.scene.environment.renderTarget,48,48,32,32,data,face);
          let sum=0;
          for(let i=1;i<data.length;i+=4)sum+=g.THREE.DataUtils.fromHalfFloat(data[i]);
          probes.push(Number((sum/1024).toFixed(4)))
        }
      }
      return {probes,scale:g.render.scale,exposure:g.uniforms.uExposure.value,cam:g.env?.camera?.uniforms.psCamExp?.value,
        sun:g.render.sun.intensity,mean:y/(64*36),upper:sky/(64*12),gpu:s.gpuMs,frames:s.frames,calls:s.calls,
        shadows:s.shadowCalls,programs:s.programs,restores:g.materials?.stats.restores,issues:g.errors,
        depth:g.renderer.state.buffers.depth.getReversed(),
        buildings:g.buildings?.stats.lots,parking:g.city?.parkingSpots.length}
    },opt.trace);
    await page.screenshot({path:path.join(out,key+'.png')});
    return stats
  }
  const before=await capture('before');
  if(opt.trace)await page.evaluate(()=>{
    const g=window.__GAME__,r=g.renderer,gl=r.getContext(),render=r.render;
    for(const type of ['Buffer','Texture','VertexArray','Framebuffer','Renderbuffer','Program','Sync','Shader','Query']){
      const remove='delete'+type,original=gl[remove];
      gl[remove]=function(resource){
        const result=original.call(this,resource),error=gl.getError();
        if(error&&error!==gl.CONTEXT_LOST_WEBGL)console.error(remove+' error '+error+' '+new Error().stack);
        return result
      }
    }
    r.render=function(scene,camera){
      const result=render.apply(this,arguments);
      if(g.render.recovering){
        const error=gl.getError();
        if(error)console.error('WebGL recovery',error,scene.material?.name||scene.name||scene.type)
      }
      return result
    }
  });
  const phases=[];
  for(let i=0;i<+(opt.cycles||1);i++){
    const start=Date.now();
    const frame=await page.evaluate(async()=>{
      const g=window.__GAME__,r=g.renderer;
      return new Promise((ok,fail)=>{
        const timeout=setTimeout(()=>fail(Error('Context restore timeout')),45000);
        const off=g.events.on('render:restored',()=>{off();clearTimeout(timeout);ok(window.__STATS__.frames)});
        r.domElement.addEventListener('webglcontextlost',()=>setTimeout(()=>r.forceContextRestore(),300),{once:true});
        r.forceContextLoss()
      })
    });
    await page.waitForFunction(n=>window.__STATS__.frames>=n+80,frame,{timeout:45000});
    const restored=await capture('after'+(i+1));
    phases.push({restoreAndSettleMs:Date.now()-start,...restored});
    if(restored.issues.length||!(restored.gpu>0&&restored.calls>0&&restored.shadows>0)||
      restored.depth!==before.depth||restored.buildings!==before.buildings||restored.parking!==before.parking||
      !['upper','mean'].every(k=>before[k]>0&&Math.abs(restored[k]/before[k]-1)<.16))process.exitCode=1
  }
  const data={...ctx.settings,...report,before,phases};
  await writeFile(path.join(out,'restore.json'),JSON.stringify(data,null,2));
  if(report.errors.length||report.pageErrors.length||report.warnings.length)process.exitCode=1;
  console.log(JSON.stringify(data).slice(0,1600))
})
