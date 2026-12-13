import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir='out/uiaudio/tour/';
const file=process.argv[2]??'tour-picture.mp4',paths=JSON.parse(readFileSync(dir+'paths.json'));
const proc=spawn('ffmpeg',['-hide_banner','-nostdin','-nostats','-threads','12','-i',dir+file,'-an','-vf',
  'blackdetect=d=0:pic_th=0.985:pix_th=0.024,freezedetect=n=-60dB:d=0.25,scale=192:108:flags=area,format=gray','-fps_mode','passthrough','-f','rawvideo','pipe:1']);
const result=once(proc,'exit');
let logs='',pixels=192*108,prev,buf=Buffer.alloc(0);
proc.stderr.on('data',d=>logs+=d);
const data=[],hashes=new Set(),cuts=new Set(paths.map(c=>c.start));
for await(const d of proc.stdout){
  buf=Buffer.concat([buf,d]);
  while(buf.length>=pixels){
    const frame=buf.subarray(0,pixels);buf=buf.subarray(pixels);
    const hash=createHash('md5').update(frame).digest('hex');hashes.add(hash);
    let sum=0,diff=0,nearBlack=0;
    for(let j=0;j<pixels;j++){
      sum+=frame[j];if(frame[j]<7)nearBlack++;
      if(prev)diff+=Math.abs(frame[j]-prev[j]);
    }
    data.push({n:data.length,cut:cuts.has(data.length),luma:sum/pixels,black:nearBlack/pixels,motion:diff/pixels});
    prev=frame;
  }
}
if((await result)[0])throw Error(logs.slice(-1000));
const motion=data.filter(x=>!x.cut);
const stats={file,frames:data.length,uniqueLuma:hashes.size,meanLumaRange:[Math.min(...data.map(x=>x.luma)),Math.max(...data.map(x=>x.luma))],dark:data.filter(x=>x.black>=.985).map(x=>x.n),
  frozen:motion.filter(x=>x.motion===0).map(x=>x.n),
  minDiff:Math.min(...motion.map(x=>x.motion)),events:logs.split('\n').filter(s=>/black_start|freeze_(start|duration|end)/.test(s)),
  ranges:paths.map((c,i)=>{const seq=motion.filter(x=>x.n>c.start&&x.n<(paths[i+1]?.start??5400)).sort((a,b)=>b.motion-a.motion);
    const jump=seq.filter(x=>x.n>=c.start+3&&x.n<5397).map(x=>[x.n,x.motion/Math.max(.12,(data[x.n-1].motion+data[x.n+1].motion)/2),x.motion]).sort((a,b)=>b[1]-a[1]);
    return {id:c.id,peakFrame:seq[0].n,maxDiff:seq[0].motion,minDiff:seq.at(-1).motion,outliers:jump.filter(x=>x[1]>2.85&&x[2]>4.2).slice(0,12)};
  })};
writeFileSync(dir+'luma.json',JSON.stringify(data));
writeFileSync(dir+'scan.json',JSON.stringify(stats,null,1));
console.log(stats.frames,stats.uniqueLuma,stats.events.slice(0,3),stats.dark.length,stats.frozen.length,stats.meanLumaRange);
for(const c of stats.ranges)console.log(c.id,c.peakFrame,c.maxDiff.toFixed(2),c.minDiff.toFixed(4),c.outliers.map(a=>a[0]));
