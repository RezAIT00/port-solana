import {watchBounds,flushBounds} from './board.mjs';
import {monitor} from './gpu.mjs';
import {withGpuBrowser} from './gpu-lease.mjs';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import path from 'node:path';

export const root=fileURLToPath(new URL('../',import.meta.url));
export function options(){
  const args=process.argv.slice(2),o={w:1920,h:1080,warm:4,seconds:5,params:'',out:'out/engine/shots'};
  while(args.length){
    const key=args.shift().replace(/^--/,'');
    o[key]=args.length&&!args[0].startsWith('--')?args.shift():true;
  }
  return o
}
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.wasm':'application/wasm'};
// Module workers have no access to a document import map. Package the same
// two owner modules that the offline builder includes in its worker source.
// Optional acceleration must never mask a missing main module's HTTP error.
async function withWorker(html){
  try{
    const {build}=await import('esbuild'),vendor=path.join(root,'vendor/three');
    const {outputFiles}=await build({absWorkingDir:root,entryPoints:['src/core/resident-worker.js'],
      target:'es2022',bundle:true,format:'iife',platform:'browser',write:false,minify:true,logLevel:'silent',
      alias:{'three/addons':path.join(vendor,'examples/jsm'),three:path.join(vendor,'build/three.module.js')}});
    const source=outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
    return html.toString('utf8').replace('<script type="module"',()=>'<script id="ps-residents" type="application/octet-stream">'+
      source+'</script>\n<script type="module"')
  }catch(e){console.warn('Resident worker unavailable. Using synchronous generation.',e.message.slice(0,140));return html}
}
export async function serve(){
  const server=createServer(async(req,res)=>{
    try{
      const {pathname,searchParams}=new URL(req.url,'http://localhost');
      const name=decodeURIComponent(pathname);
      const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
      if(!file.startsWith(path.resolve(root)+path.sep))throw new Error();
      let data=await readFile(file);
      if(file===path.join(root,'index.html')&&!searchParams.has('only')&&searchParams.get('workers')!=='0'&&
        searchParams.get('wardrobes')!=='0')data=await withWorker(data);
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(data)
    }catch{res.writeHead(404);res.end('Not found')}
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  return server
}
const edgeArgs=['--enable-precise-memory-info','--disable-gpu-vsync','--disable-frame-rate-limit','--use-angle=d3d11','--enable-gpu',
  '--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'];
async function edge(opt){
  let last;
  for(const headless of [true,false]){
    let browser;
    try{
      browser=await chromium.launch({channel:'msedge',headless,args:headless?edgeArgs:[...edgeArgs,'--window-position=-32000,-32000']});
      const page=await browser.newPage({viewport:{width:+opt.w,height:+opt.h},deviceScaleFactor:1});
      const gpu=await page.evaluate(()=>{
        const gl=document.createElement('canvas').getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
        return ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      });
      if(!/NVIDIA/i.test(gpu))throw new Error('NVIDIA WebGL2 required. Got '+gpu);
      return {browser,page,gpu,headless}
    }catch(e){last=e;await browser?.close();console.error(e.message)}
  }
  throw last
}
export async function withBrowser(opt,callback){
  const mode=opt.perf&&opt.perf!=='0'&&!opt['no-perf']?'exclusive':'shared';
  let ctx;
  return withGpuBrowser(async()=>{ctx=await edge(opt);return ctx.browser},async(browser,lease)=>{
    let server,meter;
    try{
      watchBounds(ctx.page);server=await serve();
      if(opt.trackGpu)meter=await monitor(browser,lease.mode==='exclusive'?lease:null,opt);
      const base='http://127.0.0.1:'+server.address().port+'/';
      const file=opt.file&&(opt.file===true?path.join(root,'dist/PortSolana.html'):path.resolve(opt.file));
      const build=file?{file,sha256:createHash('sha256').update(await readFile(file)).digest('hex')}:null;
      const settings={build,warm:+opt.warm,seconds:+opt.seconds,params:opt.params,leaseMode:lease.mode};
      return await callback({...ctx,base,meter,lease,url:file?pathToFileURL(file).href:base+'index.html',settings})
    }finally{meter?.close();server?.closeAllConnections();server?.close();await flushBounds()}
  },{mode,signal:opt.signal})
}
const watchers=new WeakMap();
export function watchModules(page,errors){
  watchBounds(page);
  const old=watchers.get(page);
  if(old){page.off('response',old.response);page.off('requestfailed',old.failed)}
  const script=req=>req.resourceType()==='script'||/\.m?js(?:[?#]|$)/i.test(req.url());
  const report=(req,cause)=>{
    const message='Module load failed ('+cause+') '+req.url();
    if(!errors.includes(message))errors.push(message)
  };
  const response=res=>{
    if(res.status()>=400&&script(res.request()))report(res.request(),'HTTP '+res.status())
  };
  const failed=req=>{
    if(script(req))report(req,req.failure()?.errorText||'network failure')
  };
  watchers.set(page,{response,failed});
  page.on('response',response);page.on('requestfailed',failed)
}

export async function load(ctx,opt,shot,afterReady){
  const {page,url}=ctx,errors=[],pageErrors=[],warnings=[];
  watchModules(page,errors);
  let lastPhase;
  const capture=msg=>{
    const type=msg.type(),txt=msg.text();
    if(type==='debug'&&txt.startsWith('[boot] '))lastPhase=txt.slice(7);
    if(type==='error')errors.push(txt);
    if(type==='warning'&&warnings.length<30&&!warnings.includes(txt))warnings.push(txt);
  };
  page.removeAllListeners('console');page.removeAllListeners('pageerror');
  page.on('console',capture);page.on('pageerror',err=>pageErrors.push(err.stack||err.message));
  const params=new URLSearchParams(opt.params);params.set('bench','1');
  if(opt.only)params.set('only',opt.only);
  if(shot)params.set('shot',shot);
  if(opt.cam)params.set('cam',opt.cam);
  const t=Date.now();
  const timeout=+opt.timeout||300000;
  try{
    await page.goto(url+'?'+params,{waitUntil:'domcontentloaded',timeout});
    await page.waitForFunction(()=>window.__READY__||window.__FATAL__,null,{timeout:Math.max(1,timeout-(Date.now()-t))});
    const fatal=await page.evaluate(()=>window.__FATAL__);if(fatal)throw new Error(fatal)
  }catch(e){
    let timer;
    const live=await Promise.race([page.evaluate(()=>({
      steps:window.__BOOT__?.steps,parallel:window.__BOOT__?.parallel,
      uploads:window.__GAME__?.render.uploads?.stats,frames:window.__STATS__?.frames,
      lost:window.__GAME__?.renderer.getContext().isContextLost(),
      stage:document.querySelector('#stage')?.textContent
    })).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500)})]);
    clearTimeout(timer);
    throw new Error([e.message,'Last boot checkpoint '+(lastPhase||'none'),JSON.stringify(live),...errors,...pageErrors].join('\n'))
  }
  const readyMs=Date.now()-t;
  if(afterReady)await afterReady();
  await page.waitForTimeout(Math.max(0,1000*opt.warm-(Date.now()-t-readyMs)));
  const boot=await page.evaluate(()=>window.__BOOT__);
  return {shot:shot||'cam',params:params.toString(),boot,readyMs,errors,pageErrors,warnings}
}
const round=n=>Math.round(n*100)/100;
export async function measure(page,seconds=5){
  const {samples,stats,live,issues,heapMiB}=await page.evaluate(async seconds=>{
    const g=window.__GAME__;
    await g.yieldFrame();
    if(window.__STATS__.slowDraws)window.__STATS__.slowDraws.length=0;
    g.profiler.startSample();
    await new Promise(r=>setTimeout(r,seconds*1000));
    const heap=performance.memory?.usedJSHeapSize;
    Object.assign(window.__STATS__,{meter:g.render.meter?.stats,uploads:g.render.uploads?.stats,badBounds:g.debug.badBounds});
    return {samples:g.profiler.stopSample(),stats:window.__STATS__,live:g.modules.map(m=>m.name),issues:g.errors,
      heapMiB:heap==null?null:Math.round(heap/1048576)}
  },+seconds);
  return summarize(samples,stats,live,issues,heapMiB)
}
export function summarize(samples,stats,live,issues,heapMiB){
  const n=samples.length;if(!n)throw new Error('No rendered frames');
  const mean=(key)=>samples.reduce((s,v)=>s+(v[key]||0),0)/n;
  const tail=samples.map(s=>s.ms).sort((a,b)=>b-a).slice(0,Math.ceil(n*.01));
  const modules=Object.fromEntries(Object.keys(stats.modules).map(k=>[k,round(mean(k))]));
  const worst=samples.reduce((a,b)=>b.ms>a.ms?b:a);
  let elapsed=0;
  const stalls=[];
  for(const sample of samples){
    elapsed+=sample.ms;
    if(sample.stall){sample.stall.atMs=round(elapsed);stalls.push(sample.stall)}
  }
  const distributions={};
  function summary(key,values){
    if(!values.length)return;
    const ordered=values.sort((a,b)=>a-b);
    const sum=ordered.reduce((a,b)=>a+b,0);
    distributions[key]={n:values.length,sum:round(sum),mean:round(sum/ordered.length),
      p99:round(ordered[Math.floor(.99*ordered.length)]),max:round(ordered.at(-1))}
  }
  for(const pass of ['frame','shadow','scene','post'])
    summary('gpu_'+pass,samples.filter(v=>v.gpuPass===pass).map(v=>v.gpuElapsed));
  for(const key of [...live,'bindMs','storageMs','tex','storage','buf','bytes','calls','triangles','uploadMs','links','syncs','asyncTransfers','syncMs','pmrem','pmremMs','shadowCalls','shadowTriangles','shadow','scene','post','render','cpu','ms'])
    summary(key,samples.map(s=>s[key]).filter(Number.isFinite));
  const slowest=Object.fromEntries(Object.entries(worst).filter(([k,v])=>typeof v==='number').map(([k,v])=>[k,v==null?null:round(v)]));
  const avg=1000/mean('ms'),low=1000*tail.length/tail.reduce((a,b)=>a+b);
  const p99Ms=distributions.ms.p99,over50=samples.filter(s=>s.ms>50).length;
  const over2MiB=samples.reduce((count,s)=>count+Number(s.bytes>2097152),0);
  return {frames:n,over2MiB,fps:round(avg),low1:round(low),p99Ms,over50,frameGate:avg>=60&&low>=55&&p99Ms<20&&!over50,stalls,distributions,
    frameMs:round(mean('ms')),cpuMs:round(mean('cpu')),gpuMs:distributions.gpu_frame?.mean??(stats.gpuMs==null?null:round(mean('gpu'))),
    calls:Math.round(mean('calls')),triangles:Math.round(mean('triangles')),scale:stats.scale,
    peakDrawMs:Object.fromEntries(Object.entries(stats.peakDrawMs||{}).map(([name,t])=>[name,round(t)])),
    meter:stats.meter,uploads:stats.uploads,badBounds:stats.badBounds,heapMiB,textures:stats.textures,geometries:stats.geometries,programs:stats.programs,modules,draws:stats.draws,slowest,slowDraws:stats.slowDraws,live,issues}
}
