import {attachCapture,saveCapture} from './cook.mjs';
import {load,options,withBrowser} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const opt=options();
Object.assign(opt,{perf:true,trackGpu:true,warm:.1,params:'quality=high&drs=0&'+opt.params});
const out=path.resolve(opt.out);
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  if(opt.cook){await attachCapture(page);opt.params+='&cook=1'}
  await ctx.meter.start();
  const data=await load(ctx,opt,'rain_street_night');
  const report={...data,...ctx.settings,...await ctx.meter.end(null,'boot'),views:[]};
  report.uploads=await page.evaluate(()=>__GAME__.render.uploads.stats);
  const publish=()=>writeFile(path.join(out,'boot.json'),JSON.stringify(report,null,2));
  await publish();console.log('first',data.boot?.interactiveMs,'ready',data.readyMs);
  if(opt.cook)await saveCapture(ctx,path.resolve(opt.cook),data);
  if(opt.bootOnly)return;
  for(const shot of ['rain_street_night','terraces_street','android_closeup']){
    const result=await page.evaluate(async({shot,frames})=>{
      const g=__GAME__,r=g.renderer,gl=r.getContext(),T=g.THREE;
      if(shot!==g.params.shot){
        const c=g.camera,s=g.debug.shots.get(shot);
        g.params.shot=shot;g.env.setTime(s.time??17.8);g.env.setWeather(s.weather||'clear',0);
        await s.setup?.(g);c.position.fromArray(s.pos);c.lookAt(...s.target);c.updateMatrixWorld();
        g.debug.pose.position.copy(c.position);g.debug.pose.quaternion.copy(c.quaternion);g.render.composer.reset()
      }
      const writes=[],byFrame={},index=new WeakMap();
      const map=()=>g.scene.traverse(o=>{
        const geo=o.geometry;
        if(!geo)return;
        for(const [name,attr] of Object.entries({...geo.attributes,index:geo.index,transform:o.instanceMatrix,colorInstance:o.instanceColor})){
          const a=attr?.isInterleavedBufferAttribute?attr.data:attr;
          if(a?.array)index.set(a.array.buffer,[o.name,o.parent?.name,o.material?.name,geo.name,name,a.usage].join('/'))
        }
      });
      map();
      const old={bufferData:gl.bufferData,bufferSubData:gl.bufferSubData};
      let peak=0;
      for(const key of Object.keys(old))gl[key]=function(){
        const a=arguments[key==='bufferData'?1:2],size=a?.BYTES_PER_ELEMENT||1;
        const n=arguments[4]?size*arguments[4]:(a?.byteLength||0)-(arguments[3]||0)*size;
        const frame=__STATS__.frames;
        byFrame[frame]=(byFrame[frame]||0)+n;
        if(n>65536&&a?.buffer){
          if(n>350000&&!index.has(a.buffer))map();
          writes.push({frame,n,key,owner:index.get(a.buffer),stack:n>350000&&!index.has(a.buffer)?new Error().stack:null})
        }
        peak=Math.max(peak,byFrame[frame]);
        return old[key].apply(this,arguments)
      };
      try{for(let i=0;i<frames;i++)await g.yieldFrame()}finally{Object.assign(gl,old)}
      const biggest=Object.entries(byFrame).sort((a,b)=>b[1]-a[1]).slice(0,6);
      return {shot,peak,biggest,over2MiB:Object.values(byFrame).filter(n=>n>2097152).length,
        transfers:writes.filter(x=>x.n>350000||biggest.some(([f])=>+f===x.frame)).sort((a,b)=>b.n-a.n).slice(0,60),
        issues:g.errors,uploads:g.render.uploads.stats,badBounds:g.debug.badBounds}
    },{shot,frames:+opt.frames||720});
    console.log(shot,result.peak,result.over2MiB,result.transfers[0]?.owner);
    report.views.push(result);await publish()
  }
})

