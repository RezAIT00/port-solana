// PORT SOLANA · exposure sheet and frame recorder
// node tools/reel.mjs [--proof] [--out out/uiaudio/reel4] [--encode-only | --verify-only]
// --final --rc dist/PortSolana.html --sha256 <certified digest> --out out/uiaudio/final
// First run out/uiaudio/trip9.mjs trip9cert 67 --step --canyon on the same
// release. Only audio and editorial timing are inherited from v7.
// --v7 --rc <approved.html> --sha256 <digest> --out out/uiaudio/reel7
// Extends the three moving R7 views to 456 frames. The launch clock runs
// through the two ellipses and all retained shots use the R6b source bytes.
// --v6 --rc <frozen.html> --sha256 <approved digest> --out out/uiaudio/reel6a
// runs against the engine RC and incorporates the original trip9c canyon passage.
// --v6 --street-edit --pickup terraces,market records two independent
// inserts. A later --pickup launch captures only the reserved 306 frames.
// The cut list is also used by --street-edit --encode-only after assembly.
// --v5 cuts the 96-frame tracking pass into the golden-hour approach.
// --proof samples three frames per cut. --shot portal retakes a single cut.
// --take-a uses the timing of the first v4 master for verification or re-encoding.
// A retake keeps the existing soundtrack. Finish with --encode-only.
// For repeat picture runs, --reuse-score locks the previously rendered
// procedural score.wav in this output directory, down to the exact samples.
// All frames come from the active in-engine WebGL target. The movie uses a
// fixed clock and offline score, so stalls can lengthen the shoot but cannot
// shorten a shot. The proof is a fast location scout, not an exact replay.
import {withBrowser,options,root} from './harness.mjs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';

const opt=options(),fps=60,count=3600,dt=1/fps;
if(opt.final){
  if(opt['score-from']||opt['take-a']||opt.sound)throw Error('Certified conform requires the approved mix');
  Object.assign(opt,{v7:true,'reuse-score':true});
}
if(opt.v7){
  if(opt['hold-launch']||opt['no-optics']||opt.shot||opt.proof||opt.pickup)throw Error('Use the clean V7 timeline');
  Object.assign(opt,{v6:true,'street-edit':true,launch7:true});
  if(!opt.final&&!opt['encode-only']&&!opt['verify-only'])Object.assign(opt,{pickup:'launch,clearance,bay','score-from':'out/uiaudio/reel6b/record.json'});
}
const rideName=opt.final?'trip9cert':'trip9c';
const trip=path.join(root,'out/uiaudio',rideName);
const pickup=opt.pickup?String(opt.pickup).split(','):null;
if((pickup||opt['street-edit'])&&!opt.v6)throw Error('Use --v6 for street edits and pickup work');
if(pickup&&(opt.shot||opt.proof||opt.sound))throw Error('Pickups require a separate picture-only pass');
const candidate=opt.v6&&!opt['encode-only']&&!opt['verify-only'];
let build=null;
if(candidate){
  if(!opt.rc||!opt.sha256||opt['take-a']||opt.v5)throw Error('v6 needs the approved --rc HTML and --sha256');
  const file=path.relative(root,path.resolve(opt.rc)).replaceAll('\\','/');
  if(file.startsWith('..')||!file.endsWith('.html')||path.isAbsolute(file))throw Error('RC must be inside the project');
  const sha256=createHash('sha256').update(await readFile(path.join(root,file))).digest('hex');
  if(sha256!==String(opt.sha256).toLowerCase())throw Error('RC digest mismatch');
  if(opt.final&&file!=='dist/PortSolana.html')throw Error('Certified shoot needs the distribution HTML');
  build={file,sha256};
}
let dest=path.resolve(root,process.argv.includes('--out')?opt.out:opt.final?'out/uiaudio/final':opt.v7?'out/uiaudio/reel7':opt.v6?'out/uiaudio/reel6':'out/uiaudio/reel4');
// Keep the previous master and source frames intact on routine fresh takes.
// Use --out for a particular version or an intentional in-place retake.
if(!process.argv.includes('--out')&&!opt['encode-only']&&!opt['verify-only']&&!opt.shot&&!opt.proof&&!opt['reuse-score']&&
   await stat(path.join(dest,'Port-Solana.mp4')).catch(()=>false)){
  dest+='-'+new Date().toISOString().replace(/[^0-9]/g,'');
}
const proof=!!opt.proof,dir=path.join(dest,proof?'scout':'frames');
const filename=i=>path.join(dir,String(i).padStart(5,'0')+'.jpg');
const movie=path.join(dest,'Port-Solana.mp4');
const json=file=>path.join(dest,file+'.json');
const wav=path.join(dest,'score.wav');
const width=1920,height=1080;
const fpsParam=String(dt);
const params='bench=1&reel=1&dt='+fpsParam+'&cam=615,81,-342,1560,166,181&time=6.25&seed=1&quality=high&drs=0&scale=1&weather=clear&nohud=1&blur=0&'+(opt.params||'');
// 28 bars at 112 BPM, encoded at exact integer 60 Hz boundaries. The new
// visor punctuates the cut from the traffic stream to the street closure.
const dawn=[[551,89,-356,1372,225,82],[596,100,-331,1420,251,105],[644,114,-304,1480,278,140]];
const orbit=[[582,422,-1230,122,642,301],[669,581,-1720,126,1084,458],[752,755,-2241,141,1466,549],[847,890,-2860,144,1800,619]];
const cuts=[
  {id:'sigil',bar:0,hour:6.32,fov:57,lens:dawn},
  {id:'sunrise',bar:1,hour:6.32,fov:57,lens:dawn},
  {id:'skyline',bar:2.875,hour:18.28,fov:58,
    lens:[[883,24,1022,173,656,-182],[854,27,1017,140,661,-188],[825,31,1009,118,668,-207]]},
  {id:'spires',bar:4.75,hour:18.04,fov:55,
    lens:[[826,320,-501,187,302,-492],[775,318,-502,154,304,-490],[711,317,-503,134,309,-489],[648,318,-504,122,316,-486]]},
  {id:'murmuration',bar:7.5,hour:17.94,fov:56,
    lens:[[679,260,851,371,235,717],[656,254,866,372,233,713],[633,248,879,377,230,712]]},
  {id:'launch',bar:9.375,hour:17.98,fov:44,
    lens:[[-78,22,-165,0,52,0],[-70,23,-159,0,60,0],[-62,29,-155,0,83,0]]},
  {id:'aperture',bar:11.25,hour:18.51,fov:23.5,
    lens:[[2064,2301,-82,108,2500,583],[1850,2366,141,108,2542,583],[1630,2448,369,108,2567,583]]},
  {id:'lattice',bar:13.125,hour:17.4,fov:57,weather:'storm',
    lens:[[582,108,-677,752,353,473],[605,105,-656,753,355,487],[626,104,-633,755,358,493]]},
  {id:'river',bar:15,hour:22.08,fov:26,
    lens:[[466,86.4,-459,614,79.35,-501],[469,85,-465,617,79,-505],[472,83.9,-471,619,78,-508]]},
  {id:'optics',bar:16.875,hour:17.82,fov:23,
    lens:[[.014,.009,.032,0,0,0],[0,0,0,0,0,0],[-.022,-.005,-.012,.003,.001,0]]},
  {id:'seal',bar:17.875,hour:18.58,fov:53,trigger:69,
    lens:[[186.7,3.63,691.91,159,7.49,694],[182.7,3.2,691.69,158.3,9.5,694],[178.65,3.42,691.55,156.83,10.19,694]]},
  {id:'avatar',bar:20.875,hour:21.54,fov:55,
    lens:[[89.15,5.5,700.12,108,12.93,682],[91.3,5.13,699.91,108,12.73,682],[93.35,4.74,699.34,108,12.51,682]]},
  {id:'tide',bar:22.75,hour:22.35,fov:50,
    lens:[[1245.3,1.39,5.7,1247.6,.46,-.41],[1245.94,1.15,2.14,1247.02,.42,-1.61],[1246.33,1.2,-1.4,1247.9,.57,-5.79]]},
  {id:'night',bar:24.625,hour:21.49,fov:68,lens:orbit},
  {id:'title',bar:26.5,hour:21.49,fov:68,lens:orbit}
];
if(!opt['take-a']){
  const timing={skyline:2.375,spires:3.875,murmuration:6.5,launch:8,aperture:12.125,lattice:13.5,river:15.125,
    optics:16.75,seal:17.375,avatar:20.375,tide:22,night:24.75};
  for(const c of cuts)if(c.id in timing)c.bar=timing[c.id];
  // Approach the west face from pedestrian eye height. Rising along the
  // plaza axis keeps the paired abutments on either side of the lens.
  cuts.splice(cuts.findIndex(c=>c.id==='aperture'),0,
    {id:'portal',bar:10,hour:19.23,fov:59,
     lens:[[-162,3.65,579,60,88,583],[-151,5.3,582,60,113,583],[-137,12.9,585,60,151,583]]});
  // Hold the umbra crossing between the warm segments and the cold,
  // unlit span. Small angular drift preserves individually lit decks.
  cuts.splice(cuts.findIndex(c=>c.id==='night'),0,
    {id:'shadow',bar:23.375,hour:22,fov:16,
     lens:[[649,289,-352,1033,996,602],[672,295,-345,1082,1005,602],[695,302,-338,1131,1015,602]]});
}
if(opt.v5||opt.v6){
  if(opt['take-a'])throw Error('Use --take-a for v4 or --v5 for the new master');
  // Rebalance the two bay establishing shots. Keep the long Spires push,
  // the flock, ignition sync and all subsequent music cues at their marks.
  cuts.find(c=>c.id==='sunrise').bar=.875;
  cuts.find(c=>c.id==='skyline').bar=2;
  cuts.splice(cuts.findIndex(c=>c.id==='spires'),0,
    {id:'flyby',bar:3.125,hour:17.8,fov:37.5,lens:[],track:'vehicles.flyby'});
}
if(opt.v6){
  // Keep the 112 BPM cues tied to the previous master. The live edit enters
  // the canyon on the closest approach, with precisely 129 original frames.
  const set=(id,patch)=>Object.assign(cuts.find(c=>c.id===id),patch);
  const before=(id,c)=>cuts.splice(cuts.findIndex(x=>x.id===id),0,c);
  set('sigil',{bar:0});set('sunrise',{bar:.75});
  before('skyline',{id:'palm',bar:1.625,hour:17.38,fov:56,
    lens:[[1160.14,6.05,3.48,1146.15,10.51,-1.64],[1159.5,6.2,3.9,1145.6,10.6,-1.2],[1158.82,6.36,4.31,1145.02,10.72,-.78]]});
  set('skyline',{bar:2.625});set('flyby',{bar:3.5});
  set('spires',{bar:4.25,sourceFrame:1851,sourceRate:30,source:rideName});
  set('murmuration',{bar:6.25});
  set('launch',{bar:7.625,fov:68,lens:[
    [-68,35,-96,0,44,0],[-64.5,36.5,-98.5,0,46,0],[-61.8,38.5,-100,0,52,0],
    [-60,40,-101,0,61,0],[-58.7,41,-102,0,74,0]]});
  set('lattice',{fov:70,strike:54,lens:[
    [580,117,-670,931,336,467],[603,115,-656,948,331,478],[625,113,-642,964,328,490]]});
  set('seal',{coastal:true,hour:18.76,trigger:39,fov:55,lens:[
    [1106.4,3.52,40.2,1100,7.96,15.1],[1105.4,3.29,38.2,1100.8,9.62,14.97],[1104.28,3.44,36.3,1100.88,10.7,14.85]]});
  before('avatar',{id:'dome',bar:19.125,hour:18.85,fov:59,lens:[
    [1343,148,-78,1100,56,0],[1347,150,-64,1100,56,0],[1351,152,-50,1100,56,0]]});
}
if(opt['street-edit']){
  const at=frame=>frame*28/count;
  const before=(id,c)=>cuts.splice(cuts.findIndex(x=>x.id===id),0,c);
  const retime=(id,frame)=>cuts.find(c=>c.id===id).bar=at(frame);
  // Cut through the fruit stalls into a palm canopy. The thunder tail
  // from the wide field lands on the rainy night stall at 31.42 s.
  before('palm',{id:'terraces',bar:at(181),hour:16.5,fov:61,lens:[
    [-414.56,3.53,-117.85,-338.66,6.87,-127.66],[-413.97,3.51,-117.92,-338,6.85,-127.7],
    [-413.31,3.52,-117.99,-337.26,6.86,-127.75]]});
  retime('palm',269);retime('skyline',360);
  before('river',{id:'market',bar:at(1876),hour:21.4,weather:'rain',fov:61,lens:[
    [-201.31,3.56,692.58,-199.43,3.32,688.89],[-201.08,3.57,692.44,-199.38,3.31,688.86],
    [-200.84,3.59,692.39,-199.34,3.32,688.83]]});
  retime('river',2010);
}
if(opt['launch7']){
  if(!opt['street-edit']||opt['hold-launch'])throw Error('R7 requires the street edit and clean output');
  Object.assign(cuts.find(c=>c.id==='launch'),{hour:18.10,releaseHold:1.36,lens:[
    [-68,35,-96,0,44,0],[-65.5,36.5,-98.5,0,45,0],[-63.1,38.2,-99.9,0,47,0],
    [-61.3,39.3,-100.6,0,51.5,0],[-59.85,40.1,-101.06,0,63,0]]});
}
if(opt.v7){
  const at=n=>n*28/count;
  const sequence=[
    // The 104th frame after launchNow is 0.643 s after ignition.
    // Ease out of the low-angle dolly as the ship leaves the deck.
    {id:'launch',bar:at(980),departure:true,preroll:103,releaseHold:1.36,hour:18.10,fov:66,lens:[
      [-52,8,-96,2,48,0],[-51.4,17,-98,1.2,47,0],[-53,25,-99,.75,48,0],
      [-56.5,33.6,-100,.35,52,0],[-60.2,40.7,-101,0,63.7,0]]},
    // Each warmup advances the actual game clock at 60 Hz. The second
    // camera follows the nose across the last 50 m of the launch tower.
    {id:'clearance',bar:at(1227),departure:true,preroll:75,hour:18.12,fov:85,lens:[
      [-91.8,86.6,-98.4,1,75,0],[-90.8,88,-98.8,1.4,101,0],[-89.4,89.65,-99.15,2.2,132,0]]},
    {id:'bay',bar:at(1328),departure:true,preroll:282,hour:18.16,fov:26,lens:[
      [1517.8,190,1301.1,123,349,22],[1520,191,1298,142,377,25],[1522.3,192,1294.8,168,407,28]]}
  ];
  cuts.splice(cuts.findIndex(c=>c.id==='launch'),1,...sequence);
  const inPoints={portal:1436,aperture:1709,lattice:1840,market:1980,river:2100,optics:2229,
    seal:2309,dome:2534,avatar:2679,tide:2850};
  for(const c of cuts)if(c.id in inPoints)c.bar=at(inPoints[c.id]);
}
if(opt.final){
  // Preserve the original lens velocity and the same in/out points on
  // shortened shots. Ranges are [discarded head, original clip length].
  const handles={sunrise:[0,113],palm:[1,129],skyline:[22,112],aperture:[46,177],
    market:[0,134],river:[15,144],dome:[16,161],avatar:[0,209],tide:[21,176]};
  for(const c of cuts)if(handles[c.id])c.handle=handles[c.id];
}
if(pickup&&!pickup.every(id=>cuts.some(c=>c.id===id)))throw Error('Unknown pickup');
if(opt['no-optics']){
  cuts.splice(cuts.findIndex(c=>c.id==='optics'),1);
  cuts.find(c=>c.id==='river').bar+=.25;
}
for(const [i,c] of cuts.entries()){
  c.start=Math.round(c.bar*count/28);c.end=Math.round((cuts[i+1]?.bar??28)*count/28);
}
await mkdir(dir,{recursive:true});
function command(program,args){
  return new Promise((resolve,reject)=>{
    const proc=spawn(program,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
    let out='',err='';
    proc.stdout.on('data',v=>out+=v);proc.stderr.on('data',v=>err=(err+v).slice(-9000));
    proc.once('error',reject);proc.once('close',code=>code?reject(Error(program+' exit '+code+' '+err)):resolve({out,err}));
  });
}
// Per-run local receiver. Accept JPEGs only for the declared frame range.
// Running at most four uploads in parallel also bounds browser memory.
async function receive(){
  const token=randomBytes(20).toString('hex'),seen=new Set();
  const server=createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','*');
    const n=Number(req.url.slice(token.length+2));
    if(req.method!=='POST'||req.url!=='/'+token+'/'+n||!Number.isInteger(n)||n<0||n>=count||seen.has(n)){
      res.writeHead(400).end();return;
    }
    try{
      let size=0;const data=[];
      for await(const b of req){size+=b.length;if(size>12000000)throw Error('Oversized JPEG');data.push(b)}
      const frame=Buffer.concat(data);
      if(size<2048||frame[0]!==255||frame[1]!==216)throw Error('Bad frame '+n);
      await writeFile(filename(n),frame);seen.add(n);res.writeHead(200).end();
    }catch(e){console.error(e.message);res.writeHead(500).end()}
  });
  await new Promise((r,j)=>server.once('error',j).listen(0,'127.0.0.1',r));
  return {server,seen,endpoint:'http://127.0.0.1:'+server.address().port+'/'+token+'/'};
}
// Compatibility with older local builds still using the main animation
// callback. Intercept only that one callback. Browser events and loading
// continue on the native clock. No engine source on disk is rewritten.
function legacyStep(){
  const raf=window.requestAnimationFrame.bind(window),real=performance.now.bind(performance);
  let frame,clock=0,inside=false;
  window.requestAnimationFrame=fn=>{
    if(!window.__REEL__&&fn.name==='frame'&&fn.toString().includes('draws.reset()')){
      frame=fn;
      if(!clock){
        clock=real()+150;
        Object.defineProperty(performance,'now',{value:()=>inside?clock:real()});
        window.__TOUR_STEP__=()=>{clock+=1000/60;inside=true;try{frame(clock)}finally{inside=false}};
      }
      return 1;
    }
    return raf(fn);
  };
}
async function installTour({endpoint,quality,scout}){
  const g=window.__GAME__,T=g.THREE,cam=g.camera,pose=g.debug.pose;
  const step=window.__REEL__?()=>window.__REEL__.step():window.__TOUR_STEP__;
  if(!step)throw Error('Stepped mode unavailable');
  g.time.paused=true;g.debug.fixed=true;
  const canvas=g.renderer.domElement;
  if(canvas.width!==1920||canvas.height!==1080)throw Error('Expected 1080p canvas, got '+canvas.width+' x '+canvas.height);
  const {reelCards}=await import('/src/ui/reel-cards.js'),{reelLens,liveComposition}=await import('/src/ui/reel-lens.js');
  const compose=await reelCards(canvas.width,canvas.height),lens=await reelLens(g);
  const write=(i,u)=>new Promise((resolve,reject)=>compose(canvas,shot.id,u).toBlob(async blob=>{
    try{
      if(!blob)throw Error('Canvas snapshot failed');
      // A sliced Blob can outlive Edge's renderer backing store on long
      // takes. Own the bytes until the local recorder acknowledges them.
      const bytes=await blob.arrayBuffer();
      const res=await fetch(endpoint+i,{method:'POST',headers:{'Content-Type':'text/plain'},body:bytes});
      if(!res.ok)throw Error('Write failed on frame '+i);
      resolve();
    }catch(e){reject(e)}
  },'image/jpeg',quality));
  let shot,aim,eye,eyeCurve,aimCurve,pass,lightning;
  g.events.on('env:lightning',event=>{
    if(shot?.strike!=null&&frameIndex===shot.start+shot.strike)
      lightning={frame:frameIndex,delay:event.thunderDelay,range:event.travelMetres,
        intensity:event.intensity,origin:event.source.toArray(),hit:event.position.toArray()};
  });
  const up=new T.Vector3(0,1,0),matrix=new T.Matrix4();
  const look=new T.Vector3(),pos=new T.Vector3(),attention=new T.Vector3();
  const extras=[];
  let anchor=new T.Vector3(),portrait=[],sealed=false,launchFrame=null,frameIndex=-1;
  g.events.on('port:launch',()=>{if(shot?.id==='launch')launchFrame=frameIndex});
  function setCamera(u){
    if(pass){
      pass.sample(u);
      cam.getWorldDirection(look).multiplyScalar(8).add(cam.position);
      return;
    }
    if(shot.handle)u=(shot.handle[0]+u*(shot.end-shot.start-1))/(shot.handle[1]-1);
    const smooth=u*.71+.29*u*u*(3-2*u);
    eyeCurve.getPointAt(smooth,pos);aimCurve.getPointAt(smooth,look);
    const close=shot.id==='optics';
    if(close){pos.add(eye);look.add(aim)}
    if(shot.id==='launch'||shot.departure){pos.add(anchor);look.add(anchor)}
    lens.shutter=(shot.id==='title'||shot.id==='sigil')?0:.47;
    lens.focus=close?Math.max(.16,pos.distanceTo(look)-.021):0;
    lens.aperture=close?.56:0;
    if(shot.id==='aperture'){
      const angle=2.62-1.11*smooth;
      attention.set(108+800*Math.sin(angle),100,583+800*Math.cos(angle));
      g.render.attention=attention;g.uniforms.uMeridianAttention.value.copy(attention);
    }
    pose.position.copy(pos);pose.quaternion.setFromRotationMatrix(matrix.lookAt(pos,look,up));
    cam.position.copy(pos);cam.quaternion.copy(pose.quaternion);cam.updateMatrixWorld();
  }
  // Real directed edges and vertical ramps are populated once at the cut.
  // The flight controllers own all subsequent motion.
  function river(){
    const graph=g.city.airways;
    const fleet=['cruiser','skimmer','family_pod','interceptor','skimmer','air_taxi','family_pod','medevac','hauler','skimmer','cruiser'];
    let seed=22057;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(const e of graph.edges){
      if(e.kind==='queue'||Math.abs(e.points[0][2]+500)>=2||e.length<=370||Math.min(e.points[0][0],e.points.at(-1)[0])<=450)continue;
      const ramp=e.kind==='ramp',inset=ramp?84:25;
      for(let i=0,s=inset+19*random();s<e.length-inset;i++,s+=ramp?52+21*random():37+37*random()){
        const {point,direction}=graph.pointAt(e,s/e.length);
        const type=fleet[Math.floor(random()*fleet.length)],speed=e.speed*(.79+.198*random());
        const v=g.vehicles.spawn(type,{position:point,airborne:true,speed,heading:Math.atan2(direction[0],direction[2]),seed:e.id*100+i});
        v.flight.follow(e,s,speed);v.lights.head=true;
        if(i%3!==1)v.flight.changeLane((random()-.28)*4.3);
        extras.push(v);
      }
    }
    if(!extras.length)throw Error('Heritage traffic corridors unavailable');
  }
  async function cut(c){
    if(pass){pass.dispose();pass=null}
    if((shot?.id==='seal'&&c.id!=='dome')||shot?.id==='dome'){g.meridian.setLevel(0);g.meridian.review=false}
    if(shot?.id==='avatar')g.characters.avatar.hide();
    if((shot?.id==='launch'&&!c.departure)||shot?.id==='bay'){
      const life=g.gameplay.life;
      // Dusk has advanced more than an hour at the next cut. Finish the
      // departure through its normal end-of-trajectory path so a daytime
      // contrail cannot occlude the night skyline, forty minutes later.
      if(c.id==='portal'){
        const departure=life.active?.get(life.feature);
        if(departure?.live)departure.t=departure.start+113;
      }
      life.feature=null;
    }
    if(shot?.id==='murmuration')g.gameplay.activities.fixed=null;
    if(shot?.id==='market')g.gameplay.life.feature=null;
    for(const p of portrait.splice(0))p.remove();
    for(const v of extras.splice(0))g.vehicles.remove(v);
    g.render.attention=null;g.gameplay.script=null;shot=c;
    g.debug.fixed=true;g.env.setTime(c.hour);
    if((c.weather||'clear')!==g.env.weather)g.env.setWeather(c.weather||'clear',0);
    const setup=async id=>{
      const mark=g.debug.shots.get(id);
      if(!mark?.setup)throw Error('Missing bookmark '+id);
      const prior=new Set(g.characters.peds);
      await mark.setup(g);
      portrait.push(...g.characters.peds.filter(p=>!prior.has(p)));
      return mark;
    };
    if(c.id==='murmuration'){
      await setup('core_murmuration');
      if(g.gameplay.activities?.flock?.count!==20000)throw Error('Missing 20,000-drone formation');
    }
    if(c.id==='launch'){
      await setup('life_launch');
      const pad=g.gameplay.life.feature;
      anchor.set(pad.x,pad.y,pad.z);
    }
    if(c.id==='flyby'){
      pass=g.vehicles.flyby();
      if(Math.round(pass.duration*60)!==c.end-c.start)throw Error('Flyby duration mismatch');
    }
    if(c.id==='palm')await setup('palm_sunbreak');
    if(c.id==='market'){
      await setup('holo_market_night');
      if(g.gameplay.life.feature?.kind!=='market')throw Error('Missing market');
      g.env.setTime(c.hour);g.env.setWeather('rain',0);
    }
    if(c.id==='lattice'&&c.strike!=null)await setup('lattice_shafts');
    if(c.id==='river')river();
    if(c.id==='optics'){
      const mark=await setup('android_macro');
      eye=new T.Vector3(...mark.pos);aim=new T.Vector3(...mark.target);
    }
    if(c.id==='seal'){
      // Establish the avenue before the city moves. Do not start with a
      // pre-raised wall from a still-image bookmark.
      if(c.coastal){
        if(!g.debug.shots.has('district_seam'))throw Error('No coastal closure in this build');
        // Reserve the same approach and place the player before activating
        // the district. The two shots share the live, uninterrupted field.
        const edge=g.city.roads.nearestLane(1100,0)?.lane?.edge;
        for(const lane of g.gameplay.traffic.network.lanes.values())if(lane.edge.id===edge)lane.reserved=true;
        g.player.respawn({x:1100,y:g.physics.groundAt(1100,0,3)?.y??1.95,z:0,heading:Math.PI});
      }else g.player.respawn({x:146,y:g.physics.groundAt(146,694,3)?.y??1.95,z:694,heading:-2.565});
      g.meridian.review=true;g.meridian.setLevel(0);sealed=false;
    }
    if(c.id==='dome'&&!sealed)await setup('district_perimeter');
    if(c.id==='avatar')await setup('meridian_avatar');
    cam.fov=c.fov;cam.updateProjectionMatrix();
    eyeCurve=new T.CatmullRomCurve3(c.lens.map(pt=>new T.Vector3(...pt.slice(0,3))));
    aimCurve=new T.CatmullRomCurve3(c.lens.map(pt=>new T.Vector3(...pt.slice(3))));
    setCamera(0);g.render.composer.reset?.();
    if(c.id==='aperture')g.gameplay.script=()=>g.uniforms.uMeridianAttention.value.copy(attention);
  }
  function couriers(){
    const flock=g.gameplay.life.couriers?.bots??[],near=[];
    for(const [id,b] of flock.entries()){
      const metres=b.position.distanceTo(cam.position);
      if(metres>110)continue;
      const p=b.position.clone();p.y+=.54;p.project(cam);
      near.push({id,metres,pos:b.position.toArray(),speed:b.speed,ndc:p.toArray(),inFrame:p.z>=0&&Math.max(Math.abs(p.x),Math.abs(p.y),p.z)<=1});
    }
    return {total:flock.length,near};
  }
  window.tour=async({indices,expose=true,segment=null})=>{
    if(segment)await cut(liveComposition(g,segment));
    const pending=[],records=[];
    for(const index of indices){
      const t=Math.max(0,Math.min(1,(index-shot.start)/(shot.end-shot.start-1)));
      frameIndex=index;
      if(shot.id==='seal'&&!sealed&&index>=shot.start+shot.trigger){
        g.meridian.setLevel(5);sealed=true;
      }
      setCamera(t);
      if(shot.strike!=null&&index===shot.start+shot.strike&&!lightning)g.env.strike(1060,540);
      const before=g.uniforms.uTime.value;
      step();
      const delta=g.uniforms.uTime.value-before;
      if(expose&&Math.abs(delta-1/60)>.000001)throw Error('Bad timestep '+delta+' on '+index);
      if(g.errors.length&&!scout)throw Error(g.errors.join(' | '));
      if(!expose)continue;
      pending.push(write(index,t));if(pending.length>=4)await pending.shift();
      if(shot.departure||index%15===0||index===lightning?.frame||index===shot.start||index===shot.end-1||indices.length<=3)
        records.push({frame:index,composition:index===shot.start?{lens:shot.lens,hour:shot.hour}:undefined,pos:cam.position.toArray(),target:look.toArray(),time:g.uniforms.uTime.value,
          lightning:index===lightning?.frame?lightning:undefined,
          volumes:shot.strike!=null||shot.id==='palm'?g.uniforms.uVolumeGains?.value.toArray():undefined,
          street:['market','terraces'].includes(shot.id)?{couriers:couriers(),time:g.time.hours,weather:g.env.weather,site:g.gameplay.life.feature?.kind,visitors:g.characters.peds.length}:undefined,
          motor:shot.id==='launch'||shot.departure?{age:g.gameplay.life.launcher.age?.value,hold:g.gameplay.life.launcher.hold,
            release:g.gameplay.life.launcher.age.value-g.gameplay.life.launcher.hold,ship:g.gameplay.life.launcher.ship.position.toArray(),
            pad:anchor.toArray(),range:cam.position.distanceTo(anchor),fov:cam.fov,
            key:g.gameplay.life.launcher.key?.toArray(),
            outlets:g.gameplay.life.launcher.wake?.userData?.outletCount,
            particles:g.gameplay.life.launcher.wake?.geometry.instanceCount}:undefined,
          seams:shot.coastal?g.meridian.walls.walls.map(w=>({pos:w.position.toArray(),top:w.userData.top??0,
            size:w.children[0].count,visible:w.visible})):undefined,
          field:shot.id==='dome'?{active:g.meridian.walls.shell.visible,
            radius:g.meridian.walls.shell.scale.x,centre:g.meridian.walls.shell.position.toArray()}:undefined,
          hero:pass?.vehicle.position.toArray(),phase:g.uniforms.uMeridianPulse.value.w,actors:g.gameplay.air.agents.length,fleet:extras.length,formation:g.gameplay.activities.flock?.count,departureVisible:g.gameplay.life.launcher.wake?.visible,lattice:g.uniforms.uLattice?.value,level:g.meridian.level,wall:g.meridian.walls.height,launchFrame,shipY:g.gameplay.life.launcher.ship.position.y});
    }
    await Promise.all(pending);return records;
  };
  return window.__REEL__?'engine':'callback';
}

// A frame-stepped game film is intercut with the in-engine tour. Keep
// original JPEG bytes, real-time 2:2 cadence, and sample-accurate sound.
// Re-rendering this as a free camera would lose the player's flight.
async function insertRide(c,trace,seen){
  const info=JSON.parse(await readFile(path.join(trip,'capture.json'),'utf8'));
  if(opt.final&&(info.build?.sha256!==build.sha256||info.build.file!==build.file||info.log.length||info.lease?.mode!=='shared'))throw Error('Unverified canyon source');
  if(!info.stepped||info.fps!==30||info.rate!==48000||info.errors.length||
     (c.end-c.start)%2||c.sourceRate!==30)throw Error('Expected a verified 30 Hz ride');
  const digest=createHash('sha256');
  const indices=proof?[c.start,Math.floor((c.start+c.end-1)/2),c.end-1]:
    Array.from({length:c.end-c.start},(_,i)=>i+c.start);
  const rows=info.samples;
  for(const i of indices){
    const n=c.sourceFrame+Math.floor((i-c.start)/2),file=path.join(trip,'frames',String(n).padStart(5,'0')+'.jpg');
    const data=await readFile(file);digest.update(data);
    if(data.length<24000||data.readUInt16BE()!==65496)throw Error('Bad live frame '+n);
    await writeFile(filename(i),data);seen.add(i);
    if(proof||i%15===0||i===c.start||i===c.end-1){
      const t=n/30,s=rows.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
      if(s.area!=='spires'||!s.position||!s.velocity)throw Error('Wrong route at '+t+' s');
      trace.frames.push({frame:i,sourceFrame:n,sourceTime:t,pos:s.camera,target:s.position,
        velocity:s.velocity,area:s.area,time:c.sourceFrame/30+(i-c.start)/60});
    }
  }
  trace.ride={build:info.build,lease:info.lease,folder:c.source,first:c.sourceFrame,frames:(c.end-c.start)/2,
    cadence:'30p in 60p, 2:2',sha256:digest.digest('hex')};
}

async function record(){
  let approved=null;
  if(opt.final){
    const v7=path.join(root,'out/uiaudio/reel7');
    approved=JSON.parse(await readFile(path.join(v7,'record.json'),'utf8'));
    if(cuts.length!==approved.cuts.length||cuts.some((c,i)=>['id','start','end','fov'].some(k=>c[k]!==approved.cuts[i][k])))
      throw Error('V7 edit mismatch');
    await writeFile(wav,await readFile(path.join(v7,'score.wav')));
  }
  if(opt['reuse-score']&&(await stat(wav)).size!==44+48000*60*4)
    throw Error('Expected the 60 s stereo PCM from a previous take');
  const {server,endpoint,seen}=await receive();
  const trace={build,params,fps,width,height,cuts,proof,frames:[],errors:[]};
  const traceFile=json((proof?'proof':'record')+(opt.shot?'-'+opt.shot:pickup?'-'+pickup.join('-'):''));
  if(pickup)trace.pickup=pickup;
  if(opt.final)Object.assign(trace,{certified:true,v7:true,launchBuild:build,mix:approved.mix,
    scoreSha256:createHash('sha256').update(await readFile(wav)).digest('hex')});
  const start=Date.now();
  try{
    await withBrowser({w:width,h:height,perf:false},async({page,url,base,gpu,lease})=>{
      if(lease.mode!=='shared')throw Error('Reel needs a shared GPU lease');
      trace.lease={mode:lease.mode,waitMs:lease.waitMs};
      trace.gpu=gpu;
      page.on('pageerror',e=>{trace.errors.push(e.message);console.error(e.message)});
      page.on('console',m=>{if(m.type()==='error'){trace.errors.push(m.text().slice(0,700));console.error(m.text().slice(0,220))}});
      await page.addInitScript(legacyStep);
      const response=await page.goto((build?base+build.file:url)+'?'+params,{waitUntil:'domcontentloaded',timeout:360000});
      if(build){
        const sha=createHash('sha256').update(await response.body()).digest('hex');
        if(sha!==build.sha256)throw Error('Reel browser received the wrong RC');
        trace.browserSHA256=sha;
        console.log('Reel received release candidate',sha);
      }
      await page.waitForFunction(()=>!!(window.__REEL__?.step||window.__TOUR_STEP__||window.__FATAL__),null,{timeout:360000,polling:150});
      const fatal=await page.evaluate(()=>window.__FATAL__);if(fatal)throw Error(fatal);
      trace.clock=await page.evaluate(installTour,{endpoint,quality:.975,scout:proof});
      trace.lens=await page.evaluate(()=>__GAME__.render.reel?.shutter!==undefined?'engine':'composer pass');
      const hasVehicles=await page.evaluate(()=>!!__GAME__.vehicles);
      console.log('Step source',trace.clock,gpu);
      for(const c of cuts){
        if(pickup&&!pickup.includes(c.id))continue;
        // A retake advances earlier cuts without writing their exposures.
        // This preserves the traffic, pulse and character phase at the in-point.
        const expose=!opt.shot||opt.shot===c.id;
        if(proof&&!expose)continue;
        if(c.source){
          if(expose)await insertRide(c,trace,seen);
          await writeFile(traceFile,JSON.stringify(trace,null,2));continue;
        }
        if(!hasVehicles)throw Error('Fleet missing from integration');
        const take=async opts=>trace.frames.push(...await page.evaluate(opts=>tour(opts),opts));
        const warm=c.id==='market'?70:c.id==='terraces'?58:build&&c.id==='dome'?7:proof&&!build?11:c.id==='river'?34:32;
        const startExposure=c.preroll?Array.from({length:c.preroll},(_,j)=>c.start-c.preroll+j):Array(warm).fill(c.start);
        await take({segment:c,indices:startExposure,expose:false});
        if(proof&&build&&['launch','seal','lattice','dome'].includes(c.id)){
          // Simulate every frame of transient effects and export only the hero moments.
          const keys={launch:[40,140,265],seal:[39,80,118,164],lattice:[53,54,55,61,72],dome:[72]};
          let prev=c.start;
          for(const i of [c.start,...keys[c.id].map(n=>n+c.start),c.end-1]){
            if(i>prev)await take({indices:Array.from({length:i-prev},(_,j)=>j+prev),expose:false});
            await take({indices:[i]});prev=i+1;
          }
        }else if(proof){
          for(const i of [c.start,Math.floor((c.start+c.end-1)/2),c.end-1]){
            const event=c.id==='launch'||c.id==='seal';
            await take({indices:Array(event&&i>c.start?70:6).fill(i),expose:false});await take({indices:[i]});
          }
        }else{
          for(let i=c.start;i<c.end;i+=24){
            await take({expose,indices:Array.from({length:Math.min(24,c.end-i)},(_,j)=>i+j)});
            if((i-c.start)%120===0)console.log(c.id,seen.size,'elapsed',((Date.now()-start)/1000).toFixed(1));
          }
        }
        const live=trace.frames.find(f=>f.frame===c.start)?.composition;
        if(live)Object.assign(c,live);
        console.log('Finished',c.id,seen.size);
        if(c.id==='sunrise'&&trace.errors.length)await page.screenshot({path:path.join(dest,'init-fault.png')});
        await writeFile(traceFile,JSON.stringify(trace,null,2));
        if(opt.shot===c.id)break;
      }
      if(opt.final){
        trace.sources=[{file:build.file,build,lease:trace.lease,shots:cuts.filter(c=>!c.source).map(c=>c.id)},
          {file:'out/uiaudio/'+rideName+'/capture.json',build:trace.ride.build,lease:trace.ride.lease,shots:['spires']}];
        if(trace.frames.find(f=>f.motor)?.launchFrame!==trace.mix.launchFrame)throw Error('Launch clock shifted');
        const lightning=trace.frames.find(x=>x.lightning)?.lightning;
        if(!lightning||Math.abs(lightning.frame/60+lightning.delay-trace.mix.thunder)>.001)throw Error('Lightning cue shifted');
      }
      if(trace.errors.length&&!proof)throw Error(trace.errors.join('\n'));
      if(!proof&&!opt.shot&&!pickup){
        const seal=trace.frames.filter(m=>m.frame>=cuts.find(c=>c.id==='seal').start&&m.frame<cuts.find(c=>c.id==='avatar').start);
        if(!seal.some(x=>x.level===5&&x.wall>.97)||!seal.some(x=>x.level===0&&x.wall<.02))throw Error('Barrier motion failed');
        if(build&&(!trace.frames.some(x=>x.lightning?.range>0)||
          !trace.frames.some(x=>x.motor?.outlets>=384&&x.motor?.age>3.85)||
          !trace.frames.some(x=>x.seams?.some(w=>w.visible&&w.size===8&&w.top>10))||
          !trace.frames.some(x=>x.field?.active&&x.field.radius>100)))throw Error('Missing a release shot');
        if(!trace.frames.some(x=>x.launchFrame!=null)||!trace.frames.some(x=>x.lattice>.9))throw Error('Missing launch or weather cue');
      }
      if((!proof&&!opt.shot&&!pickup&&!opt['reuse-score'])||opt.sound||opt['score-from']){
        const prior=opt['score-from']?JSON.parse(await readFile(path.resolve(opt['score-from']),'utf8')):null;
        if(prior&&!opt.v7&&(!opt.launch7||pickup?.join(',')!=='launch'||prior.cuts.some((c,i)=>c.start!==cuts[i].start||c.id!==cuts[i].id)))
          throw Error('Score reference must be a matching R6 street timeline');
        const lightning={...(prior||trace).frames.find(x=>x.lightning)?.lightning};
        if(opt.v7){
          const storm=cuts.find(c=>c.id==='lattice');
          lightning.frame=storm.start+storm.strike;
          if(!lightning.range||!trace.frames.some(f=>f.motor?.release>12))throw Error('Incomplete V7 cues');
        }
        const [download,mix]=await Promise.all([page.waitForEvent('download',{timeout:480000}),
          page.evaluate(score,{cuts,launchFrame:trace.frames.find(x=>x.launchFrame!=null)?.launchFrame,
          lightning:lightning.range?lightning:undefined})]);
        trace.mix=mix;
        await download.saveAs(wav);
      }
    });
    if(opt.final){
      const ledger=[],departures=new Set();
      for(const c of cuts){
        const hash=createHash('sha256');
        for(let n=c.start;n<c.end;n++){
          const jpg=await readFile(filename(n));
          hash.update(jpg);
          if(c.departure)departures.add(createHash('sha256').update(jpg).digest('hex'));
        }
        ledger.push({id:c.id,start:c.start,end:c.end,frames:c.end-c.start,source:build.file,
          capture:c.source||'engine',buildSha256:build.sha256,sha256:hash.digest('hex')});
      }
      trace.launchExposures=departures.size;
      await writeFile(json('edl'),JSON.stringify(ledger,null,2));
    }
    const shot=cuts.find(c=>c.id===opt.shot);
    const expected=pickup?cuts.filter(c=>pickup.includes(c.id)).reduce((n,c)=>n+c.end-c.start,0):shot?shot.end-shot.start:count;
    if(!proof&&seen.size!==expected)throw Error('Missing exposures: '+seen.size);
  }finally{
    server.closeAllConnections();server.close();
    await writeFile(traceFile,JSON.stringify(trace,null,2));
  }
}
if(opt.shot&&!cuts.some(c=>c.id===opt.shot))throw Error('Unknown shot '+opt.shot);
if(opt['verify-only'])await inspect();
else{
  if(!opt['encode-only'])await record();
  if(!proof&&!pickup&&(!opt.shot||opt['encode-only'])){await encode();await inspect()}
}

// WebAudio is loaded solely for the offline soundtrack, after image capture.
async function score(options){
  const {score}=await import('/src/audio/reel.js');return score(options);
}
async function encode(){
  const ff=(...args)=>command('ffmpeg',['-hide_banner','-nostats','-y',...args]);
  const video=path.join(dest,'picture.mp4'),mix=path.join(dest,'mix.wav');
  const stats=async input=>{
    const {err}=await ff('-i',input,'-vn','-af','loudnorm=I=-14:TP=-1.6:LRA=10:print_format=json','-f','null','-');
    return JSON.parse(err.slice(err.lastIndexOf('{'),err.lastIndexOf('}')+1));
  };
  const measured=await stats(wav);
  const preset='loudnorm=I=-14:TP=-1.6:LRA=10:linear=true:measured_I='+measured.input_i+':measured_LRA='+measured.input_lra+
    ':measured_TP='+measured.input_tp+':measured_thresh='+measured.input_thresh+':offset='+measured.target_offset;
  await ff('-i',wav,'-af',preset,'-ar','48000','-c:a','pcm_s24le',mix);
  for(let i=0;i<count;i++)if((await stat(filename(i))).size<2048)throw Error('Frame missing or incomplete '+i);
  console.log('Encoding 3600 exposures');
  const filters=['scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709','format=yuv420p'];
  const chapters=[];
  if(opt['hold-launch']){
    const slot=cuts.find(c=>c.id==='launch');
    const active=":enable='between(n,"+slot.start+","+(slot.end-1)+")'";
    // Review copy only. Keep the mezzanine frames completely clean for
    // the replacement. A chapter also lets the reviewer jump to the slot.
    const fonts=(process.env.WINDIR||'C:/Windows').replaceAll('\\','/').replace(':','\\:')+'/Fonts/';
    filters.push(...[
      'drawbox=x=96:y=62:w=290:h=84:c=0x061c29@0.90:t=fill',
      'drawbox=x=96:y=62:w=4:h=84:c=0xffcb8a:t=fill',
      "drawtext=fontfile='"+fonts+"segoeuib.ttf':text='LAUNCH   /   R7 SLOT':fontsize=22:fontcolor=0xffcb8a:x=119:y=79",
      "drawtext=fontfile='"+fonts+"segoeui.ttf':text='Temporary R6 footage':fontsize=19:fontcolor=0xf0fff9:x=119:y=110"
    ].map(f=>f+active));
    const meta=path.join(dest,'chapter.ffmeta');
    await writeFile(meta,';FFMETADATA1\n'+cuts.map(c=>'[CHAPTER]\nTIMEBASE=1/60\nSTART='+c.start+'\nEND='+c.end+'\ntitle='+
      (c.id==='launch'?'LAUNCH - R7 SLOT (temporary R6 footage)':c.id.toUpperCase())).join('\n')+'\n');
    chapters.push('-i',meta,'-map_chapters','2');
    await ff('-i',filename(slot.start+265),'-vf',filters.map(s=>s.replace(active,'')).join(','),'-frames:v','1','-q:v','2',path.join(dest,'launch-slot.jpg'));
  }
  await ff('-framerate','60','-start_number','0','-i',path.join(dir,'%05d.jpg'),'-frames:v','3600',
    '-vf',filters.join(','),
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-threads',String(Math.max(1,Math.min(16,parseInt(opt['video-threads'],10)||10))),'-preset','fast','-crf','15',
    '-g','120','-force_key_frames',cuts.map(x=>x.start/60).join(','),'-an',video);
  await ff('-i',video,'-i',mix,...chapters,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k','-t','60','-movflags','+faststart',
    '-metadata','title=Port Solana | 10 000 CE','-metadata','artist=Port Solana',movie);
  const info=await command('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,avg_frame_rate,nb_frames,duration,sample_rate,channels:format=duration,size','-of','json',movie]);
  const {streams,format}=JSON.parse(info.out),loudness=await stats(movie);
  await writeFile(json('delivery'),JSON.stringify({movie,streams,format,loudness,measured},null,2));
  console.log(movie,streams,format,loudness);
  if(+streams[0].nb_frames!==3600||+format.duration!==60||streams[0].avg_frame_rate!=='60/1'||Math.abs(+loudness.input_i+14)>.3)throw Error('Master check failed');
}

// Decode the delivered MP4, including the final fade. Sort inter-frame luma
// changes to expose foreground occlusions or flashes between planned cuts.
async function inspect(){
  const vf='scale=400:224,blackdetect=d=0.1:pix_th=0.08,freezedetect=n=-52dB:d=0.15,'+
    'signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-,fps=1/2,tile=5x6:padding=3';
  const {out,err}=await command('ffmpeg',['-hide_banner','-nostats','-y','-xerror','-threads','6','-i',movie,
    '-an','-vf',vf,'-q:v','2','-update','1',path.join(dest,'tour.jpg')]);
  const changes=Array.from(out.matchAll(/YDIF=([\d.]+)/g),([,d],i)=>({frame:i,change:+d})).sort((a,b)=>b.change-a.change);
  const planned=cuts.slice(1).map(c=>c.start);
  const hardCuts=planned.slice(1,-1); // fades on the two optical cards
  const extra=changes.slice(0,hardCuts.length).filter(e=>!hardCuts.includes(e.frame));
  const lowMotion=Array.from(err.matchAll(/freeze_start: ([\d.]+)/g),m=>+m[1]).filter(t=>t>.48&&t<59.12&&Math.abs(t-planned[0]/fps)>.6&&Math.abs(t-planned.at(-1)/fps)>.6);
  const dark=Array.from(err.matchAll(/black_start:([\d.]+)/g),m=>+m[1]).filter(t=>t>.48&&t<59.12&&Math.abs(t-planned[0]/fps)>.6&&Math.abs(t-planned.at(-1)/fps)>.6);
  // A tiny moving star on a near-black card falls below the scene-motion
  // threshold. Test those spans separately for actual repeated frames.
  const cardHolds=lowMotion.filter(t=>t*fps<planned[0]||t*fps>=planned.at(-1));
  const freezes=lowMotion.filter(t=>!cardHolds.includes(t));
  for(const t of cardHolds){
    const start=Math.round(t*fps);
    if(!changes.some(e=>e.frame>start&&e.frame<=start+10&&e.change>.001))freezes.push(t);
  }
  const report={decoded:changes.length,planned,extra,freezes,dark,cardHolds,largest:changes.slice(0,20)};
  await writeFile(json('inspection'),JSON.stringify(report,null,2));
  if(extra.length)console.warn('Review unexpected transitions',extra);
  if(changes.length!==count||freezes.length||dark.length)throw Error('Check the decoded image sequence in inspection.json');
  console.log('Verified '+changes.length+' frames. Contact sheet saved to '+path.join(dest,'tour.jpg'));
}
