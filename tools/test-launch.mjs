// Timed live port event. No camera readback or forced ship/light state
// between ignition and the end of the steam sample. First-use costs count.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {options,load,withBrowser,summarize} from './harness.mjs';

export async function launchProfile(ctx,opt){
  const {page,meter}=ctx;
  const shot='orbital_port_launch',seconds=+opt.duration||17;
  const meta=await load(ctx,{...opt,warm:0},shot);
  await meter.start();
  const raw=await page.evaluate(async seconds=>{
    const game=__GAME__,life=game.gameplay.life,unit=life.launcher,site=life.feature;
    if(!unit||!site||site.kind!=='launch')throw Error('No live orbital port event');
    const lights=game.scene.children.filter(o=>o.isPointLight);
    const added=({child})=>{if(child.isPointLight&&!lights.includes(child))lights.push(child)};
    game.scene.addEventListener('childadded',added);
    const make=()=>({frames:0,peakLight:0,lightsActive:0,steamActive:0,jetFrames:0,peakPlumeKey:0,plumeKeyFrames:0,
      calls:0,gameCalls:0,gameTriangles:0,triangles:0,steamInstances:0});
    const split={ignition:make(),climb:make(),trail:make()},index=[];
    const from=unit.age.value,start=performance.now();
    game.profiler.startSample();
    while(performance.now()-start<seconds*1000){
      await game.yieldFrame();
      const stats=__STATS__,d=stats.draws.gameplay,age=unit.age.value;
      const key=age<2?'ignition':age<7?'climb':'trail',row=split[key];index.push(key);row.frames++;
      row.calls=Math.max(row.calls,stats.calls);row.triangles=Math.max(row.triangles,stats.triangles);
      row.gameCalls=Math.max(row.gameCalls,d.calls+d.shadowCalls);
      row.gameTriangles=Math.max(row.gameTriangles,d.triangles+d.shadowTriangles);
      if(unit.key?.w>0){row.plumeKeyFrames++;row.peakPlumeKey=Math.max(row.peakPlumeKey,unit.key.w)}
      let intensity=0;
      for(const l of lights)if(l.visible&&l.position.distanceToSquared(unit.ship.position)<140*140)
        intensity=Math.max(intensity,l.intensity);
      row.peakLight=Math.max(row.peakLight,intensity);if(intensity>0)row.lightsActive++;
      if(unit.jets?.visible)row.jetFrames++;
      if(unit.wake?.visible){
        row.steamActive++;
        row.steamInstances=Math.max(row.steamInstances,unit.wake.geometry?.instanceCount||unit.wake.count||0)
      }
    }
    const samples=game.profiler.stopSample();
    game.scene.removeEventListener('childadded',added);
    for(const [name,row] of Object.entries(split)){
      const subset=samples.filter((s,i)=>index[i]===name);
      const values=subset.map(s=>s.ms).sort((a,b)=>a-b);
      row.p99Ms=values[Math.ceil(values.length*.99)-1];
      row.maxMs=values.at(-1);
      row.programLinks=subset.reduce((n,s)=>n+s.links,0);
      row.gpuPeakMs=Math.max(0,...subset.map(s=>s.gpuElapsed||0));
      row.p99RenderMs=subset.map(s=>s.render).sort((a,b)=>a-b)[Math.ceil(subset.length*.99)-1];
    }
    return {samples,split,from,hold:unit.hold??.78,to:unit.age.value,shipRise:unit.ship.position.y-site.y,
      stats:__STATS__,live:game.modules.map(m=>m.name),issues:game.errors}
  },seconds);
  const gpu=await meter.end(null,shot);
  const stats=summarize(raw.samples,raw.stats,raw.live,raw.issues);
  meter.annotate(stats.stalls);
  const {split,from,to,hold,shipRise}=raw;
  return {...meta,...stats,...gpu,seconds,split,from,to,hold,shipRise}
}
if(import.meta.main){
  const opt=options();
  Object.assign(opt,{perf:true,trackGpu:true,warm:0,params:'quality=high&drs=0'});
  await mkdir(opt.out,{recursive:true});
  await withBrowser(opt,async ctx=>{
    const builds=opt.before?[['before',opt.before],['after',opt.file]]:[['after',opt.file]];
    for(const [label,file] of builds){
      if(label==='after'&&opt.before){
        await ctx.page.context().close();
        ctx.page=await ctx.browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
      }
      const abs=path.resolve(file);
      const sha256=createHash('sha256').update(await readFile(abs)).digest('hex');
      ctx.url=pathToFileURL(abs).href;
      const r=await launchProfile(ctx,opt);
      await writeFile(path.join(opt.out,label+'.json'),JSON.stringify({sha256,...r},null,2));
      console.log(label,sha256,r.contended,r.p99Ms,r.split);
      if(r.errors.length||r.pageErrors.length||r.issues.length||r.shipRise<25||!r.split.climb.frames||
        r.p99Ms>=20||r.over50||r.contended!==false||Object.values(r.split).some(x=>x.calls>2500||x.gameCalls>150))
        process.exitCode=1
    }
  })
}
