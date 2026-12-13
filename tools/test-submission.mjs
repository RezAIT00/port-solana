// Break down scene submission on a single fixed camera. These instrumented
// passes deliberately do not produce certifiable frame rates.
import {options,withBrowser,load} from './harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const opt=options(),out=path.resolve(opt.out);
Object.assign(opt,{perf:true,trackGpu:true,warm:10,w:1920,h:1080,params:'quality=high&drs=0'});
await mkdir(out,{recursive:true});
await withBrowser(opt,async ctx=>{
  const {page}=ctx,name=opt.shot||'rain_street_night';
  const meta=await load(ctx,opt,name);
  const graph=await page.evaluate(()=>{
    const g=__GAME__,s=g.scene,r=g.renderer,gl=r.getContext();
    const graph={objects:0,automatic:0,visible:0,skinned:0,opaque:0};
    s.traverse(o=>{graph.objects++;if(o.matrixAutoUpdate)graph.automatic++});
    s.traverseVisible(o=>{graph.visible++;if(o.isSkinnedMesh)graph.skinned++;if(o.material&&!o.material.transparent)graph.opaque++});
    // Group opaque materials by their already linked program only within
    // their existing group and render order. Keep the stock final tiebreakers.
    const m=new WeakMap();
    const program=o=>{
      let key=m.get(o.material);
      if(key===undefined){key=r.properties.get(o.material).currentProgram?.id??-1;m.set(o.material,key)}
      return key
    };
    const grouped=(a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||program(a)-program(b)||
      a.material.id-b.material.id||a.materialVariant-b.materialVariant||a.z-b.z||a.id-b.id;
    let row=null;
    const wrap=(o,k,id,accept=()=>true)=>{
      const fn=o[k];
      o[k]=function(){
        if(!row||!accept(arguments[0]))return fn.apply(this,arguments);
        const t=performance.now();
        const value=fn.apply(this,arguments);
        row[id]+=performance.now()-t;
        row[id+'Count']++;
        return value
      }
    };
    wrap(r,'render','scene',scene=>scene===s);
    wrap(s,'updateMatrixWorld','world');
    wrap(r,'renderBufferDirect','draw');
    wrap(r.shadowMap,'render','shadow');
    wrap(gl,'useProgram','switches');
    wrap(gl,'bindTexture','binds');
    const zero=()=>({scene:0,world:0,draw:0,shadow:0,switches:0,binds:0,
      worldCount:0,drawCount:0,shadowCount:0,switchesCount:0,bindsCount:0,sceneCount:0});
    window.readSubmission=async (batch,frames)=>{
      r.setOpaqueSort(batch?grouped:null);
      for(let i=0;i<20;i++)await g.yieldFrame();
      const data=[];
      for(let i=0;i<frames;i++){
        row=zero();
        const start=performance.now();
        await g.yieldFrame();
        row.ms=performance.now()-start;
        row.calls=__STATS__.calls;
        row.triangles=__STATS__.triangles;
        data.push(row)
      }
      row=null;
      return data
    };
    return graph
  });
  const runs=[];
  for(const grouped of [false,true,true,false]){
    await ctx.meter.start();
    const rows=await page.evaluate(batch=>readSubmission(batch,200),grouped);
    const health=await ctx.meter.end(null,'submission');
    const summary={};
    for(const key of Object.keys(rows[0])){
      const values=rows.map(row=>row[key]).sort((a,b)=>a-b);
      summary[key]={mean:+(values.reduce((a,b)=>a+b)/values.length).toFixed(3),p99:+values[Math.ceil(values.length*.99)-1].toFixed(3)}
    }
    const run={grouped,summary,...health,rows};runs.push(run);
    await writeFile(path.join(out,'submission.json'),JSON.stringify({settings:ctx.settings,meta,graph,runs},null,2));
    console.log(grouped,summary.scene,summary.world,summary.draw,summary.switchesCount,summary.ms,health.contended,health.host.cpuPct);
    await page.screenshot({path:path.join(out,'pass'+runs.length+'.png')})
  }
  console.log(graph);
  if(meta.errors.length||meta.pageErrors.length)process.exitCode=1
})
