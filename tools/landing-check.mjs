// A short independent frame-budget sweep on a single frozen release snapshot.
// Retain shadow-inclusive maxima separately from the final-frame owner table.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {options,withBrowser} from './harness.mjs';
import {notify} from './landing-report.mjs';
import {survey} from './survey.mjs';
const opt=options(),out=path.resolve(opt.out);
const manifest=JSON.parse(await readFile(path.join(out,'build.json'),'utf8'));
if(!manifest.versions)throw Error('Build with release-audit.json enabled');
Object.assign(opt,{perf:true,trackGpu:true,shots:'all',frames:64,params:'quality=high&drs=0',
  file:path.join(out,'PortSolana.html'),warm:1.5,seconds:1.5});
await withBrowser(opt,async ctx=>{
  if(ctx.settings.build.sha256!==manifest.sha256)throw Error('Wrong build for landing');
  const result=await survey(opt,ctx);
  const peaks=result.views.map(({name,calls,triangles,maxCalls,maxTriangles})=>({name,calls,triangles,maxCalls,maxTriangles}));
  await writeFile(path.join(out,'maxima.json'),JSON.stringify(peaks,null,2));
  await notify(out,manifest.tag,manifest.versions,[opt.label||'Landing '+manifest.id.slice(0,8)]);
  console.log(peaks.filter(r=>r.name==='terraces_street'||r.name==='orbital_port_launch'||r.maxTriangles>8000000||r.maxCalls>2500))
})
