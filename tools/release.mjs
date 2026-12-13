// Freeze exactly one build for all capture, movement, load and gate checks.
// Each invocation gets its own directory unless --out is supplied.
import {mkdir,copyFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import {options,root} from './harness.mjs';
const opt=options(),stamp=new Date().toISOString().replace(/[:.]/g,'-');
const dir=path.resolve(opt.out==='out/engine/shots'?'out/engine/run-'+stamp:opt.out);
const binary=path.join(dir,'PortSolana.html');
await mkdir(dir,{recursive:true});
async function run(name,args=[],verbose=true){
  const proc=spawn(process.execPath,['tools/'+name+'.mjs',...args],{
    cwd:root,stdio:['ignore',verbose?'inherit':'ignore','inherit'],windowsHide:true
  });
  const code=await new Promise((resolve,reject)=>{proc.once('error',reject);proc.once('exit',resolve)});
  if(code!==0){console.error(name,'returned',code);process.exitCode=1}
  return code===0
}
console.log('Verification directory',dir);
if(!opt.file&&!await run('build'))throw Error('Build failed');
await copyFile(typeof opt.file==='string'?path.resolve(opt.file):path.join(root,'dist/PortSolana.html'),binary);
const file=['--file',binary];
const args=[...file,'--perf','--warm','10','--quiet',String(opt.quiet||120),'--params','quality=high&drs=0','--out',dir];
await run('test-depth',[...file,'--out',dir]);
if(!await run('test-decals',[...file,'--out',dir]))console.warn('Review first decal');
await run('shoot',[...args,'--shots','all,rain_street_night,downtown_aerial,golden_hour_avenue'],false);
await run('drive',opt.align?[...args,'--align']:args);
await run('bench',args,false);
await run('audit',[dir,'--gate']);
await run('report',[dir]);
await run('test-engine',[...file,'--w','1280','--h','720']);
await run('test-weather',[...file,'--out',dir]);
await run('test-restore',[...file,'--w','1280','--h','720','--cycles','2','--warm','1','--out',path.join(dir,'restore')]);
await run('memory',[...file,'--shots','rain_street_night']);
