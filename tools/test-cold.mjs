import {options,withBrowser,load} from './harness.mjs';
import {gpuLock} from './gpu-lease.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

export async function coldSuite(opt,deadline=Infinity){
  if(!opt.file)throw Error('Specify a frozen game with --file');
  opt={...opt,params:'quality=high&drs=0',w:1920,h:1080,trackGpu:true,perf:true,warm:0};
  const dir=path.resolve(opt.out);
  await mkdir(dir,{recursive:true});
  const results=[];
  const shots=['android_closeup','terraces_street'];
  if(opt.shot&&!shots.includes(opt.shot))throw Error('Expected Android or Terraces for a cold startup check');
  for(const shot of opt.shot?[opt.shot]:shots){
    if(deadline-Date.now()<58000)break;
    // Start a new Edge process with a new temporary user profile per view.
    // Capture counter activity from before navigation through frame 30.
    await withBrowser(opt,async ctx=>{
      await ctx.meter.start();
      const meta=await load(ctx,opt,shot);
      const gpu=await ctx.meter.end(null,shot);
      const health=await ctx.page.evaluate(()=>({
        uploads:__GAME__.render.uploads.stats,
        live:__GAME__.modules.map(m=>m.name),issues:__GAME__.errors,badBounds:__GAME__.debug.badBounds,
        calls:__STATS__.calls,triangles:__STATS__.triangles,scale:__STATS__.scale
      }));
      const row={...ctx.settings,...meta,...gpu,...health,firstInteractiveMs:meta.boot?.interactiveMs};
      results.push(row);
      await writeFile(path.join(dir,'cold.json'),JSON.stringify(results,null,2));
      await ctx.page.screenshot({path:path.join(dir,shot+'.png')});
      console.log(shot,row.firstInteractiveMs,row.readyMs,row.contended,row.errors.length);
    })
  }
  return results
}
if(import.meta.main){
  const lease=await gpuLock();
  try{
    const opt=options();
    const results=await coldSuite(opt);
    if(results.length!==(opt.shot?1:2)||results.some(r=>r.contended!==false||r.scale!==1||r.live.length!==10||
       r.errors.length||r.issues.length||r.pageErrors.length))process.exitCode=1
  }finally{await lease.release()}
}
