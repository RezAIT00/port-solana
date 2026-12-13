// Physical 60 s Seabreeze test using gameplay's stream-priority route,
// control gains, warmup, reserved north-to-south lane and signal overrides.
import {load,options,withBrowser,summarize} from './harness.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
if(import.meta.main){
  const opt=options();
  opt.warm=10;opt.trackGpu=true;opt.perf=!opt['no-perf']&&opt.perf!=='0';
  const params=new URLSearchParams(opt.params);
  params.set('quality','high');params.set('drs','0');opt.params=params.toString();
  if(opt.out==='out/engine/shots')opt.out='out/engine/drive';
  const seconds=process.argv.includes('--seconds')?+opt.seconds:60;
  await withBrowser(opt,ctx=>runDrive(ctx,opt,seconds))
}
export async function runDrive(ctx,settings,seconds=60){
  const opt={...settings,warm:10},out=opt.out;
  await mkdir(out,{recursive:true});
  if(!opt['check-ready'])await ctx.meter.quiet();
  const {page}=ctx,report=await load(ctx,opt,'beach_drive');
  if(opt['check-ready'])await ctx.meter.quiet();
  // Align the host samples with the actual 60 s interval. Starting before
  // takeoff used to shift every stall on the host timeline by 5.2 s.
  const startBinding=await page.exposeFunction('__driveStart',()=>ctx.meter.start());
  let gpuStatus;
  // Close the GPU window before transporting thousands of samples over CDP.
  const endBinding=await page.exposeFunction('__driveEnd',async()=>{
    gpuStatus=await ctx.meter.end(null,'seabreeze_60s')
  });
  const gapBinding=opt.align?await page.exposeFunction('__driveGap',()=>ctx.meter.waitForGap(70)):null;
  const {samples,metrics,live,issues,heapMiB,...drive}=await page.evaluate(async({seconds,priority,takeoff})=>{
    const g=window.__GAME__,a=g.gameplay,T=g.THREE;
    const route=[...a.traffic.network.lanes.values()].filter(l=>l.edge.kind==='beach_drive'&&l.lane.dir===1)
      .sort((a,b)=>a.first.z-b.first.z);
    const points=[];
    const edges=new Set(),nodes=new Set();
    for(const l of route){
      l.reserved=true;edges.add(l.edge.id);nodes.add(l.start.id);nodes.add(l.end.id);
      for(const p of l.verts)points.push(p);
    }
    if(priority){
      // Reserve merges as well as initial spawns. A green signal alone
      // still permits opposing left turns and active lane changes.
      for(const l of a.traffic.network.lanes.values()){
        l.sides=l.sides.filter(n=>!n.reserved);
        l.next=l.next.filter(n=>!n.reserved&&(!edges.has(l.edge.id)||edges.has(n.edge.id)));
      }
      for(const car of [...a.traffic.cars])if(car.line.reserved||car.next?.reserved||
        (edges.has(car.line.edge.id)&&!edges.has(car.next?.edge.id)))a.traffic.remove(car);
      const signals=g.city.roads.signalState;
      const turns=g.city.roads.turnSignal;
      g.city.roads.turnSignal=(n,e)=>nodes.has(n)?'red':turns?.(n,e);
      g.city.roads.signalState=(n,e)=>nodes.has(n)?edges.has(e)?'green':'red':signals(n,e);
    }
    g.env?.setTime?.(17.8);
    function pt(z){
      let i=1;while(i<points.length-1&&points[i].z<z)i++;
      const p=points[i-1],q=points[i];return p.x+(q.x-p.x)*(z-p.z)/(q.z-p.z);
    }
    const start=-850,heading=Math.atan2(pt(start+8)-pt(start),8);
    const v=g.vehicles.spawn('sports',{position:[pt(start),1.8,start],heading});
    g.player.enterVehicle(v,true);v.playerControlled=false;
    // The skimmer shares the old route in plan view. Large freight pods
    // overhang the reserved surface lane. Fly above their roofs, keeping
    // all of the original traffic, collisions, gains and route controls.
    if(v.flight&&takeoff>0)v.flight.takeoff(takeoff);
    const eye=new T.Vector3(),target=new T.Vector3(),up=new T.Vector3(0,1,0),matrix=new T.Matrix4();
    let started=false,elapsed=0,offsetMax=0,speedMin=1e3,speedMax=0,distance=0,crashes=0;
    const intervals=[],stats=a.stream.stats;
    const pos=v.position;
    const collisions=[];
    g.events.on('vehicle:collision',e=>{if(e.vehicle===v){
      crashes++;collisions.push({t:elapsed,z:pos.z,other:e.other?.type||e.other?.name,impulse:e.impulse});
    }});
    a.script=dt=>{
      const fx=Math.sin(v.heading),fz=Math.cos(v.heading);
      const error=pt(pos.z+9)-pos.x,dh=Math.atan2(error,9)-v.heading;
      v.controls.steer=T.MathUtils.clamp(dh*1.61,-1,1);
      v.controls.throttle=T.MathUtils.clamp((23.3-v.speed)*.58,0,1);
      v.controls.brake=T.MathUtils.clamp((v.speed-23.3)*.33,0,1);
      eye.set(pos.x-fx*7.2,pos.y+2.35,pos.z-fz*7.2);
      target.set(pos.x+fx*10,pos.y+.72,pos.z+fz*10);
      g.debug.pose.position.copy(eye);g.debug.pose.quaternion.setFromRotationMatrix(matrix.lookAt(eye,target,up));
      if(started){
        elapsed+=dt;distance+=v.speed*dt;
        speedMin=Math.min(speedMin,v.speed*3.6);speedMax=Math.max(speedMax,v.speed*3.6);
        offsetMax=Math.max(offsetMax,Math.abs(pt(pos.z)-pos.x));
        if(intervals.length*5<=elapsed)intervals.push({time:elapsed,z:pos.z,kmh:v.speed*3.6,traffic:a.traffic.cars.length,
          parked:a.traffic.parked.length,near:a.peds.people.length,far:a.peds.far.length,seated:a.peds.seated,...stats});
      }
    };
    await new Promise(r=>setTimeout(r,5200));
    let alignment=null;
    if(window.__driveGap){
      // Optional hold at the end of the rolling warm-up. This precedes
      // the timing interval and the 60 s route remains uninterrupted.
      const state=g.state,before=pos.clone();
      g.state='paused';
      try{alignment=await window.__driveGap()}finally{g.state=state}
      alignment.holdDistance=before.distanceTo(pos);
      await g.yieldFrame()
    }
    await window.__driveStart();
    const from=pos.clone();
    started=true;
    const t=performance.now();g.profiler.startSample();
    await new Promise(r=>setTimeout(r,seconds*1000));
    const duration=(performance.now()-t)*.001;
    const samples=g.profiler.stopSample();
    await window.__driveEnd();

    Object.assign(window.__STATS__,{meter:g.render.meter?.stats,uploads:g.render.uploads?.stats,badBounds:g.debug.badBounds});
    return {alignment,mode:v.flight?'physical skimmer on reserved Seabreeze lane':'physical sports car on reserved Seabreeze lane',takeoff:v.flight?takeoff:0,priority,duration,elapsed,distance,
      from:from.toArray(),to:pos.toArray(),kmh:distance*3.6/duration,displacementKmh:(pos.z-from.z)*3.6/duration,
      speedMin,speedMax,offsetMax,crashes,collisions,intervals,reuse:stats,samples,metrics:window.__STATS__,
      heapMiB:Math.round(performance.memory?.usedJSHeapSize/1048576),live:g.modules.map(m=>m.name),issues:g.errors}
  },{seconds,priority:true,takeoff:opt.ground?0:+(opt.takeoff??10)});
  const stats=summarize(samples,metrics,live,issues,heapMiB);
  ctx.meter.annotate(stats.stalls);
  await startBinding.dispose();await endBinding.dispose();await gapBinding?.dispose();
  const png=path.resolve(out,'drive.png');
  await page.screenshot({path:png});
  const result={...ctx.settings,warm:opt.warm,seconds,...report,shot:'seabreeze_60s',gpu:ctx.gpu,width:+opt.w,height:+opt.h,
    ...drive,...stats,...gpuStatus,png,driveGate:gpuStatus.perfLocked&&gpuStatus.contended===false&&seconds===60&&drive.duration>=59.95&&drive.distance>=1250&&drive.displacementKmh>=75&&drive.crashes===0&&
      stats.frameGate&&stats.scale===1&&stats.calls<=2500&&stats.triangles<=8e6&&+opt.w===1920&&+opt.h===1080&&
      !(issues.length||report.errors.length||report.pageErrors.length)};
  await writeFile(path.join(out,'drive.json'),JSON.stringify(result,null,2));
  console.log({kmh:drive.kmh,distance:drive.distance,fps:stats.fps,low1:stats.low1,crashes:drive.crashes,
    stalls:stats.stalls.length,errors:[...issues,...report.errors,...report.pageErrors]});
  if(issues.length||report.errors.length||report.pageErrors.length)process.exitCode=1;
  return result
}
