export {gpuLock,gpuDirectory} from './gpu-lease.mjs';
import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

// Read counters in one helper process per run. Starting a fresh PowerShell
// process for each sample would itself be a source of CPU and disk stalls.
async function reader(){
  if(process.platform!=='win32')throw Error('Windows GPU Engine counters unavailable');
  const script=await readFile(new URL('./gpu-usage.ps1',import.meta.url),'utf8');
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true});
  const output=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  let failure='';
  child.stderr.on('data',chunk=>failure+=chunk);
  child.on('error',e=>failure=e.message);child.stdin.on('error',e=>failure=e.message);
  return {
    async sample(){
      let timeout;
      try{
        child.stdin.write('read\n');
        const line=await Promise.race([output.next(),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('Windows GPU counter timeout')),20000)
        })]);
        if(line.done)throw Error(failure||'Windows GPU counter reader exited');
        return JSON.parse(line.value)
      }finally{clearTimeout(timeout)}
    },
    close(){child.stdin.end()}
  }
}
// Preflight before launching a gate. With an exclusive lease and no browser
// yet, every browser counter is foreign. A dirty preflight yields the lease
// without running the workload. It never filters an actual measured sample.
export async function preflight(durationMs=4000){
  const source=await reader();
  try{
    let last=await source.sample();
    const begin=Date.now(),rows=[];
    do{
      await sleep(samplePeriodMs);
      const current=await source.sample(),foreignTicks={};
      for(const [id,ticks] of Object.entries(current)){
        if(!Number.isFinite(ticks))continue;
        const diff=ticks-(last[id]||0);if(diff>0)foreignTicks[id]=diff
      }
      rows.push({endMs:Date.now()-begin,foreignTicks,...current.machine});
      last=current
    }while(Date.now()-begin<durationMs);
    return {...foreignLoad(rows),host:hostSummary(rows)}
  }finally{source.close()}
}
// Associate the complete counter window(s) overlapping each stalled frame.
// This is a coarse correlation, never sole evidence of what caused a stall.
export function hostSummary(timeline,stalls=[]){
  if(!timeline?.length)return;
  const summarize=rows=>{
    const values=k=>rows.map(r=>r[k]).filter(Number.isFinite);
    const peak=k=>values(k).length?Math.max(...values(k)):undefined;
    const free=values('availableMiB');
    return {peakCpuPct:peak('cpuPct'),peakQueue:peak('queue'),minFreeMiB:free.length?Math.min(...free):undefined,
      peakPagesInSec:peak('pagesInSec'),otherBrowserMs:+rows.reduce((sum,r)=>sum+(r.otherBrowserMs??Object.values(r.foreignTicks||{}).reduce((a,b)=>a+b,0)/10000),0).toFixed(2)}
  };
  let total=0,weight=0;
  for(const [i,r] of timeline.entries()){
    if(!Number.isFinite(r.cpuPct))continue;
    const dt=r.endMs-(timeline[i-1]?.endMs||0);
    total+=r.cpuPct*dt;weight+=dt
  }
  for(const stall of stalls){
    const overlap=timeline.filter((r,i)=>r.endMs>=stall.atMs-stall.ms&&(timeline[i-1]?.endMs||0)<stall.atMs);
    if(overlap.length)stall.hostWindow=summarize(overlap)
  }
  return {samples:timeline.length,cpuPct:weight?+(total/weight).toFixed(1):undefined,...summarize(timeline)}
}
// GPU Engine supplies a cumulative count in 100 ns ticks. Treat a single
// PID's work between consecutive reads as one burst. Never infer smaller
// bursts by dividing a large delta by a long polling interval.
export const samplePeriodMs=50;
export function foreignLoad(rows){
  const byPid=new Map(),bursts=[];
  let total=0,peak=0,longest=0,end=0;
  for(const row of rows){
    const span=row.endMs-end;
    longest=Math.max(span,longest);
    for(const [pid,ticks] of Object.entries(row.foreignTicks||{})){
      if(!Number.isFinite(ticks)||ticks<=0)continue;
      const entry=byPid.get(pid)||{ticks:0,peak:0};
      total+=ticks;peak=Math.max(peak,ticks);entry.ticks+=ticks;
      entry.peak=Math.max(entry.peak,ticks);byPid.set(pid,entry);
      bursts.push({pid:+pid,fromMs:end,toMs:row.endMs,gpuMs:ticks/10000})
    }
    end=row.endMs
  }
  const competing=Array.from(byPid,([pid,r])=>({pid:+pid,gpuMs:r.ticks/10000,peakBurstMs:r.peak/10000}));
  const exceedsShare=total>end*200,exceedsBurst=peak>80000;
  return {policy:'foreign-browser-2pct-8ms',windowMs:end,samples:rows.length,
    targetPollMs:samplePeriodMs,longestPollMs:longest,foreignMs:total/10000,
    foreignPct:end?+(total/(100*end)).toFixed(6):null,peakBurstMs:peak/10000,
    exceedsShare,exceedsBurst,competing,bursts}
}
export async function monitor(browser,lock,opt){
  let source,previous,failure,interval,pending,active,own,quietWaitMs=0;
  let timeline,startMs,completed;
  const budget=1000*(opt.quiet===true?120:Number(opt.quiet)||0);
  try{
    const cdp=await browser.newBrowserCDPSession();
    const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
    await cdp.detach();
    own=processInfo.find(p=>p.type.toLowerCase()==='gpu')?.id;
    if(!own)throw Error('Edge GPU process ID unavailable');
    // Shared launches can involve many simultaneous shader compilers. Start
    // visual-only telemetry after load, before the first sample boundary.
    if(lock)source=await reader()
  }catch(e){failure=e.message}
  async function read(){
    if(failure)return;
    try{
      source??=await reader();
      const reading=await source.sample(),next=reading;
      if(previous&&active){
        let otherBrowserMs=0;const foreignTicks={};
        for(const [pid,ticks] of Object.entries(next)){
          if(!Number.isFinite(ticks)||+pid===own)continue;
          const delta=Math.max(0,ticks-(previous[pid]||0)),ms=delta/10000;
          if(delta>0){foreignTicks[pid]=delta;active[pid]=(active[pid]||0)+ms;otherBrowserMs+=ms}
        }
        if(timeline)timeline.push({endMs:Date.now()-startMs,...reading.machine,foreignTicks,otherBrowserMs:+otherBrowserMs.toFixed(4)})
      }
      previous=next
    }catch(e){failure=e.message}
  }
  // Serialise reads, including the explicit boundary samples.
  const poll=()=>pending=(pending||Promise.resolve()).then(read);
  const initial=lock?poll():Promise.resolve();
  function other(){
    return Object.entries(active).filter(([,v])=>v>=1).map(([pid,v])=>({pid:+pid,gpuMs:+v.toFixed(2)}))
  }
  return {
    async quiet(){
      // Share the timeout across a multi-shot suite. Waiting the full
      // duration for every camera can starve other queued benchmark runs.
      if(quietWaitMs>=budget)return;
      await initial;
      const start=Date.now(),until=start+budget-quietWaitMs;
      let logged=0;
      do{
        active={};
        await sleep(1000);
        await poll();
        if(failure||!other().length)break;
        if(Date.now()-logged>10000){
          console.error('Waiting for active browser GPU work',other());logged=Date.now()
        }
      }while(Date.now()<until);
      quietWaitMs+=Date.now()-start;
      active=null
    },
    // Optional pre-roll for a periodic outside workload. Look for its
    // trailing edge before starting a full sample. No filtering is performed
    // after start(), even if another process resumes one frame later.
    async waitForGap(seconds){
      await initial;await poll();
      const begin=Date.now(),deadline=begin+seconds*1000;
      let busy=false,idleSince=0,seen=0;
      while(!failure&&Date.now()<deadline){
        active={};await sleep(105);await poll();
        const ms=Object.values(active).reduce((sum,value)=>sum+value,0);
        seen+=ms;busy||=ms>1;
        if(ms>=.05)idleSince=0;
        else if(!idleSince)idleSince=Date.now();
        if(busy&&idleSince&&Date.now()-idleSince>=100)break
      }
      active=null;
      return {waitMs:Date.now()-begin,sawBurst:busy,otherBrowserMs:+seen.toFixed(3)}
    },
    async start(){
      await poll();active={};startMs=Date.now();timeline=[];
      // Don't accumulate a backlog of reads if a busy host misses a poll.
      let reading=false;
      interval=setInterval(()=>{
        if(reading)return;
        reading=true;poll().finally(()=>{reading=false})
      },samplePeriodMs)
    },
    async end(report,label,stalls=[]){
      clearInterval(interval);await poll();
      const usage=foreignLoad(timeline||[]);
      const unavailable=failure||(!usage.windowMs?'No GPU counter interval':undefined);
      const contended=unavailable?null:usage.exceedsBurst||usage.exceedsShare;
      const contention={gpuPid:own,...usage,quietWaitMs,unavailable};
      const host=hostSummary(timeline,stalls);
      completed=timeline;
      if(host)host.windowMs=completed.at(-1).endMs;
      active=null;timeline=null;
      if(contended!==false)console.warn('WARNING',label,'contended or unverified. Excluded from release timing.',unavailable||usage.competing);
      if(report){
        report.contended=report.contended===true||contended===true?true:
          report.contended===null||contended===null?null:false;
        report.perfLocked=!!lock;
        report.lockWaitMs=lock?.waitMs||0;
      }
      return {contended,contention,host,perfLocked:!!lock,lockWaitMs:lock?.waitMs||0}
    },
    annotate(stalls){hostSummary(completed,stalls)},
    close(){clearInterval(interval);source?.close()}
  }
}
