import {writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const root='out/uiaudio/tour';
const [name='opening',cols=2,w=800,...ids]=process.argv.slice(2);
const opening=[0,30,60,120,180,240,300,360];
const contact=[0,120,216,360,470,654,769,927,1060,1194,1370,1540,1780,1910,2190,2390,2540,2790,2940,3190,3390,3550,3790,3885,4040,4230,4320,4610,4760,4970,5150,5350];
const frames=ids.length?ids.map(Number):name==='opening'?opening:contact;
const file=i=>'frames/'+String(i).padStart(5,'0')+'.jpg';
for(const n of frames)if(!existsSync(root+'/'+file(n)))throw Error('Missing '+file(n));
const input=root+'/'+name+'.txt';
writeFileSync(input,frames.map(i=>'file '+file(i)).join('\n')+'\n');
execFileSync('ffmpeg',['-loglevel','error','-nostdin','-y','-f','concat','-safe','0','-i',input,
  '-vf','scale='+w+':-1:flags=lanczos,tile='+cols+'x'+Math.ceil(frames.length/cols)+':padding=4:margin=4:color=0x06141c',
  '-frames:v','1','-q:v','2','-pix_fmt','yuvj444p',root+'/'+name+'.jpg']);
