import {options,withBrowser,watchModules} from './harness.mjs';
import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const opt=options(),dir=path.resolve(process.argv.includes('--out')?opt.out:'out/engine/lens');
await mkdir(dir,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  const report={...ctx.settings,errors:[],warnings:[],frames:[]};
  watchModules(page,report.errors);
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());if(m.type()==='warning')report.warnings.push(m.text())});
  page.on('pageerror',e=>report.errors.push(e.stack));
  async function start(shot){
    const params=new URLSearchParams({bench:1,quality:'high',drs:0,scale:1,time:17.63,shot,nohud:1,reel:1,dt:1/60});
    await page.goto(ctx.url+'?'+params);
    await page.waitForFunction(()=>window.__REEL__||window.__FATAL__,null,{timeout:120000});
    await page.evaluate(()=>{
      if(window.__FATAL__)throw Error(window.__FATAL__);
      const g=window.__GAME__,T=g.THREE;
      const step=window.__REEL__.step,pose=g.debug.pose;
      const target=new T.Vector3(),matrix=new T.Matrix4();
      function aim(x,y,z,tx,ty,tz){
        pose.position.set(x,y,z);target.set(tx,ty,tz);
        pose.quaternion.setFromRotationMatrix(matrix.lookAt(pose.position,target,g.camera.up))
      }
      const portrait=g.params.shot==='android_closeup';
      const focus=portrait?pose.position.distanceTo(target.fromArray(g.debug.shots.get('android_closeup').target))-.076:0;
      let lead;
      if(!portrait){
        lead=g.vehicles.spawn('skimmer',{position:[686,93,-208],airborne:true,heading:Math.PI/2,
          speed:80,seed:38,color:0xf04b1c});
        g.camera.fov=40;g.camera.updateProjectionMatrix();
        lead.parked=true;lead.speed=80;
      }
      window.expose=({enabled,taa,offset})=>{
        const lens=g.render.reel;
        lens.enabled=enabled;lens.shutter=portrait?0:.7;lens.focus=focus;lens.aperture=portrait?.91:0;
        g.params.taa=taa?'1':'0';
        g.render.composer.reset();
        const t0=g.uniforms.uTime.value;
        const steps=32;
        for(let i=0;i<steps;i++){
          if(lead){
            const t=(i-steps+1+offset)/60;
            lead.position.set(686+80*t,93,-208);
            lead.object.position.copy(lead.position);lead.object.rotation.y=Math.PI/2;lead.object.updateMatrix();
            aim(678+63*t,95,-199,686+63*t,93,-208)
          }
          step()
        }
        return {png:g.renderer.domElement.toDataURL('image/png').split(',')[1],
          enabled,taa,offset,steps,dt:g.uniforms.uTime.value-t0,shutter:lens.shutter,focus:lens.focus,
          aperture:lens.aperture,position:lead?.position.toArray(),issues:g.errors,badBounds:g.debug.badBounds,
          live:g.modules.map(m=>m.name)}
      }
    })
  }
  async function take(name,enabled,taa=true,offset=0){
    const {png,...row}=await page.evaluate(opts=>window.expose(opts),{enabled,taa,offset});
    await writeFile(path.join(dir,name+'.png'),Buffer.from(png,'base64'));
    report.frames.push({name,...row});console.log(name,row.focus,row.position,row.issues.length);
    await writeFile(path.join(dir,'reel.json'),JSON.stringify(report,null,2));
    assert.ok(Math.abs(row.dt-row.steps/60)<1e-6);
    assert.equal(row.live.length,10);assert.equal(row.issues.length,0)
  }
  await start('android_closeup');await take('portrait-off',false);await take('portrait-on',true);
  await start('sky_lanes_dusk');await take('flight-smaa',false,false);await take('flight-off',false);
  await take('flight-on',true);await take('flight-next',false,true,1);
  assert.deepEqual(report.errors,[])
})
