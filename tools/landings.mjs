// Audits are shared visual runs. Record the exact source content at each
// accepted landing and coalesce changes while the previous suite is queued.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,stat,unlink} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import path from 'node:path';
import {owners,revisions,notify} from './landing-report.mjs';
import {options,root} from './harness.mjs';
const opt=options(),base=path.join(root,'out/engine/integration');
await mkdir(base,{recursive:true});
const latest=path.join(base,'latest.json');
const read=async f=>JSON.parse(await readFile(f,'utf8'));
async function run(tool,args){
  const task=spawn(process.execPath,['tools/'+tool+'.mjs',...args],{cwd:root,windowsHide:true,stdio:'inherit'});
  return await new Promise((resolve,reject)=>{task.once('error',reject);task.once('exit',resolve)})
}
async function audit(versions,changed){
  const tag=new Date().toISOString().replace(/[:.]/g,'-'),folder=path.join(base,tag);
  const file=path.join(folder,'PortSolana.html');
  if(await run('build',['--out',folder]))throw Error('Build failed');
  const after=await revisions();
  if(owners.some(k=>versions[path.basename(k)].code!==after[path.basename(k)].code))throw Error('Source changed during bundling');
  const code=await run('survey',['--file',file,'--shots','all','--frames','40','--timeout','300000','--out',folder]);
  return notify(folder,tag,versions,changed,code)
}
const watch=opt.watch===true||Number(opt.watch)>0;
const end=opt.watch===true?Infinity:Date.now()+Number(opt.watch||0)*60000;
const control=path.join(base,'watch.json'),stop=path.join(base,'stop');
const fileExists=file=>stat(file).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e});
if(opt.stop){
  if(await fileExists(control)){
    await writeFile(stop,'finish current suite\n');console.log('Stop requested at the next suite boundary')
  }else console.log('No integration watcher');
  process.exit(0)
}
// A local-only pipe is a process-owned lock, released by the OS on crashes.
// No messages are accepted. One watcher and a manual sweep never overlap.
const key=createHash('sha256').update(base.toLowerCase()).digest('hex').slice(0,16);
const pipe=process.platform==='win32'?'\\\\.\\pipe\\ps-landing-'+key:'\0ps-landing-'+key;
const guard=createServer(socket=>socket.destroy());
await new Promise((resolve,reject)=>{
  guard.once('error',e=>reject(e.code==='EADDRINUSE'?Error('A landing audit is already active'):e));
  guard.listen(pipe,resolve)
});
try{
  if(watch){
    await unlink(stop).catch(e=>{if(e.code!=='ENOENT')throw e});
    await writeFile(control,JSON.stringify({pid:process.pid,started:new Date().toISOString(),
      stop:'node tools/landings.mjs --stop'}))
  }
  let retryAt=0,failedKey,failures=0;
  do{
    if(watch&&await fileExists(stop))break;
    try{
      const previous=await read(latest).catch(e=>{if(e.code!=='ENOENT')throw e});
      const versions=await revisions();
      const changed=Object.keys(versions).filter(k=>!previous||versions[k].code!==previous.versions[k]?.code&&
        (!watch||versions[k].board!==previous.versions[k]?.board));
      if(changed.length||opt.force&&!watch){
        const current=JSON.stringify(versions);
        if(failedKey!==current){failures=0;retryAt=0}
        if(!watch||Date.now()>=retryAt&&failures<2){
          try{
            await audit(versions,changed.length?changed:['full audit']);
            failedKey=null;failures=0
          }catch(error){
            failedKey=current;failures++;retryAt=Date.now()+120000;
            throw error
          }
        }
      }
    }catch(error){
      if(!watch)throw error;
      console.error(new Date().toISOString(),error);
    }
    if(!watch||Date.now()>=end)break;
    await sleep(Math.min(30000,end-Date.now()))
  }while(Date.now()<end)
}finally{
  if(watch)for(const file of [control,stop])await unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e});
  guard.close()
}

