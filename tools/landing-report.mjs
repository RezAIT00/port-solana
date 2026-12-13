import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile,mkdir,rename,stat} from 'node:fs/promises';
import path from 'node:path';
import {appendEntry} from './board.mjs';
import {areaBudget} from './budgets.mjs';
import {root} from './harness.mjs';
import {standard} from './standard.mjs';
const latest=path.join(root,'out/engine/integration/latest.json');
const read=async file=>JSON.parse(await readFile(file,'utf8'));
export const owners=['materials','env','world/city','world/buildings','nature','vehicles','characters','gameplay','ui','audio'];
export async function revisions(){
  const all={};
  for(const area of owners){
    const dir=path.join(root,'src',area),hasher=createHash('sha256');
    for(const name of (await readdir(dir,{recursive:true})).sort()){
      if(!name.endsWith('.js'))continue;
      hasher.update(name).update(await readFile(path.join(dir,name)))
    }
    const module=path.basename(area);
    const board=['ui','audio'].includes(module)?'uiaudio':module;
    all[module]={code:hasher.digest('hex').slice(0,14),board:(await stat(path.join(root,'docs/board',board+'.md'))).mtimeMs}
  }
  return all
}
// Calls and triangles can peak on different frames. Never add independent
// maxima of eye and shadow passes. Each inclusive maximum is one real frame.
export function checkBudgets(views){
  const flags={},global=[],rows=[];
  for(const view of views){
    if(Math.max(view.calls,view.maxCalls??0)>2500||Math.max(view.triangles,view.maxTriangles??0)>8e6)global.push(view.name);
    for(const [owner,[callBudget,triangleBudget]] of Object.entries(areaBudget(view.name))){
      if(callBudget===undefined)continue;
      const peaks=view.ownerPeaks?.[owner];
      let calls=peaks?.calls??0,triangles=peaks?.triangles??0;
      let visibleCalls=peaks?.visibleCalls??0,visibleTriangles=peaks?.visibleTriangles??0;
      for(const table of [view.draws,view.peakDraws]){
        const d=table?.[owner];if(!d)continue;
        calls=Math.max(calls,d.calls+(d.shadowCalls??0));
        triangles=Math.max(triangles,d.triangles+(d.shadowTriangles??0));
        visibleCalls=Math.max(visibleCalls,d.calls);
        visibleTriangles=Math.max(visibleTriangles,d.triangles)
      }
      if(calls<=callBudget&&triangles<=triangleBudget)continue;
      (flags[owner]??=[]).push(view.name);
      rows.push({owner,view:view.name,visible:visibleCalls>callBudget||visibleTriangles>triangleBudget,
        visibleCalls,visibleTriangles,calls,triangles,callBudget,triangleBudget})
    }
  }
  return {flags,global,rows}
}
export async function notify(folder,tag,versions,changed,code=0){
  const data=await read(path.join(folder,'survey.json')).catch(error=>{
    if(error.code==='ENOENT')throw Error('Camera survey failed before first frame. Exit '+code+' in '+folder);
    throw error
  });
  const {flags,global,rows}=checkBudgets(data.views);
  const errors=data.errors.length+data.pageErrors.length+data.views.reduce((n,v)=>n+v.issues.length,0);
  const ok=code===0&&!errors&&data.views.length===standard.length&&data.views.every(v=>v.live.length===10);
  const summary={tag,versions,changed,ok,build:data.build,errors,warnings:data.warnings.length,global,flags,rows};
  const body=JSON.stringify(summary,null,2);
  await writeFile(path.join(folder,'audit.json'),body);
  if(ok){
    await mkdir(path.dirname(latest),{recursive:true});
    const prior=await read(latest).catch(e=>{if(e.code!=='ENOENT')throw e});
    if(!prior||prior.tag<tag){
      const tmp=latest+'.'+process.pid+'.tmp';await writeFile(tmp,body);await rename(tmp,latest)
    }
  }
  const link=path.relative(path.join(root,'docs/board'),folder).replaceAll('\\','/')+'/';
  const note='**Integration · '+tag.slice(11,16).replace('-',':')+' UTC · '+changed.join(', ')+'** '+data.views.length+'/18 views, '+errors+' errors, '+data.warnings.length+' warnings, '+(global.length?'global overage '+global.join(', '):'no global overages')+'. '+
    Object.entries(flags).map(([k,v])=>'**'+k+'** '+v.join(', ')).join(' · ')+
    ' [Shadow-inclusive flags]('+link+'audit.json) · [per-area draws]('+link+'survey.md).';
  await appendEntry('engine','integration-'+tag,note);
  console.log(note);
  if(!ok)throw Error('Integration audit incomplete or errors recorded')
}
