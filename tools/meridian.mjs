// Render-only station and stable GPU microbenchmark. All camera geometry is
// created here so no review props or substitute towers appear in gameplay.
import {load,options,withBrowser} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {sigilPath} from '../src/ui/meridian.js';
import path from 'node:path';
const opt=options();
opt.only=opt.only||'materials,env,city,buildings,nature';
opt.trackGpu=true;opt.perf=!opt['no-perf'];opt.warm=1;
opt.params='quality=high&drs=0&'+opt.params;
const out=path.resolve(opt.out==='out/engine/shots'?'out/engine/meridian-demo':opt.out);
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  await ctx.meter.quiet();
  const meta=await load(ctx,opt,'skyline_from_bay');
  const capture=async label=>{
    await page.evaluate(async()=>{const g=window.__GAME__;g.render.composer.reset();for(let i=0;i<64;i++)await g.yieldFrame()});
    await page.screenshot({path:path.join(out,label+'.png')})
  };
  await page.evaluate(sigil=>{
    const g=window.__GAME__,T=g.THREE;
    const station=new T.Group();g.scene.add(station);
    station.position.set(784,58,-230);station.rotation.y=1.34;
    const holo=new T.Group(),jet=new T.Group();
    station.add(holo,jet);
    const metal=(color,roughness=.37,metalness=.78)=>g.render.prepareMaterial(new T.MeshStandardMaterial({color,roughness,metalness}));
    const black=metal(0x28373d),silver=metal(0xcbceca,.24),ceramic=metal(0xddd9cb,.35,.25),gold=metal(0xb58a51);
    const glow=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b),toneMapped:false});
    const sea=glow(.59,3.6,3.2),ion=glow(9.1,3.2,.65);
    const part=(root,geo,mat,x,y,z)=>{
      const o=new T.Mesh(geo,mat);
      o.position.set(x,y,z);root.add(o);
      if(mat.isMeshStandardMaterial){o.receiveShadow=true;o.castShadow=true}
      return o
    };
    const disc=(root,r,h,y,m)=>part(root,new T.CylinderGeometry(r,r,h,96),m,0,y,0);
    const ring=(root,r,width,y,m)=>{const o=part(root,new T.TorusGeometry(r,width,8,112),m,0,y,0);o.rotation.x=Math.PI*.5;return o};
    const fins=(root,n,r,w,h,d,y,m,tilt=0)=>{
      const geo=new T.BoxGeometry(w,h,d);
      for(let i=0;i<n;i++){
        const a=i/n*Math.PI*2;
        const item=part(root,geo,m,Math.sin(a)*r,y,Math.cos(a)*r);
        item.rotation.set(0,a,tilt,'YXZ')
      }
    };
    disc(station,8,.3,-.17,black);disc(station,7.9,.055,-.026,ceramic);
    for(const rad of [1.7,1.82,3.54,3.6,5.8,7.65])ring(station,rad,.015,.004,black);
    fins(station,80,3.85,.017,.009,.23,.003,black);
    for(const side of [-1,1]){
      const geo=new T.BoxGeometry(.024,.035,14);
      for(let j=0;j<3;j++)part(station,geo,j?black:gold,side*(2.18+j*.06),0,0)
    }
    for(const [r,h,y,m] of [[1.45,.16,.08,black],[1.35,.06,.19,silver],[1.28,.14,.28,black],[1.29,.02,.34,gold],[1.18,.15,.415,black],[1.05,.04,.5,silver],[.86,.05,.535,black]])disc(station,r,h,y,m);
    fins(station,52,1.25,.087,.164,.09,.286,silver);
    ring(holo,.73,.016,.56,sea);ring(holo,.43,.03,.56,sea);
    fins(holo,32,.64,.034,.055,.11,.56,sea);
    const light=g.render.lights.acquireDynamic(()=>1);
    if(light){
      light.light.position.copy(station.position);light.light.position.y+=.9;
      light.light.color.set(0x80f5ee);light.light.intensity=4;light.light.distance=4
    }
    const volume=(rgb,opacity,extra={})=>g.render.holo(new T.MeshBasicMaterial({
      color:new T.Color(...rgb),opacity}),{softness:.13,...extra});
    const beam=volume([.48,3.1,2.9],.032),lens=volume([.57,3.1,3.3],.042,{rim:2.3});
    const trace=volume([.47,3.1,2.85],.17),amber=volume([4.,1.66,.31],.65);
    part(holo,new T.CylinderGeometry(1.13,.44,1.69,72,1,true),beam,0,1.38,0);
    part(holo,new T.SphereGeometry(1.10,64,38),lens,0,2.24,0);
    for(let i=0;i<25;i++){
      const a=(i/24-.5)*Math.PI*.94;
      ring(holo,Math.cos(a)*1.103,.0018,2.24+1.103*Math.sin(a),trace)
    }
    for(let i=0;i<4;i++){
      const guide=ring(holo,1.16+i*.065,i===2?.007:.003,2.24,i===2?amber:trace);
      guide.rotation.set(Math.PI/2+.3*i,.5*i,.25)
    }
    // Extrude the team's shared mark, preserving its quadratic and cubic arcs.
    const badge=new T.Group();holo.add(badge);badge.position.y=2.24;badge.rotation.y=.08;
    const coords=sigil.match(/[A-Z]|[-+]?[0-9]*\.?[0-9]+/g);
    let shape,cmd;
    const xx=()=> (+coords.shift()-50)*.019,yy=()=>(50-Number(coords.shift()))*.019;
    const face=volume([.63,3.62,3.21],.51);
    while(coords.length){
      if(/^[A-Z]/.test(coords[0]))cmd=coords.shift();
      if(cmd==='M'){shape=new T.Shape();shape.moveTo(xx(),yy());cmd='L'}
      else if(cmd==='L')shape.lineTo(xx(),yy());
      else if(cmd==='C')shape.bezierCurveTo(xx(),yy(),xx(),yy(),xx(),yy());
      else if(cmd==='Q')shape.quadraticCurveTo(xx(),yy(),xx(),yy());
      else if(cmd==='Z'){
        shape.closePath();
        const geo=new T.ExtrudeGeometry(shape,{depth:.14,bevelThickness:.015,bevelSize:.012,bevelSegments:2,curveSegments:12});
        part(badge,geo,coords.length?face:amber,0,0,-.07);
      }else throw Error('Unrecognized path command')
    }
    disc(jet,.85,.13,.61,black);ring(jet,.72,.06,.697,gold);ring(jet,.57,.095,.714,black);
    // Heat-darkened overlapping liner, cooling channels and fastened collar.
    const lining=metal(0x524c47,.38,.65);
    const sleeve=part(jet,new T.CylinderGeometry(.59,.65,.38,72,1,true),lining,0,.861,0);
    sleeve.material.side=T.DoubleSide;
    fins(jet,42,.65,.09,.38,.082,.864,silver,-.112);
    fins(jet,42,.69,.027,.265,.021,.846,black,-.11);
    ring(jet,.697,.023,.813,black);ring(jet,.715,.01,.793,gold);
    ring(jet,.713,.022,.716,silver);ring(jet,.662,.013,1.053,lining);
    ring(jet,.575,.009,1.037,ion);ring(jet,.718,.008,.778,ion);
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7;
      const bolt=part(jet,new T.CylinderGeometry(.022,.022,.021,6),lining,Math.sin(a)*.799,.681,Math.cos(a)*.799);
      bolt.rotation.y=a
    }
    fins(jet,22,.414,.086,.106,.303,.745,black,.24);
    ring(jet,.345,.043,.77,ion);ring(jet,.515,.023,.81,ion);disc(jet,.19,.14,.82,gold);
    const point=station.position.clone();point.y+=.81;
    const heat=g.render.heat.add({position:point,radius:.57,length:3.7,strength:2.05});
    function look(p,q){
      const m=new T.Matrix4().lookAt(p,q,new T.Vector3(0,1,0));
      g.debug.pose.position.copy(p);g.debug.pose.quaternion.setFromRotationMatrix(m);
    }
    const world=(x,y,z)=>station.localToWorld(new T.Vector3(x,y,z));
    station.updateMatrixWorld(true);
    const flock=g.render.swarms.create({count:20000,position:[696,116,-281],radius:86,size:.82,speed:11,seed:37});
    window.demo={flock,show(k){
      station.visible=k!=='boids';holo.visible=k==='holo';jet.visible=k.startsWith('heat');
      heat.active=k==='heat';flock.visible=!station.visible;
      if(light){
        light.light.color.set(jet.visible?0xffa45d:0x80f5ee);
        light.light.intensity=jet.visible?3.5:2
      }
      if(k==='holo'){
        g.env.setTime(18.92);look(world(-1.26,2.7,4.15),world(0,1.843,0))
      }else if(jet.visible){
        g.env.setTime(16.95);look(world(.59,1.87,3.15),world(0,1.79,0))
      }else{
        g.env.setTime(7.46);look(new T.Vector3(546,139,-221),new T.Vector3(696,118,-281))
      }
    }};
  },sigilPath);
  for(const name of ['holo','heat-off','heat','boids']){
    await page.evaluate(name=>window.demo.show(name),name);
    await capture(name)
  }
  const report={...ctx.settings,...meta,gpu:ctx.gpu};
  await ctx.meter.start();
  const timing=await page.evaluate(async()=>{
    const g=window.__GAME__,r=g.renderer,T=g.THREE,c=g.camera,gl=r.getContext();
    const f=window.demo.flock,ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if(!ext)throw Error('GPU timer unavailable');
    const dest=new T.WebGLRenderTarget(1920,1080,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1920,1080,T.FloatType)});
    const pending=[],times=[];
    let draws=0,triangles=0;
    for(let i=0;i<160;i++){
      await g.yieldFrame();
      while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
        const id=pending.shift();
        if(!gl.getParameter(ext.GPU_DISJOINT_EXT))times.push(gl.getQueryParameter(id,gl.QUERY_RESULT)*1e-6);
        gl.deleteQuery(id)
      }
      if(i>140||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))continue;
      const old=r.getRenderTarget(),counter=r.info.render,dc=counter.calls,tri=counter.triangles;
      const id=gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT,id);
      f.step(1/120);r.setRenderTarget(dest);r.render(f.mesh,c);
      gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(id);
      draws=counter.calls-dc;triangles=counter.triangles-tri;
      r.setRenderTarget(old)
    }
    for(const id of pending)gl.deleteQuery(id);
    dest.dispose();
    const warm=times.splice(0,10);times.sort((a,b)=>a-b);
    return {count:f.count,draws,triangles,samples:times.length,warmup:warm.length,meanMs:times.reduce((s,t)=>s+t,0)/times.length,
      medianMs:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],maxMs:times.at(-1),
      issues:g.errors,mode:g.render.depthMode}
  });
  Object.assign(report,timing,await ctx.meter.end(null,'maintenance swarm'));
  await writeFile(path.join(out,'services.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report).slice(0,1600));
  if(report.errors.length||report.issues.length||report.warnings.length||report.pageErrors.length||
    report.samples<100||report.draws!==2||report.triangles<240000||report.meanMs>.5)process.exitCode=1
})
