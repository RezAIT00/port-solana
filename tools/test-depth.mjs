import {load,withBrowser,options} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const opt={...options(),warm:.1,only:'none',w:480,h:270};
const out=path.resolve(opt.out==='out/engine/shots'?'out/engine/depth':opt.out);
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const meta=await load(ctx,opt,'core_approach');
  const data=await ctx.page.evaluate(()=>{
    const g=window.__GAME__,T=g.THREE,r=g.renderer,camera=g.camera.clone();
    camera.position.set(0,0,0);camera.quaternion.identity();camera.updateMatrixWorld();
    const rt=new T.WebGLRenderTarget(32,32,{depthTexture:new T.DepthTexture(32,32,g.render.composer.rawDepth.type)});
    const scene=new T.Scene(),geo=new T.PlaneGeometry(1,1);
    const face=color=>new T.Mesh(geo,new T.MeshBasicMaterial({color,toneMapped:false,depthFunc:T.LessEqualDepth}));
    const front=face(0x00ff00),back=face(0xff0000),pixel=new Uint8Array(4);
    scene.add(front,back);
    const tests=[];
    for(const d of [.1,.25,1,10,100,300,1500,3200,6000,12000,20000]){
      const gap=Math.min(.01,Math.max(.00001,d*.000001));
      let passed=0;
      for(const order of [-1,1]){
        front.renderOrder=order;back.renderOrder=-order;
        front.position.z=-d;back.position.z=-(d+gap);
        front.scale.setScalar(d);back.scale.setScalar(d);
        r.setRenderTarget(rt);r.render(scene,camera);
        r.readRenderTargetPixels(rt,16,16,1,1,pixel);
        if(pixel[1]===255&&!pixel[0])passed++
      }
      tests.push({metres:d,gapMM:+(gap*1000).toFixed(4),passed})
    }
    r.setRenderTarget(null);rt.dispose();geo.dispose();front.material.dispose();back.material.dispose();
    return {mode:g.render.depthMode,float:g.render.composer.rawDepth.type===T.FloatType,
      near:camera.near,far:camera.far,tests,issues:g.errors}
  });
  const result={...ctx.settings,...meta,gpu:ctx.gpu,...data};
  await writeFile(path.join(out,'depth.json'),JSON.stringify(result,null,2));
  console.log(result);
  if(data.tests.some(t=>t.passed!==2)||data.mode!=='reversed'||!data.float||
    data.issues.length||meta.errors.length||meta.warnings.length||meta.pageErrors.length)process.exitCode=1
})
