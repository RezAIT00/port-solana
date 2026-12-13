// The capture runs in the verified frozen tab, never in a surrogate scene.
// Keys use seconds, east/up/south metres, yaw from south, elevation, vertical
// field of view and local bank, all in degrees. Nonuniform cubic Hermite
// interpolation preserves C1 velocity, including on the FPV pull-out.
export async function capture({c,endpoint,master}){
  const g=__GAME__,T=g.THREE,V=T.Vector3,cam=g.camera,pose=g.debug.pose;
  const lens=g.render.reel,rad=Math.PI/180;
  const life=g.gameplay.life,train=g.vehicles.trains[0],events=[];
  g.time.paused=true;g.debug.fixed=true;g.render.attention=null;
  if(c.mark){
    const shot=g.debug.shots.get(c.mark);
    if(!shot?.setup)throw Error('No setup '+c.mark);
    if(c.mark==='life_launch')for(const [site] of life.active)if(site.kind==='launch')life.release(site);
    await shot.setup(g);
  }
  g.env.setTime(c.hour);
  const weather=c.weather||'clear';
  if(weather!==g.env.weather)g.env.setWeather(weather,0);
  const fresh=[],airways=g.city.airways;
  if(c.traffic){
    const fleet=['skimmer','cruiser','interceptor','air_taxi','family_pod','skimmer','air_bus','cruiser','medevac'];
    for(const e of airways.edges){
      if(e.kind!=='corridor'||e.length<56||Math.abs(e.points[0][2]+500)>2||Math.abs(e.points.at(-1)[2]+500)>2||e.points[0][0]<c.traffic[0]||e.points[0][0]>c.traffic[1])continue;
      for(let i=0,d=9+e.id%15;d<e.length-5;i++,d+=c.traffic[2]){
        const {point,direction}=airways.pointAt(e,d/e.length),speed=e.speed*(.79+(e.id%10)*.017);
        const v=g.vehicles.spawn(fleet[(e.id+i*17)%fleet.length],{position:point,airborne:true,speed,heading:Math.atan2(direction[0],direction[2]),seed:e.id*100+i});
        v.flight.follow(e,d,speed);v.lights.head=true;fresh.push(v);
      }
    }
  }
  if(c.rail){train.resume();train.distance=c.rail;train.direction=1;train.speed=train.line.speed||73;train.update(0)}
  const raw=g.renderer.domElement;
  if(raw.width!==1920||raw.height!==1080)throw Error('Canvas changed');
  const plate=document.createElement('canvas');
  plate.width=master?1920:c.width||704;plate.height=plate.width*9/16;
  const ctx=plate.getContext('2d',{alpha:false});
  let title;
  if(c.end){
    const {logo}=await import('/src/ui/graphics.js');
    const artwork=logo.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" color="#f8f9f2" ').replace('width="668" height="156"','width="2672" height="624"');
    title=new Image();title.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(artwork);await title.decode();
  }
  const pending=[],rows=[];
  async function write(n,t){
    ctx.drawImage(raw,0,0,plate.width,plate.height);
    if(title&&t>=c.end){
      const clamp=t=>Math.max(0,Math.min(1,t)),a=clamp((t-c.end)/.64),b=a*a*(3-2*a);
      ctx.save();ctx.scale(plate.width/1920,plate.width/1920);
      const d=ctx.createLinearGradient(0,0,0,1080);
      d.addColorStop(0,'#00101c');d.addColorStop(.67,'#04131f');d.addColorStop(1,'#03111b');
      ctx.globalAlpha=b*.77;ctx.fillStyle=d;ctx.fillRect(0,0,1920,1080);
      const w=966+24*(t-c.end)/3;ctx.globalAlpha=b;
      ctx.drawImage(title,960-w/2,539-w*78/668,w,w*156/668);
      ctx.restore();
    }
    const blob=await new Promise(ok=>plate.toBlob(ok,'image/jpeg',master?.976:.913));
    const res=await fetch(endpoint+n,{method:'POST',headers:{'Content-Type':'text/plain'},body:await blob.arrayBuffer()});
    if(!res.ok)throw Error('Frame '+n+' write failed');
  }
  const keys=c.keys;
  for(let i=1;i<keys.length;i++)if(keys[i][0]<=keys[i-1][0]||keys[i].length!==keys[i-1].length)throw Error('Invalid path '+c.id+' at '+i);
  function sample(t){
    if(t<=0)return keys[0].slice(1);
    if(t>=keys.at(-1)[0])return keys.at(-1).slice(1);
    let i=0;while(keys[i+1][0]<t)i++;
    const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=(t-a[0])/h;
    function tangent(j,k){
      if(!j)return c.restStart?0:(keys[1][k]-keys[0][k])/keys[1][0];
      if(j===keys.length-1)return c.restEnd?0:(keys[j][k]-keys[j-1][k])/(keys[j][0]-keys[j-1][0]);
      const p=keys[j-1],q=keys[j],r=keys[j+1];
      const left=(q[k]-p[k])/(q[0]-p[0]),right=(r[k]-q[k])/(r[0]-q[0]);
      return left*right<=0?0:2*left*right/(left+right);
    }
    return a.slice(1).map((v,j)=>v+(b[j+1]-v)*u*u*(3-2*u)+h*u*(1-u)*((1-u)*tangent(i,j+1)-u*tangent(i+1,j+1)));
  }
  const pos=new V(),target=new V(),dir=new V(),up=new V(0,1,0),mat=new T.Matrix4();
  function camera(t){
    const [x,y,z,h,e,fov,roll=0,focus=0,iris=0]=sample(t);
    if(!Number.isFinite(x+y+z+h+e+fov+roll))throw Error('Invalid pose');
    pos.set(x,y,z);
    if(c.rail){
      const lead=train.cars[0];
      pos.applyQuaternion(lead.quaternion).add(lead.position);
      dir.set(Math.sin(h*rad)*Math.cos(e*rad),Math.sin(e*rad),Math.cos(h*rad)*Math.cos(e*rad)).applyQuaternion(lead.quaternion);
    }else dir.set(Math.sin(h*rad)*Math.cos(e*rad),Math.sin(e*rad),Math.cos(h*rad)*Math.cos(e*rad));
    target.copy(pos).add(dir);
    pose.position.copy(pos);pose.quaternion.setFromRotationMatrix(mat.lookAt(pos,target,up));
    if(roll)pose.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new V(0,0,1),roll*rad));
    cam.position.copy(pos);cam.quaternion.copy(pose.quaternion);
    cam.fov=fov;cam.updateProjectionMatrix();cam.updateMatrixWorld();
    lens.enabled=true;lens.shutter=c.shutter??.49;lens.focus=focus;lens.aperture=iris;
  }
  // Stage traffic using production vehicles. Parameters describe the crossing
  // in camera space, then a straight world-space track independent of the lens.
  const passes=(c.passes||[]).map(([kind,color,at,side,height,depth,vx,vy,vz,bank],i)=>{
    const [x,y,z,h,e]=sample(at);
    const direction=new V(Math.sin(h*rad)*Math.cos(e*rad),Math.sin(e*rad),Math.cos(h*rad)*Math.cos(e*rad));
    const right=new V(-Math.cos(h*rad),0,Math.sin(h*rad));
    const p=new V(x,y,z).addScaledVector(direction,depth).addScaledVector(right,side).addScaledVector(right.clone().cross(direction),height);
    const vel=new V(vx,vy,vz),speed=vel.length(),heading=Math.atan2(vx,vz);
    const v=g.vehicles.spawn(kind,{position:p.toArray(),airborne:true,speed,heading,seed:127+i,color});
    v.directed=true;v.lights.head=true;fresh.push(v);
    return t=>{
      v.position.copy(p).addScaledVector(vel,t-at);v.velocity.copy(vel);
      v.heading=heading;v.pitch=-Math.asin(vy/speed);v.roll=bank*rad;
      v.speed=v.forwardSpeed=speed;v.flight.thrust=.87;v.flight.transition=1;v.controls.throttle=.88;
      v.phase=t*58;v.flight.verticalSpeed=vy;v.object.rotation.set(v.pitch,v.heading,v.roll,'YXZ');v.object.updateMatrixWorld(true);
    };
  });
  let frame=-1;
  if(c.strike!=null&&!window.tourListener){g.events.on('env:lightning',e=>window.tourStrike?.(e));window.tourListener=true}
  window.tourStrike=e=>events.push({frame,delay:e.thunderDelay,range:e.travelMetres});
  function step(t){
    camera(t);for(const fly of passes)fly(t);
    if(c.strike===frame&&events.length===0)g.env.strike(...c.bolt);
    const before=g.uniforms.uTime.value;
    window.__REEL__.step();
    if(Math.abs(g.uniforms.uTime.value-before-1/60)>.00001)throw Error('Invalid clock');
    if(g.errors.length)throw Error(g.errors.join(' | '));
  }
  camera(0);g.render.composer.reset?.();
  for(let j=0;j<(c.warm??(master?60:16));j++)step(0);
  const sparse=c.stills||null,duration=c.duration||keys.at(-1)[0],total=Math.round(duration*60);
  const gap=master?1:c.gap||24,lead=train.cars[0];
  const options={static:true,surfaces:true,dynamic:false};
  const wanted=sparse||Array.from({length:Math.ceil(total/gap)},(_,i)=>i*gap);
  if(!sparse&&!master&&wanted.at(-1)!==total-1)wanted.push(total-1);
  let prev=-1;
  for(const n of wanted){
    if(c.full&&!master){
      for(let j=prev+1;j<n;j++){frame=j;step(j/60)}
    }
    const t=n/60;
    frame=n;step(t);
    if(!master&&!c.full){for(let j=0;j<(c.settle??2);j++)step(t)}
    const id=(c.start||0)+n;
    pending.push(write(id,t));
    if(pending.length>=4)await pending.shift();
    const dist=pos.distanceTo(lead.position);
    const near=[];
    for(const v of g.vehicles.list){
      if(!v.position)continue;
      const d=v.position.distanceTo(pos);
      if(d>18)continue;
      near.push([v.spec?.type,+d.toFixed(2),...v.position.toArray().map(x=>+x.toFixed(1))]);
    }
    const ray=g.physics.raycast(pos,dir,35,options);
    const hit=g.physics.collideCircle(pos.x,pos.z,pos.y-.13,pos.y+.13,.14);
    const r={id,t,hit:hit&&Math.hypot(hit.x-pos.x,hit.z-pos.z)>.000001?JSON.stringify(hit,(k,v)=>typeof v==='object'&&k!==''?undefined:v).slice(0,120):undefined,sec:g.uniforms.uTime.value,pos:pos.toArray(),dir:dir.toArray(),fov:cam.fov,near,ray:ray?.distance??ray?.dist,tag:ray?.tag||ray?.object?.tag,
      people:g.characters.peds.length,ped:g.characters.peds.reduce((d,p)=>Math.min(d,p.position?.distanceTo?.(pos)??p.character?.position?.distanceTo?.(pos)??100),100),train:c.rail?[train.distance,train.speed,dist,...lead.position.toArray()]:undefined,
      release:c.mark==='life_launch'?life.launcher.age.value-life.launcher.hold:undefined};
    rows.push(r);prev=n;
  }
  await Promise.all(pending);
  window.tourStrike=null;
  if(c.mark==='life_launch'){
    const dep=life.active?.get(life.feature);if(dep?.live)dep.t=dep.start+113;life.feature=null;
  }
  if(c.mark==='holo_market_night')life.feature=null;
  for(const v of fresh)g.vehicles.remove(v);
  return {id:c.id,start:c.start||0,duration,total,extras:fresh.length,events,rows};
}
