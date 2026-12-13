import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readdir,readFile,writeFile,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {gpuLock,hostSummary,foreignLoad} from './gpu.mjs';
import {gpuLease,withGpuBrowser,exclusivePending} from './gpu-lease.mjs';

const preRoll=hostSummary([{endMs:51,cpuPct:21,foreignTicks:{5831:71200}},
  {endMs:102,cpuPct:27,foreignTicks:{5831:5000}}]);
assert.equal(preRoll.cpuPct,24);
assert.equal(preRoll.otherBrowserMs,7.62);

if(process.send){
  const lock=await gpuLease({dir:process.argv[2],mode:process.argv[3].includes('reader')?'shared':'exclusive'});
  const release=process.argv[3].startsWith('hold')?once(process,'message'):null;
  process.send('acquired');
  if(release)await release;
  if(process.argv[3]!=='abandon')await lock.release();
  process.disconnect()
}else{
  const usage=foreignLoad([
    {endMs:50,foreignTicks:{11:80000,22:40000}},
    {endMs:100,foreignTicks:{11:79999,22:1}},{endMs:1000}
  ]);
  assert.equal(usage.foreignPct,2);assert.equal(usage.peakBurstMs,8);
  assert.equal(usage.exceedsShare,false);assert.equal(usage.exceedsBurst,false);
  assert.equal(usage.competing[1].gpuMs,4.0001);
  assert.equal(usage.bursts.at(-1).gpuMs,.0001);
  assert.ok(foreignLoad([{endMs:100,foreignTicks:{1:10001,2:10000}}]).exceedsShare);
  assert.ok(foreignLoad([{endMs:60000,foreignTicks:{1:80001}}]).exceedsBurst);
  assert.equal(foreignLoad([{endMs:1000}]).foreignPct,0);
  console.log('Passed 2% and 8 ms GPU policy boundaries, summed PIDs and sub-millisecond activity.');
  const samples=[
    {endMs:200,cpuPct:20,queue:0,availableMiB:13000,pagesInSec:0,otherBrowserMs:0},
    {endMs:900,cpuPct:80,queue:7,availableMiB:11000,pagesInSec:24,otherBrowserMs:123},
    {endMs:1000,cpuPct:60,queue:3,availableMiB:12000,pagesInSec:10,otherBrowserMs:27}
  ];
  const stalls=[{atMs:110,ms:30},{atMs:950,ms:110}];
  const summary=hostSummary(samples,stalls);
  assert.equal(summary.cpuPct,66);
  assert.equal(stalls[0].hostWindow.peakCpuPct,20);
  assert.deepEqual(stalls[1].hostWindow,{peakCpuPct:80,peakQueue:7,minFreeMiB:11000,peakPagesInSec:24,otherBrowserMs:150});
  const root=await mkdtemp(join(tmpdir(),'ps-gpu-test-')),dir=join(root,'test');
  const spawn=mode=>fork(import.meta.filename,[dir,mode],{windowsHide:true});
  const lock=await gpuLease({dir,mode:'exclusive'});
  const [owner]=await readdir(dir);
  const metadata=JSON.parse(await readFile(join(dir,owner)));
  assert.equal(metadata.pid,process.pid);
  assert.ok(Number.isFinite(Date.parse(metadata.timestamp)));
  // Process startup can exceed half a second on a shared workstation.
  // Establish actual queue order before testing FIFO and mutual exclusion.
  async function queued(child,mode){
    const deadline=Date.now()+15000;
    while(Date.now()<deadline){
      const entries=await readdir(dir+'.wait').catch(e=>{if(e.code!=='ENOENT')throw e;return []});
      if(entries.some(name=>Number(name.split('-')[1])===child.pid&&(!mode||name.split('-')[2]===mode)))return;
      if(child!==process)assert.equal(child.exitCode,null,'Waiter exited before queueing');
      await delay(25)
    }
    assert.fail('No queue ticket for PID '+child.pid)
  }
  const second=spawn('release');
  let claimed=false;
  second.on('message',()=>claimed=true);
  const exit=once(second,'exit');
  await queued(second);
  await delay(5);
  assert.equal(claimed,false);
  const third=spawn('release'),newerExit=once(third,'exit');
  const order=[];
  second.on('message',()=>order.push('second'));third.on('message',()=>order.push('third'));
  await queued(third);
  assert.equal((await readdir(dir+'.wait')).length,3);
  await lock.release();assert.equal((await exit)[0],0);
  assert.equal((await newerExit)[0],0);
  assert.ok(claimed);assert.deepEqual(order,['second','third']);
  const reader=await gpuLease({dir});
  const other=spawn('reader');
  assert.equal((await once(other,'exit'))[0],0,'Shared leases should overlap');
  const writer=spawn('release'),done=once(writer,'exit');
  await queued(writer);
  assert.equal(await exclusivePending(dir),true);
  const later=spawn('reader'),last=once(later,'exit'),sequence=[];
  writer.on('message',()=>sequence.push('writer'));later.on('message',()=>sequence.push('reader'));
  await queued(later);
  await delay(250);
  assert.deepEqual(sequence,[]);
  await reader.release();
  await Promise.all([done,last]);
  assert.deepEqual(sequence,['writer','reader']);
  // Three consecutive writers. Every waiting reader, even a late arrival
  // queued behind writer 3, must start before writer 2. The next cohort
  // starts after writer 2 and before writer 3.
  const first=await gpuLease({dir,mode:'exclusive'});
  const hold=async mode=>{
    const child=spawn('hold-'+mode);
    let acquired=false;
    const started=once(child,'message').then(()=>{acquired=true});
    const exit=once(child,'exit');
    await queued(child);
    return {started,get active(){return acquired},async release(){
      child.send('release');assert.equal((await exit)[0],0)
    }}
  };
  const w2=await hold('writer'),w3=await hold('writer');
  const a=await hold('reader'),b=await hold('reader');
  const local=gpuLease({dir});
  await queued(process,'shared');
  assert.ok(!w2.active&&!w3.active&&!a.active&&!b.active);
  await first.release();
  const batch=await local;
  await Promise.all([a.started,b.started]);
  assert.ok(!w2.active&&!w3.active);
  assert.equal(await batch.writerWaiting(),false);
  assert.equal(await batch.writerWaiting(0),true);
  await delay(60);
  assert.equal(await batch.writerWaiting(40),true);
  const c=await hold('reader');
  await a.release();await b.release();
  assert.ok(!w2.active&&!w3.active&&!c.active);
  await batch.release();await w2.started;
  assert.ok(!w3.active&&!c.active);
  await w2.release();await c.started;
  assert.ok(!w3.active);
  await c.release();await w3.started;await w3.release();
  console.log('Passed alternating reader cohorts, FIFO writers and two-minute shared grace.');
  let closed=0;
  await assert.rejects(withGpuBrowser(async()=>({close:async()=>closed++}),async()=>delay(100),
    {dir,mode:'exclusive',limitMs:40}),/Exclusive GPU lease reached/);
  assert.equal(closed,1);
  await assert.rejects(withGpuBrowser(async()=>({close:async()=>closed++}),async()=>new Promise(()=>{}),
    {dir,mode:'exclusive',limitMs:15}),/Exclusive GPU lease reached/);
  assert.equal(closed,2);
  assert.equal(await exclusivePending(dir),false);
  const abandoned=spawn('abandon');
  assert.equal((await once(abandoned,'exit'))[0],0);
  await mkdir(dir+'.wait',{recursive:true});
  await writeFile(join(dir+'.wait','1000000000000-'+abandoned.pid+'-stale'),'test');
  const stale=await gpuLock(dir);
  assert.equal((await readdir(dir)).length,1);
  await stale.release();
  // Crash after taking the claim, while its JSON is still incomplete.
  await mkdir(dir);await writeFile(join(dir,abandoned.pid+'-'+Date.now()+'-partial.lock'),'{');
  const reclaimed=await gpuLock(dir);
  await reclaimed.release();await rmdir(root);
  console.log('Passed shared overlap, writer preference, expiry, FIFO, release, stale waiter, dead PID and incomplete owner file recovery.')
}
