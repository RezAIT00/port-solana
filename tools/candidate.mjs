// Freeze after admission. Work already enqueued by other owners may complete
// while this ticket waits, so measure the tree that actually reaches the GPU.
import {spawnSync} from 'node:child_process';
import {access,mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {gpuLock} from './gpu-lease.mjs';
import {options,root} from './harness.mjs';
const opt=options();
if(opt.publish&&opt.out==='out/engine/shots')throw Error('Supply the verified snapshot with --out');
const dir=path.resolve(opt.out==='out/engine/shots'?'out/engine/candidate-'+new Date().toISOString().replace(/[:.]/g,'-'):opt.out);
const file=path.join(dir,'PortSolana.html');
const programs=opt.programs?path.resolve(opt.programs):null;
const run=(tool,...args)=>{
  const res=spawnSync(process.execPath,[path.join(root,'tools',tool+'.mjs'),...args],{windowsHide:true,stdio:'inherit',cwd:root});
  if(res.status!==0)throw Error(tool+' failed with '+res.status)
};
await mkdir(dir,{recursive:true});
if(!opt.publish){
  if(await access(file).then(()=>true,e=>{if(e.code!=='ENOENT')throw e;return false}))
    throw Error('Keep camera, QA and reel inputs frozen. Use a new output directory.');
  if(opt.sweep)await writeFile(path.join(dir,'release-audit.json'),JSON.stringify({enabled:true}));
  const lease=await gpuLock();
  try{
    if(programs)await access(programs);
    run('build','--out',dir,...(programs?['--programs',programs]:[]));
    process.argv=[process.execPath,'tools/shoot.mjs','--perf','--gate','--quiet',String(opt.quiet??5),...(opt.align?['--align']:[]),'--file',file,'--out',dir];
    await import('./shoot.mjs')
  }finally{await lease.release()}
  // Cold starts need two fresh Edge processes. Never fit them into the
  // tail of a six-minute gate lease or truncate a startup measurement.
  if(opt.cold)run('quiet-run','--from',dir,'--out',path.join(dir,'cold'),'--cold')
}
run('audit',dir,'-','--gate');
if(opt.publish){
  const json=async name=>JSON.parse(await readFile(path.join(dir,name+'.json'),'utf8'));
  const manifest=await json('build'),report=await json('report'),drive=await json('drive'),bytes=await readFile(file);
  const digest=createHash('sha256').update(bytes).digest('hex');
  if(![manifest.sha256,report.build?.sha256,drive.build?.sha256].every(hash=>hash===digest)||
    !bytes.includes('<meta name="port-solana-build" content="'+manifest.id+'">')||
    ![drive,...report.shots].every(view=>view.contention?.policy==='foreign-browser-2pct-8ms'&&
      view.contended===false&&view.perfLocked&&view.contention.windowMs>0))throw Error('Missing release proof or build mismatch');
  const dist=path.join(root,'dist');
  await mkdir(dist,{recursive:true});
  for(const [name,body] of [['PortSolana.html',bytes],['build.json',JSON.stringify({...manifest,channel:'rc'},null,2)]]){
    const target=path.join(dist,name),temp=target+'.'+process.pid+'.tmp';
    await writeFile(temp,body);await rename(temp,target)
  }
  console.log('Published verified RC',manifest.id,'file',digest)
}
