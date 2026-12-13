// Do not re-encode the live frames while checking the decoded AAC master.
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const dir='out/uiaudio/tour/',file=dir+'Port-Solana-Tour.mp4',pcm=dir+(process.argv[2]??'print')+'.wav';
function ff(...args){
  const p=spawnSync('ffmpeg',['-hide_banner','-nostats','-nostdin','-y',...args],{encoding:'utf8',maxBuffer:4*1024*1024});
  if(p.status!==0)throw Error(p.stderr);return p.stderr;
}
const detect=(name)=>{
 const report=ff('-i',name,'-vn','-af','loudnorm=I=-14:TP=-1.6:LRA=10:print_format=json','-f','null','-');
 return JSON.parse(report.slice(report.lastIndexOf('{'),report.lastIndexOf('}')+1));
};
const input=detect(pcm);console.log('Source',input);
let target=-14,tp=-1.69;
const trials=[];
for(let i=0;i<4;i++){
 const eq='loudnorm=I='+target+':TP='+tp+':LRA=10:linear=true:measured_I='+input.input_i+':measured_LRA='+input.input_lra+
 ':measured_TP='+input.input_tp+':measured_thresh='+input.input_thresh+':offset='+input.target_offset+':print_format=json,aresample=48000';
 ff('-i',dir+'tour-picture.mp4','-i',pcm,'-map','0:v','-map','1:a','-c:v','copy','-af',eq,'-ar','48000',
 '-ac','2','-c:a','aac','-b:a','320k','-metadata','title=Port Solana: City Tour','-metadata','comment=10 000 CE • Recorded in-engine',
 '-movflags','+faststart',file);
 const output=detect(file);trials.push({target,tp,output});console.log('Decoded',output.input_i,output.input_tp);
 if(Math.abs(Number(output.input_i)+14)<.18&&Number(output.input_tp)<=-1.09)break;
 target=+(target-14-Number(output.input_i)).toFixed(2);
 if(Number(output.input_tp)>-1.09)tp=+(tp-Number(output.input_tp)-1.32).toFixed(2);
}
writeFileSync(dir+'loudness.json',JSON.stringify({pcm,input,trials,decoded:trials.at(-1).output},null,2));
