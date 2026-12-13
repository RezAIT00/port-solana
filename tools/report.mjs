// Offline performance ledger. Rebuild from the JSON emitted by shoot and bench.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const priorSweep=process.argv.includes('--prior-sweep');
const isolated=process.argv.includes('--isolated'),compare=process.argv.includes('--compare')||priorSweep;
const [folder='out/engine/verified',routes=folder,...rechecks]=process.argv.slice(2).filter(s=>s!=='--isolated'&&s!=='--compare'&&s!=='--prior-sweep');
async function json(file){return JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''))}
const captures=await json(path.join(folder,'report.json'));
const bench=routes==='-'?{segments:[]}:await json(path.join(routes,compare?'report.json':'bench.json'));
if(compare){
  if(!priorSweep&&bench.build?.sha256!==captures.build?.sha256)throw Error('Camera sweep used a different build');
  bench.segments=bench.shots
}
function row(s){
  if(!s.draws)throw Error('No measurements for '+s.shot+' '+(s.error||''));
  return {name:(s.shot||s.segment).replace(/[^a-zA-Z0-9 _-]/g,''),isolation:s.contended?'Contended':s.perfLocked&&s.contended===false?'Locked, within browser GPU limits':'Unverified',fps:s.fps,low1:s.low1,calls:s.calls,triangles:s.triangles,draws:s.draws,
    usage:s.contention?.policy?{pct:s.contention.foreignPct,ms:s.contention.foreignMs,peak:s.contention.peakBurstMs}:null,
    slowest:s.slowest,drawPeaks:s.peakDrawMs,p99:s.p99Ms,over50:s.over50,uploadPeak:s.distributions?.bytes?.max,links:s.distributions?.links?.sum,updates:s.modules,stalls:s.stalls?.length,gate:s.frameGate,
    gpuPasses:s.distributions?.gpu_frame?['shadow','scene','post'].map(k=>k+' '+(s.distributions['gpu_'+k]?.mean??'–')+' ms').join(' · '):null,
    cpu:s.cpuMs,gpu:s.gpuMs,scale:s.scale,errors:(s.errors?.length||0)+(s.pageErrors?.length||0)}
}
const shots=captures.shots.map(row),segments=bench.segments.map(row);
try{shots.unshift(row(await json(path.join(folder,'drive.json'))))}catch(e){if(e.code!=='ENOENT')throw e}
const repeats=[];
let priorShots=false;
for(const folder of rechecks){
  const report=await json(path.join(folder,'report.json'));
  priorShots ||= captures.build?.sha256!==report.build?.sha256;
  if(isolated){
    const p=new URLSearchParams(report.params);
    if(report.width!==1920||report.height!==1080||p.get('quality')!=='high'||p.get('drs')!=='0')continue;
    for(const s of report.shots){
      if(!s.draws||!s.perfLocked||s.contended!==false||s.live?.length!==10||s.scale!==1||
        s.error||s.errors?.length||s.issues?.length||s.pageErrors?.length)continue;
      const item=row(s);
      item.isolation+=' · separate build'+(p.get('trace')==='1'?' · draw tracing on':'');
      repeats.push(item)
    }
  }else{
    if(compare)try{repeats.push(row(await json(path.join(folder,'drive.json'))))}catch(e){if(e.code!=='ENOENT')throw e}
    repeats.push(...report.shots.map(row))
  }
}
const earlier=captures.build&&bench.build&&bench.build.sha256!==captures.build.sha256;
const high=new URLSearchParams(captures.params||'').get('quality')||'high';
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Port Solana · GPU review</title>
<style>
*{box-sizing:border-box}
html,body{padding:0;margin:0}
body{font:13px/1.38 var(--font-sans,system-ui);color:var(--foreground,#193741);font-variant-numeric:tabular-nums}
header,nav,footer{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:5px}
nav{padding:2px;background:var(--secondary,#e5eeef);border-radius:8px}
button{border:0;background:none;color:inherit;cursor:pointer;font:inherit;border-radius:6px;text-align:left;padding:5px 10px}
button[aria-pressed=true]{background:var(--card,white);box-shadow:0 1px 3px #0002;font-weight:600}
#rows{margin:8px 0}
.row{display:grid;width:100%;grid-template-columns:minmax(144px,1.5fr) minmax(80px,2fr) repeat(2,minmax(53px,.6fr)) minmax(43px,.45fr) minmax(70px,.81fr);align-items:center;gap:7px;border-bottom:1px solid var(--border,#dce6e7);border-radius:0;padding:6px 0;text-align:right}
.row>span:first-child{text-align:left;white-space:normal}
.gate>span:first-child{font-weight:650}
.gate>span:first-child::before{content:'◆ ';color:var(--chart-2,#27877c);font-size:10px}
button.row:hover,button.row.active{background:var(--accent-surface,#e7f4f4)}
.rail{height:9px;position:relative;background:var(--secondary,#e6eeef);border-radius:2px}
.rail i{position:absolute;inset:0 auto 0 0;border-radius:2px;background:var(--chart-2,#27877c)}
.rail i.avg{opacity:.31}
.unverified .rail i{background:var(--muted-foreground,#78888c)}
.rail b{position:absolute;height:14px;top:-2px;background:var(--muted-foreground,#688);width:1px;opacity:.84}
small,footer,.labels{color:var(--muted-foreground,#546e77);font-size:11.5px}
.low{color:var(--warning-foreground,#ae5015);font-weight:650}
.rail i.missed{background:var(--warning-foreground,#dd883a)}
#extra{margin-top:9px}
#detail{padding:16px;background:var(--secondary,#eff5f4);border-radius:var(--radius,9px)}
#detail div{display:flex;justify-content:space-between;margin-top:4px}
#detail p{margin:5px 0;font-size:12px}
#detail[hidden]{display:none}
@media(max-width:530px){.row{grid-template-columns:1.7fr .65fr .58fr .49fr .72fr;font-size:11px;gap:4px}.row span:nth-child(2){display:none}footer{font-size:11px}}
</style></head><body>
<header><nav><button id="photos" aria-pressed="true">Shots and drive</button><button id="runs" aria-pressed="false">${compare?(earlier?'Earlier sweep':'18 cameras'):earlier?'Earlier routes':'Moving routes'}</button><button id="again" aria-pressed="false">${compare?'Earlier builds':isolated?'Isolated references':priorShots?'Earlier shots':'Rechecks'}</button></nav>
<small>Edge · RTX 5090 · ${captures.width} × ${captures.height} · ${['low','medium','high','ultra'].includes(high)?high:'high'}</small></header>
<div id="rows"></div>
<footer><span>Solid bars mark 1% lows. Faint bars mark averages.</span><span>Vertical marker at 55 fps</span></footer>
<div id="extra"><small>Select a row for per-module draws, frame timing and the longest frame.</small></div><div id="detail" hidden></div>
<script>
const data=${JSON.stringify([shots,segments,repeats]).replaceAll("<","\\u003c")};
const get=s=>document.getElementById(s);
function show(mode){
  const rows=data[mode],max=Math.max(...rows.map(x=>x.fps),60);
  get('photos').setAttribute('aria-pressed',!mode);get('runs').setAttribute('aria-pressed',mode===1);
  get('again').hidden=data[2].length===0;get('again').setAttribute('aria-pressed',mode===2);
  get('runs').hidden=data[1].length===0;
  get('detail').hidden=true;
  const gated=mode===0&&rows[0]?.name==='seabreeze_60s';
  const context=gated?'◆ Release tests. ':mode===2?'Separate records. ':mode===1&&${compare}?${JSON.stringify((earlier?'Earlier build. ':'')+'Shared scene across '+segments.length+' cuts. ')}:'';
  get('extra').firstElementChild.textContent=context+(rows.every(x=>x.isolation.startsWith('Locked'))?'Locked, within browser GPU limits. ':'* Gray bars are contended or unverified. ')+'Select a row for detail.';
  const columns=mode===1&&!${compare}?'Route':'View';
  get('rows').innerHTML='<div class="row labels"><span>'+columns+'</span><span></span><span>Avg fps</span><span>1% low</span><span>Calls</span><span>Triangles</span></div>';
  rows.forEach(x=>{
    const item=document.createElement('button');item.className='row';
    if(gated&&['seabreeze_60s','rain_street_night','downtown_aerial'].includes(x.name))item.classList.add('gate');
    if(!x.isolation.startsWith('Locked'))item.classList.add('unverified');
    const failed=x.gate===false||x.low1<55;
    item.innerHTML='<span>'+x.name.replaceAll('_',' ')+(x.isolation.startsWith('Locked')?'':' *')+'</span><span class="rail"><i class="avg" style="width:'+100*x.fps/max+'%"></i><i class="'+(failed?'missed':'')+'" style="width:'+100*x.low1/max+'%"></i><b style="left:'+5500/max+'%"></b></span><span>'+x.fps.toFixed(2)+'</span><span class="'+(failed?'low':'')+'">'+x.low1.toFixed(2)+'</span><span>'+x.calls+'</span><span>'+x.triangles.toLocaleString('en-US')+'</span>';
    item.onclick=()=>{
      document.querySelectorAll('.active').forEach(b=>b.classList.remove('active'));
      item.classList.add('active');const detail=get('detail');detail.hidden=false;
      detail.innerHTML='<strong>'+x.name+'</strong> · '+x.isolation+'<p>Mean CPU '+x.cpu+' ms · GPU '+(x.gpu??'—')+' ms · scale '+x.scale+'</p><small>Average update time · final frame calls / triangles and shadow calls / triangles</small>';
      for(const [k,m] of Object.entries(x.draws)){
        const line=document.createElement('div');line.innerHTML='<span>'+k+' '+(x.updates[k]??'–')+' ms</span><span>'+m.calls+' / '+m.triangles.toLocaleString('en-US')+' &nbsp; + &nbsp; '+m.shadowCalls+' / '+m.shadowTriangles.toLocaleString('en-US')+'</span>';detail.append(line)
      }
      if(x.p99!=null){
        const p=document.createElement('p');
        p.textContent='p99 '+x.p99+' ms · '+x.over50+' over 50 ms · '+x.links+' links · '+(x.uploadPeak/1048576).toFixed(2)+' MiB peak geometry';
        detail.append(p)
      }
      if(Object.keys(x.drawPeaks||{}).length){
        const p=document.createElement('p');
        p.textContent='Longest draw in ms · '+Object.entries(x.drawPeaks).sort((a,b)=>b[1]-a[1]).map(([key,t])=>key+' '+t).join(' · ');
        detail.append(p)
      }
      if(x.usage){
        const p=document.createElement('p');
        p.textContent='Other browser GPU work '+x.usage.ms+' ms · '+x.usage.pct+'% of sample · peak burst '+x.usage.peak+' ms';detail.append(p)
      }
      if(x.gpuPasses){
        const p=document.createElement('p');p.textContent='Mean GPU time · '+x.gpuPasses;detail.append(p)
      }
      if(x.slowest){
        const p=document.createElement('p'),f=x.slowest;
        p.textContent=(x.stalls==null?'':x.stalls+' frames over 25 ms · ')+'Longest frame '+f.ms+' ms · CPU '+f.cpu+' ms · Scene '+f.scene+' ms · Post '+f.post+' ms';
        detail.append(p)
      }
      detail.scrollIntoView({block:'nearest'})
    };
    get('rows').append(item)
  })
}
get('photos').onclick=()=>show(0);get('runs').onclick=()=>show(1);get('again').onclick=()=>show(2);show(0)
</script></body></html>`;
await writeFile(path.join(folder,'metrics.html'),html);
