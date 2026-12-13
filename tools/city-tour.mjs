// Shared-lease, fixed-step certified City Tour camera. One warm scene across
// location checks and camera passes. Jobs are local JSON shot descriptions.
import {withBrowser} from './harness.mjs';
import {readFile,writeFile,mkdir,stat,readdir,rename} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';
const dir='out/uiaudio/tour',build={file:'dist/PortSolana.html',sha256:'1c074c4e6aa281625931b114c939913c6629431797a0e912ec79f97ae5226319'};
const digest=data=>createHash('sha256').update(data).digest('hex');
if(digest(await readFile(build.file))!==build.sha256)throw Error('Certified HTML changed');
const count=10000;
let folder;
const filename=n=>path.join(folder,String(n).padStart(5,'0')+'.jpg');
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

const save=(name,data)=>writeFile(dir+'/'+name+'.json',JSON.stringify(data,null,1));
const params='bench=1&reel=1&dt=0.016666666666666666&cam=750,865,-1640,108,500,583&time=18.2&seed=1&quality=high&drs=0&scale=1&weather=clear&nohud=1&blur=0';
let running=true;
while(running){
await withBrowser({w:1920,h:1080,perf:false},async({page,base,gpu,lease})=>{
  if(lease.mode!=='shared')throw Error('Expected reader');
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,260));errors.push(m.text().slice(0,500))}});
  const response=await page.goto(base+build.file+'?'+params,{waitUntil:'domcontentloaded',timeout:360000});
  const browserSha256=digest(await response.body());
  if(browserSha256!==build.sha256)throw Error('Wrong build in Edge');
  await page.waitForFunction(()=>window.__REEL__?.step||window.__FATAL__,null,{timeout:360000,polling:140});
  const info=await page.evaluate(()=>{
    const g=__GAME__;g.time.paused=true;g.debug.fixed=true;
    if(window.__FATAL__)throw Error(window.__FATAL__);
    const clean=v=>JSON.parse(JSON.stringify(v,(k,d)=>typeof d==='object'&&d!==null&&(d.isObject3D||d.isMaterial)?undefined:d));
    const train=g.vehicles.trains[0],line=train.line;
    return {shots:[...g.debug.shots].map(([k,v])=>[k,v.pos,v.target,v.time]),boot:window.__BOOT__,
      footprints:g.buildings.footprints,bridges:clean(g.buildings.skyBridges),train:{keys:Object.keys(train),lineKeys:Object.keys(line),length:line.length,car:train.cars[0].position.toArray()},
      edges:g.city.airways.edges.filter(e=>e.kind==='corridor').map(e=>[e.id,e.tier,e.speed,e.length,e.points]),
      size:[g.renderer.domElement.width,g.renderer.domElement.height],lens:Object.keys(g.render.reel||{}),errors:g.errors};
  });
  await save('site',{build,browserSha256,params,gpu,...info});
  console.log('Ready',browserSha256,info.size,info.lens,info.footprints.length,info.bridges.length);
  let active=Date.now();
  while(Date.now()-active<300000){
    const files=(await readdir(dir)).filter(f=>/^job[-0-9a-z]+\.json$/.test(f)).sort();
    if(await lease.writerWaiting())return;
    if(!files.length){await delay(450);continue}
    const f=files[0];
    await rename(dir+'/'+f,dir+'/ran-'+f);
    const job=JSON.parse(await readFile(dir+'/ran-'+f));
    if(job.stop){running=false;return}
    const start=Date.now(),id=job.name,begin=errors.length;
    folder=dir+'/'+(job.master?'frames':'scout/'+id);
    await mkdir(folder,{recursive:true});
    const {server,seen,endpoint}=await receive();
    const trace={id,job,build,browserSha256,params,lease:lease.mode,start,shots:[],errors:[]};
    try{
      const {capture}=await import('./tour-camera.mjs?v='+start);
      if(job.sound){
        const {music}=await import('./tour-music.mjs?v='+start);
        const [dl,mix]=await Promise.all([page.waitForEvent('download',{timeout:180000}),page.evaluate(music,job)]);
        await dl.saveAs(dir+'/'+id+'.wav');trace.mix=mix;
      }else{
        for(const c of job.cuts){
          console.log(id,c.id,'start',seen.size);
          const data=await page.evaluate(capture,{c,endpoint,master:!!job.master});
          trace.shots.push(data);
          console.log(id,c.id,'end',seen.size,((Date.now()-start)/1000).toFixed(2));
          await save(id,trace);
        }
      }
    }catch(e){trace.fault=String(e.stack);console.error(trace.fault.slice(0,500))}
    finally{
      server.closeAllConnections();server.close();trace.seconds=(Date.now()-start)/1000;trace.written=seen.size;
      trace.errors=errors.slice(begin);trace.done=true;await save(id,trace);
      console.log('Done',id,trace.seconds,trace.written,trace.errors.length);active=Date.now();
    }
  }
  running=false;
});
}
