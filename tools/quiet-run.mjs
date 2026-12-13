// Qualify the host before opening a browser. No timing samples are removed
// or retried. The initial GPU counter checks are archived alongside the test.
import {setTimeout as sleep} from 'node:timers/promises';
import {mkdir,writeFile,readFile,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {options,root} from './harness.mjs';
import {gpuLock,preflight} from './gpu.mjs';
import {coldSuite} from './test-cold.mjs';

const opt=options();
if(!opt.from||!opt.out||opt.out==='out/engine/shots')throw Error('Name a frozen --from directory and a new --out');
const out=path.resolve(opt.out),from=path.resolve(opt.from),file=path.join(out,'PortSolana.html');
const hash=createHash('sha256').update(await readFile(path.join(from,'PortSolana.html'))).digest('hex');
if(hash!==JSON.parse(await readFile(path.join(from,'build.json'),'utf8')).sha256)throw Error('Input hash mismatch');
await mkdir(out);
for(const f of ['build.json','PortSolana.html'])await copyFile(path.join(from,f),path.join(out,f));
if(opt.sweep)await writeFile(path.join(out,'release-audit.json'),'{"enabled":true}');
const attempts=[],limit=Number(opt.windows||4);
let admitted=false;
for(let i=0;i<limit&&!admitted;i++){
  if(i)await sleep(45000);
  const lease=await gpuLock();
  try{
    for(let check=0;check<3&&!admitted;check++){
      const usage=await preflight();
      // Optional A/B condition only for scheduling before launch. Host CPU
      // never alters the contention verdict, measured clocks or release rule.
      const maxStartCpu=Number(opt['start-cpu']||100);
      admitted=!usage.exceedsShare&&!usage.exceedsBurst&&
        (!opt['start-cpu']||usage.host.cpuPct<=maxStartCpu);
      attempts.push({i,check,at:new Date().toISOString(),waitMs:lease.waitMs,maxStartCpu,admitted,usage});
      await writeFile(path.join(out,'preflight.json'),JSON.stringify(attempts,null,2));
      console.log('Preflight',i,check,usage.foreignPct,usage.peakBurstMs,usage.host.cpuPct,admitted?'admitted':'busy')
    }
    if(!admitted)continue;
    if(opt.cold){
      const rows=await coldSuite({file,out},lease.expiresAt);
      if(rows.length!==2||rows.some(s=>s.contended!==false||s.scale!==1||s.live.length!==10||
          s.errors.length||s.issues.length||s.pageErrors.length))process.exitCode=1
    }else{
      process.argv=[process.execPath,'tools/shoot.mjs','--gate',...(opt.sweep?[]:['--gate-only']),'--perf','--quiet',String(opt.quiet??15),...(opt['check-ready']?['--check-ready']:[]),'--file',file,'--out',out];
      await import('./shoot.mjs')
    }
  }finally{await lease.release()}
}
if(!admitted)throw Error('The host did not reach the requested preflight limits. No timed run started.');
if(!opt.cold){
  const status=spawnSync(process.execPath,['tools/audit.mjs',out,'-','--gate'],{cwd:root,stdio:'inherit',windowsHide:true});
  if(status.status!==0)process.exitCode=1
}
