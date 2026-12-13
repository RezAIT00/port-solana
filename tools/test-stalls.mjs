// Exercise the optional metrics overlay and JSON emission with a known delay.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {options,withBrowser,load,measure} from './harness.mjs';
const opt={...options(),only:'env',w:1080,h:720,warm:.3,params:'perf=1&drs=0'};
const folder='out/engine/diagnostics';
await mkdir(folder,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  const meta=await load(ctx,opt,'night_neon');
  await page.evaluate(()=>{
    const g=window.__GAME__,T=g.THREE;
    let frames=0;
    g.modules.push({name:'probe',mod:{update(){
      if(!g.profiler.probeArmed||++frames!==4)return;
      const t=performance.now(),tex=new T.DataTexture(new Uint8Array(64).fill(255),4,4);
      tex.needsUpdate=true;
      const m=new T.MeshBasicMaterial({map:tex});
      m.customProgramCacheKey=()=>'probe material';
      const o=new T.Mesh(new T.BoxGeometry(),m);
      o.frustumCulled=false;g.scene.add(o);
      while(performance.now()-t<36){}
    }}});
    const sample=g.profiler.startSample;
    g.profiler.startSample=()=>{sample();g.profiler.probeArmed=true}
  });
  const report=await measure(page,1);
  await writeFile(path.join(folder,'probe.json'),JSON.stringify({...meta,...report},null,2));
  assert.deepEqual(meta.errors,[]);assert.deepEqual(meta.pageErrors,[]);
  const stall=report.stalls.find(s=>s.updates.probe>=35);
  assert.ok(stall,'Missing measured update delay');
  assert.ok(stall.programCompiles&&stall.textureUploads&&stall.geometryUploads&&stall.geometryBytes);
  assert.ok(stall.heapMiB>0&&stall.gcHint);
  assert.ok((await page.locator('#metrics').innerText()).includes('Stalls >25ms'));
  await page.screenshot({path:folder+'/overlay.png'});
  console.log(stall)
})
