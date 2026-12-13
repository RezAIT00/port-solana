import {options,withBrowser,load} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const opt={...options(),params:'quality=high&drs=0&seed=1',warm:1};
await mkdir(opt.out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  await page.addInitScript(()=>{
    const seen=new Set(),programs=new Set(),log=window.__first=[];
    function install(){
      const g=window.__GAME__;
      if(!g){requestAnimationFrame(install);return}
      const r=g.renderer,draw=r.renderBufferDirect;
      r.renderBufferDirect=function(camera,scene,geo,mat,obj,group){
        const screen=scene===g.scene&&(camera===g.camera||camera.userData.psCascade!==undefined);
        const prior=r.info.render.calls;
        const rendered=draw.apply(this,arguments);
        if(!screen||r.info.render.calls<=prior)return rendered;
        const p=r.properties.get(mat).currentProgram;
        if(!p)return rendered;
        const id=p.id;
        const signature=Object.keys(p.getAttributes()).map(k=>{const a=geo.attributes[k]||obj[k];return k+(a?'/'+a.itemSize+'/'+(a.array?.constructor?.name||'')+'/'+Number(a.normalized):'')}).join(',');
        const key=id+'-'+signature+'-'+mat.side+'-'+mat.blending;
        if(!seen.has(key)){
          seen.add(key);
          log.push({frame:__STATS__.frames+1,entered:window.__entered,first:!programs.has(id),id,name:obj.name,parent:obj.parent?.name,
            mat:mat.name||mat.type,vertex:signature});
          programs.add(id)
        }
        return rendered
      }
    }
    requestAnimationFrame(install)
  });
  const meta=await load(ctx,opt,'palm_boulevard_night');
  const rows=await page.evaluate(async()=>{
    const g=__GAME__,c=g.camera,s=g.debug.shots.get('court_avatar');
    window.__entered=true;
    g.env.setTime(s.time);g.env.setWeather(s.weather||'clear',0);
    c.position.fromArray(s.pos);c.lookAt(...s.target);
    g.debug.fixed=true;g.debug.pose.position.copy(c.position);g.debug.pose.quaternion.copy(c.quaternion);
    c.fov=56;c.updateProjectionMatrix();s.setup?.(g);g.render.composer.reset();
    for(let i=0;i<50;i++)await g.yieldFrame();
    return __first
  });
  await writeFile(opt.out+'/first.json',JSON.stringify({meta,rows},null,2));
  console.log(rows.length,rows.filter(x=>x.entered).map(x=>[x.id,x.name,x.parent,x.mat,x.first]),meta.errors,meta.pageErrors)
})
