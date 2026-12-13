import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {options,withBrowser,load,measure} from './harness.mjs';

const opt=options(),out=path.resolve(opt.out==='out/engine/shots'?'out/engine/bench':opt.out);
opt.trackGpu=true;opt.perf=!opt['no-perf']&&opt.perf!=='0';
const routes=[
  {name:'Seabreeze',lane:[1095,-10]},
  {name:'Beach',from:[1228,9,-120],to:[1200,4,75]},
  {name:'Causeway',lane:[740,-499]},
  {name:'Marina',from:[608,28,52],to:[511,14,-208]},
  {name:'Centro',lane:[211,-190]},
  {name:'Flight 300m',from:[825,300,-1050],to:[825,300,1150],flight:true},
  {name:'Downtown',from:[512,191,-588],to:[208,86,-144]},
  {name:'Docks',from:[622,80,-1370],to:[14,43,-1103]},
  {name:'Las Palmas',lane:[-340,-128]},
  {name:'Midtown',lane:[-104,482]},
  {name:'Route 9',lane:[-697,0]},
  {name:'Coral Gardens',lane:[-1070,356]},
  {name:'Glades',from:[-1068,59,997],to:[-1563,15,1470]},
  {name:'Storm drive',lane:[1095,-10],hour:21.4,weather:'rain'}
];
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  await ctx.meter.quiet();
  const first=await load(ctx,{...opt,warm:1},'beach_drive');
  const report={gpu:ctx.gpu,...ctx.settings,warm:Math.min(2,+opt.warm),width:+opt.w,height:+opt.h,readyMs:first.readyMs,
    errors:first.errors,pageErrors:first.pageErrors,warnings:first.warnings,segments:[]};
  for(const route of routes){
    if(opt.segments&&!opt.segments.split(',').includes(route.name))continue;
    // Use an exact camera rail so driver behaviour and a blocked lane cannot
    // invalidate comparisons between runs. Drive segments follow surveyed lanes.
    const info=await page.evaluate(({route,seconds})=>{
      const g=window.__GAME__,{THREE:T,camera,debug:d}=g;
      d.stopRail?.();d.fixed=true;
      g.env?.setTime?.(g.params.has('time')?g.params.time:route.hour??17.8);
      g.env?.setWeather?.(g.params.has('weather')?g.params.weather:route.weather??'clear',0);
      const lane=route.lane&&g.city?.roads.nearestLane(...route.lane).lane;
      if(route.lane&&!lane)throw new Error('Drive segments require the city module');
      const points=lane?lane.points:[route.from,route.to];
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal');
      const length=path.getLength(),speed=route.flight?80:lane?Math.min(lane.speedLimit,length*.8/seconds):length/seconds;
      const travel=speed*seconds/length,start=lane?(.97-travel)*.5:0;
      const pos=new T.Vector3(),dir=new T.Vector3(),aim=new T.Vector3();
      let epoch=Infinity;
      function draw(){
        const t=Math.max(0,Math.min(1,(performance.now()-epoch)/(seconds*1000)));
        const f=route.flight?(1-Math.abs((t*travel%2)-1)):start+t*travel;
        path.getPointAt(f,pos);path.getTangentAt(f,dir);
        if(lane)pos.y+=1.48;
        aim.copy(pos).addScaledVector(dir,lane?25:140);
        aim.y-=lane?.6:Math.min(15,pos.y*.37);
        if(route.flight)aim.set(110,128,pos.z*.7+145);
        d.pose.position.copy(pos);camera.position.copy(pos);camera.lookAt(aim);
        d.pose.quaternion.copy(camera.quaternion);
      }
      d.startRail=()=>epoch=performance.now();d.stopRail=g.onBeforeRender(draw);
      draw();g.render.composer.reset();
      return {lane:lane?.id,mode:route.flight?'flight':lane?'drive':'fly',speed,metres:Math.round(travel*length)}
    },{route,seconds:+opt.seconds});
    await page.waitForTimeout(1000*Math.min(+opt.warm,2));
    await ctx.meter.start();
    await page.evaluate(()=>window.__GAME__.debug.startRail());
    const result=await measure(page,opt.seconds);
    const row={segment:route.name,...info,...result,...await ctx.meter.end(report,route.name,result.stalls)};
    if(route.flight){
      row.stream=await page.evaluate(()=>window.__GAME__.lod.streamStats);
      row.png=path.join(out,'flight_300m.png');
      await page.screenshot({path:row.png})
    }
    report.segments.push(row);
    console.error(row.segment,row.fps,'fps, 1% low',row.low1,row.calls,'calls',row.triangles,'triangles');
    if(row.issues.length||first.errors.length||first.pageErrors.length)process.exitCode=1;
    await writeFile(path.join(out,'bench.json'),JSON.stringify(report,null,2))
  }
  console.log(JSON.stringify(report,null,2))
})
