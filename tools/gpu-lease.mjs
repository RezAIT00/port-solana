// Phase-fair cross-process leases. Writers queue FIFO. Every shared request
// behind a writer joins the cohort immediately after the first such writer.
// Once the cohort opens, arrivals queue behind the next writer. Ticket sort
// order also protects older versions of the harness still draining the queue.
import {mkdir,readdir,stat,writeFile,readFile,rmdir,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

export const gpuDirectory=path.join(tmpdir(),'port-solana-gpu');
export const maxLeaseMs=360000;
export const readerSliceMs=120000;
const legacy=new Map();
const transient=e=>['ENOENT','ENOTEMPTY','EEXIST','EPERM','EBUSY','EACCES'].includes(e.code);
function alive(pid){
  try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}
}
async function removeFile(file){
  for(let i=0;;i++)try{return await unlink(file)}catch(e){
    if(e.code==='ENOENT')return;
    if(!transient(e)||i>=20)throw e;
    await sleep(20)
  }
}
// mkdir is the atomic claim. Never unlink a successor's owner file.
async function claim(dir,role){
  for(;;){
    try{await mkdir(dir)}catch(e){
      if(!transient(e))throw e;
      try{
        const file=(await readdir(dir)).find(n=>n.endsWith('.lock'));
        const pid=Number(file?.split('-')[0]);
        if(pid?!alive(pid):Date.now()-(await stat(dir)).mtimeMs>30000){
          if(file)await removeFile(path.join(dir,file));
          await rmdir(dir)
        }
      }catch(err){if(!transient(err))throw err}
      await sleep(20+Math.random()*20);continue
    }
    const file=path.join(dir,process.pid+'-'+Date.now()+'-'+randomUUID()+'.lock');
    const release=async()=>{
      await removeFile(file);
      await rmdir(dir).catch(e=>{if(!transient(e))throw e})
    };
    try{await writeFile(file,JSON.stringify({pid:process.pid,timestamp:new Date().toISOString(),
      tool:path.basename(process.argv[1]||'node'),role}),{flag:'wx'})}
    catch(e){await release();throw e}
    return release
  }
}
const ticketTime=name=>Number(name.split('-')[0].split('r').at(-1));
const writerTicket=name=>!name.includes('-shared-')&&alive(Number(name.split('-')[1]));
async function enqueue(dir,mode){
  // Serialize only ticket publication. Sleeping processes cannot publish a
  // backdated ticket after a later process already began its browser run.
  const done=await claim(dir+'.register','registration');
  try{
    const queue=dir+'.wait';
    for(;;){
      await mkdir(queue,{recursive:true});
      try{
        const entries=await readdir(queue);
        const sequence=entries.reduce((n,s)=>Math.max(n,(ticketTime(s)||0)+1),Date.now());
        const writer=mode==='shared'&&entries.sort().find(writerTicket);
        // '123-<writer>' < '123r<arrival>-<reader>' < '124-<writer>'.
        // The real arrival time is retained for queue status and admission.
        const position=writer?writer.split('-')[0]+'r'+sequence:sequence;
        const name=position+'-'+process.pid+'-'+mode+'-'+randomUUID();
        await writeFile(path.join(queue,name),JSON.stringify({pid:process.pid,mode,
          timestamp:new Date().toISOString(),tool:path.basename(process.argv[1]||'node')}),{flag:'wx'});
        if(writer){
          // If this writer released while publishing, a later writer could
          // already have observed an empty queue. Re-enqueue behind it.
          try{await stat(path.join(queue,writer))}
          catch(e){
            await removeFile(path.join(queue,name));
            if(!transient(e))throw e;
            continue
          }
        }
        return name
      }catch(e){if(!transient(e))throw e;await sleep(20)}
    }
  }finally{await done()}
}
export async function exclusivePending(dir=gpuDirectory,minimumMs=0,phaseStart=0){
  const queue=dir+'.wait';
  const entries=await readdir(queue).catch(e=>{if(e.code!=='ENOENT')throw e;return []});
  const before=Date.now()-minimumMs;
  return phaseStart<=before&&entries.some(n=>ticketTime(n)<=before&&writerTicket(n))
}
export async function gpuLease({mode='shared',dir=gpuDirectory,limitMs=maxLeaseMs,signal}={}){
  if(!['shared','exclusive'].includes(mode))throw Error('Expected shared or exclusive GPU mode');
  const outer=legacy.get(dir);
  if(outer)return {...outer,release:async()=>{}}; // legacy tools that wrap withBrowser
  const started=Date.now(),queue=dir+'.wait',name=await enqueue(dir,mode);
  let unlock,timer,released,controller=new AbortController();
  const release=()=>released??=(async()=>{
    clearTimeout(timer);await unlock?.();
    await removeFile(path.join(queue,name));
    await rmdir(queue).catch(e=>{if(!transient(e))throw e})
  })();
  try{
    let logged=0;
    for(;;){
      signal?.throwIfAborted();
      let blockers=0;
      for(const entry of await readdir(queue)){
        if(entry>=name)continue;
        const pid=Number(entry.split('-')[1]);
        if(!pid||!alive(pid)){await removeFile(path.join(queue,entry));continue}
        if(mode==='exclusive'||!entry.includes('-shared-'))blockers++
      }
      if(!blockers)break;
      if(Date.now()-logged>30000){
        console.error('Port Solana GPU '+mode+' waiting for '+blockers+' earlier lease(s)');logged=Date.now()
      }
      await sleep(150,undefined,{signal})
    }
    // Preserve *.lock as a CPU-simulation pause signal and for older watchers.
    if(mode==='exclusive')unlock=await claim(dir,mode);
    const granted=Date.now(),budget=Math.min(maxLeaseMs,Math.max(1,Number(limitMs)||maxLeaseMs));
    if(unlock){
      timer=setTimeout(()=>controller.abort(new Error('Exclusive GPU lease reached '+budget+' ms. Split the capture.')),budget);
      timer.unref()
    }
    return {mode,waitMs:granted-started,expiresAt:unlock?granted+budget:Infinity,
      signal:controller.signal,release,
      // A writer already queued during the previous benchmark must not
      // evict this entire cohort after its first shot.
      writerWaiting:(minimumMs=readerSliceMs)=>exclusivePending(dir,minimumMs,granted)}
  }catch(e){await release();throw e}
}
// Always close the browser before releasing the ticket, including on expiry.
// A lease timeout never steals a live GPU context from another process.
export async function withGpuBrowser(launch,run,options={}){
  const lease=await gpuLease(options);
  let rejectDeadline;
  const deadline=new Promise((_,reject)=>{rejectDeadline=reject});
  let browser,closing;
  const close=()=>{if(browser)return closing??=browser.close()};
  const expire=()=>rejectDeadline(lease.signal.reason);
  try{
    browser=await launch();
    lease.signal.throwIfAborted();
    lease.signal.addEventListener('abort',expire,{once:true});
    // A long-running recorder can be awaiting unrelated work (e.g. an
    // upload to a local encoder). Expiry still drains its Edge context.
    const result=await Promise.race([run(browser,lease),deadline]);
    lease.signal.throwIfAborted();
    return result
  }finally{
    lease.signal.removeEventListener('abort',expire);
    try{await close()}finally{await lease.release()}
  }
}
// Inspect the queue without touching any ticket. Useful for teams deciding
// when to start a long simulation or a continuous reel.
export async function leaseStatus(dir=gpuDirectory){
  const read=folder=>readdir(folder).catch(e=>{if(e.code!=='ENOENT')throw e;return []});
  const queue=dir+'.wait',held=(await read(dir)).find(n=>n.endsWith('.lock'));
  const active=held?Number(held.split('-')[0]):0;
  const rows=[];let behindWriter=false;
  for(const name of (await read(queue)).sort()){
    const [,pid,kind]=name.split('-'),since=ticketTime(name);
    const data=await readFile(path.join(queue,name),'utf8').catch(()=>null);
    if(!data||!alive(Number(pid)))continue;
    let tool=data;
    try{tool=JSON.parse(data).tool}catch{}
    const writer=kind!=='shared';
    const state=writer&&active===Number(pid)?'running':behindWriter||writer||active?'waiting':'shared';
    rows.push({tool,pid:Number(pid),mode:writer?'exclusive':'shared',state,
      secondsSinceRequest:Math.max(0,Math.floor((Date.now()-since)/1000))});
    behindWriter||=writer
  }
  return rows
}
if(import.meta.main)console.table(await leaseStatus());
// Source compatibility for older outer gpuLock()/withBrowser() wrappers.
export async function gpuLock(dir=gpuDirectory){
  const lease=await gpuLease({mode:'exclusive',dir});
  legacy.set(dir,lease);
  return {...lease,async release(){legacy.delete(dir);await lease.release()}}
}
