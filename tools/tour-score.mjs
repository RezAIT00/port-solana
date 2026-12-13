import {withBrowser} from './harness.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {music} from './tour-music.mjs';
const dir='out/uiaudio/tour/',read=n=>JSON.parse(readFileSync(dir+n+'.json'));
const [take='selectC',name='score']=process.argv.slice(2);
const cuts=read('paths'),market=read(take).shots.find(x=>x.id==='bazaar'),start=cuts.find(x=>x.id==='bazaar').start;
const thunder=market.events.filter(e=>e.frame>=0).map(e=>({t:(start+e.frame)/60+e.delay,frame:start+e.frame,range:e.range}));
if(!thunder.length)throw Error('Missing storm cue');
await withBrowser({w:800,h:450,perf:false},async({page,base})=>{
  page.on('console',m=>console.log(m.type(),m.text().slice(0,180)));
  await page.goto(base+dir+'monitor.html');
  console.log('Tour music scene running');
  const [dl,mix]=await Promise.all([page.waitForEvent('download',{timeout:320000}),page.evaluate(music,{cuts,thunder}).then(data=>{console.log("Rendered",data.frames);return data})]);
  await dl.saveAs(dir+name+'.wav');
  writeFileSync(dir+name+'.json',JSON.stringify(mix,null,2));
  console.log(name,mix.frames,mix.thunder);
});