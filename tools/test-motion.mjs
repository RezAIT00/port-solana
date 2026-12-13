// Compare identical poses and shutter intervals, with camera-only history and
// with per-object motion. This is a deterministic picture test, never a timer.
import {options,withBrowser,watchModules} from './harness.mjs';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const opt=options(),out=path.resolve(opt.out);
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx,report={...ctx.settings,errors:[],warnings:[],frames:[]};
  watchModules(page,report.errors);
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());if(m.type()==='warning')report.warnings.push(m.text())});
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(ctx.url+'?bench=1&reel=1&dt=0.016666666666666666&shot=sky_lanes_dusk&quality=high&scale=1&drs=0&nohud=1&time=17.8&weather=clear');
  await page.waitForFunction(()=>window.__REEL__||window.__FATAL__,null,{timeout:160000});
  await page.evaluate(()=>{
    if(window.__FATAL__)throw Error(__FATAL__);
    const g=__GAME__,pass=g.vehicles.flyby(),step=__REEL__.step,T=g.THREE;
    const eye=new T.Vector3(),end=new T.Vector3(),direction=new T.Vector3();
    const v=pass.vehicle;
    for(let i=0;i<20;i++){pass.sample(.03);step()}
    window.take=({vectors,speed,shot,shutter})=>{
      const dt=1/60,last=shot/96;
      g.params.vectors=vectors?'1':'0';
      g.render.composer.reset();
      pass.sample(last);
      end.copy(v.position);
      direction.copy(v.velocity).normalize();
      let previous=null,actual=0;
      for(let i=0;i<24;i++){
        const t=(i-23)*dt;
        pass.sample(last+t/pass.duration);
        if(speed){
          v.position.copy(end).addScaledVector(direction,t*speed);
          v.velocity.copy(direction).multiplyScalar(speed);
          v.speed=speed;
          v.object.updateMatrix();
          eye.copy(v.position);eye.y+=.72;
          g.camera.lookAt(eye);g.camera.updateMatrixWorld();
          g.debug.pose.quaternion.copy(g.camera.quaternion)
        }
        if(previous)actual=previous.distanceTo(v.position)/dt;
        previous=v.position.clone();
        g.render.reel.shutter=shutter;
        step()
      }
      return {png:g.renderer.domElement.toDataURL('image/png').split(',')[1],
        mps:actual,active:g.render.motion.stats.active,hero:v.position.toArray(),
        state:g.state,live:g.modules.map(m=>m.name),issues:g.errors,badBounds:g.debug.badBounds}
    }
  });
  for(const [key,speed,shot,shutter] of [['hero',0,44,0],['speed80',80,47,0],['shutter80',80,47,.422],['wing',0,62,.422]]){
    let last;
    for(const vectors of [false,true]){
      const opts={speed,shot,shutter,vectors};
      const {png,...frame}=await page.evaluate(opts=>take(opts),opts);
      const name=key+(vectors?'-after':'-before');
      await writeFile(path.join(out,name+'.png'),Buffer.from(png,'base64'));
      report.frames.push({name,...opts,...frame});
      await writeFile(path.join(out,'motion.json'),JSON.stringify(report,null,2));
      console.log(name,frame.mps,frame.active);
      assert.equal(frame.live.length,10);assert.equal(frame.issues.length,0);
      if(vectors){assert.ok(frame.active>=1);assert.deepEqual(frame.hero,last)}
      last=frame.hero
    }
  }
  assert.deepEqual(report.errors,[])
})
