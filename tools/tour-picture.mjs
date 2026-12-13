import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,stat} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {createHash} from 'node:crypto';
const root='out/uiaudio/tour/',cuts=JSON.parse(await readFile(root+'paths.json'));
const out=spawn('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-y','-framerate','60','-f','image2pipe','-vcodec','mjpeg','-i','pipe:0','-an',
 '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=lanczos,format=yuv420p',
 '-c:v','libx264','-preset','medium','-crf','15.5','-threads','16','-profile:v','high','-level:v','4.2',
 '-x264-params','aq-mode=3:aq-strength=0.83:rc-lookahead=45:bframes=4','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
 '-g','180','-force_key_frames',cuts.map(c=>c.start/60).join(','),'-movflags','+faststart',root+'tour-picture.mp4'],{stdio:['pipe','ignore','inherit']});
const result=once(out,'exit');
const frames=[],seen=new Map();
try {
 for(let i=0;i<5400;i++){
   const file=root+'frames/'+String(i).padStart(5,'0')+'.jpg';
   for(let j=0;!(await stat(file).catch(()=>null));j++){
     if(j>300)throw Error('No frame '+i);
     await pause(420);
   }
   let data=await readFile(file);
   if(data.at(-1)!==217){await pause(250);data=await readFile(file)}
   if(data[0]!==255||data[1]!==216||data.at(-1)!==217)throw Error('Incomplete frame '+i);
   const hash=createHash('sha256').update(data).digest('hex');
   frames.push({i,hash,size:data.length,previous:seen.get(hash)});seen.set(hash,i);
   if(!out.stdin.write(data))await once(out.stdin,'drain');
   if(i%600===0)console.log('Encoded input',i);
 }
}finally{out.stdin.end()}
if((await result)[0])throw Error('x264 failed');
await writeFile(root+'manifest.json',JSON.stringify(frames));
console.log('Unique',seen.size);
