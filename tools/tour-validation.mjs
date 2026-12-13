import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const dir='out/uiaudio/tour/',movie='Port-Solana-Tour.mp4',R=n=>JSON.parse(readFileSync(dir+n+'.json'));
const path=dir+movie,digest=b=>createHash('sha256').update(b).digest('hex');
const target='1c074c4e6aa281625931b114c939913c6629431797a0e912ec79f97ae5226319';
const takes=['selectA','selectB','selectC'].map(R),raw=R('manifest'),scan=R('scan'),mix=R('print'),loud=R('loudness'),cuts=R('paths');
const stats=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path]));
const [video,audio]=stats.streams;
const pts=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','packet=pts,duration','-of','json',path],{maxBuffer:4000000})).packets.sort((a,b)=>a.pts-b.pts);
const dts=Number(video.time_base.split('/')[1])/60;
const ok=[],checks=(id,value)=>ok.push({id,pass:Boolean(value)});
const disk=digest(readFileSync('dist/PortSolana.html'));
checks('Certified game on disk',disk===target);
for(const take of takes){
  checks(take.id+' • Browser response, local file and certificate agree',take.browserSha256===target&&take.build.sha256===target&&take.build.file==='dist/PortSolana.html');
  checks(take.id+' • Master live capture',take.done&&take.job.master&&take.written===take.shots.reduce((s,c)=>s+c.rows.length,0));
  checks(take.id+' • No page or rendering errors',!take.fault&&!take.errors.length);
  checks(take.id+' • HUD suppressed, full scale, fixed time',/nohud=1/.test(take.params)&&/scale=1/.test(take.params)&&/reel=1/.test(take.params)&&/drs=0/.test(take.params));
}
const shots=takes.flatMap(q=>q.shots),frames=shots.flatMap(s=>s.rows);
const timeline=shots.map((s,i)=>{
  const r=s.rows,first=r[0],last=r.at(-1),c=cuts[i],next=cuts[i+1]?.start??5400;
  const tickErr=Math.max(...r.slice(1).map((x,i)=>Math.abs(x.sec-r[i].sec-1/60)));
  const len=c.start;
  checks(s.id+' • Edit in/out',c.id===s.id&&len===s.start&&r.length===s.total&&len+s.total===next&&first.id===len&&last.id===next-1);
  checks(s.id+' • Camera samples consecutive',r.every((x,j)=>x.id===j+len&&Math.abs(x.t-j/60)<1e-7));
  checks(s.id+' • One engine step per exposure',tickErr<.00001);
  checks(s.id+' • Finite views and unit directions',r.every(x=>[...x.pos,...x.dir,x.fov].every(Number.isFinite)&&Math.abs(Math.hypot(...x.dir)-1)<.000001));
  checks(s.id+' • Static collision probe',!r.some(x=>x.hit));
  checks(s.id+' • Source capture sequence',r.every(x=>raw[x.id].i===x.id&&raw[x.id].size>4096&&!Number.isInteger(raw[x.id].previous)));
  checks(s.id+' • No repeated decoded images',scan.ranges[i].minDiff>0);
  checks(s.id+' • No one-frame luminance spikes',!scan.ranges[i].outliers.length);
  return {id:s.id,start:len/60,end:next/60,firstFrame:len,lastFrame:next-1,frames:r.length,hour:c.hour,weather:c.weather||'clear',
    cameraStart:first.pos,cameraEnd:last.pos,maxTickError:tickErr,extraGameVehicles:s.extras,events:s.events,shutter:c.shutter??.49,
    launchSecondsAfterRelease:s.id==='departure'?[first.release,last.release]:undefined,
    trainSpeedRange:s.id==='rail'?[Math.min(...r.map(x=>x.train[1])),Math.max(...r.map(x=>x.train[1]))]:undefined};
});
checks('90 second running time',Number(stats.format.duration)===90&&Number(video.duration)===90&&Number(audio.duration)===90);
checks('AV clock starts at zero',Number(video.start_time)===0&&Number(audio.start_time)===0);
checks('1080p at 60 fps',video.width===1920&&video.height===1080&&video.avg_frame_rate==='60/1'&&video.r_frame_rate==='60/1');
checks('Progressive Rec.709 H.264',video.codec_name==='h264'&&video.field_order==='progressive'&&video.color_space==='bt709'&&video.pix_fmt==='yuv420p');
checks('Stereo AAC at 48 kHz',audio.channels===2&&audio.sample_rate==='48000'&&audio.codec_name==='aac');
checks('Packet clock • No time gaps',pts.length===5400&&pts.every((q,i)=>q.pts===i*dts&&q.duration===dts));
checks('Capture clock • All exposures logged',frames.length===5400&&frames.every((r,i)=>r.id===i));
const unique=new Set(raw.map(x=>x.hash)).size;
checks('5,400 unique JPEG frame hashes',raw.length===5400&&unique===5400);
checks('Decoded final MP4 • 5,400 distinct images',scan.file===movie&&scan.frames===5400&&scan.uniqueLuma===5400&&Number(video.nb_frames)===5400);
checks('Decoded final MP4 • No black frames',!scan.dark.length&&!scan.events.some(s=>s.includes('black_start')));
checks('Decoded final MP4 • No freezes',!scan.frozen.length&&!scan.events.some(s=>s.includes('freeze_')));
const strip=[0,30,60,120,180,240,300,360];
checks('Opening strip • Eight requested frames',readFileSync(dir+'opening.txt','utf8').trim().split('\n').map(s=>Number(s.match(/(\d+)\.jpg/)[1])).join()===strip.join());
checks('Opening • Six continuous seconds from above the towers',shots[0].total>360&&frames[0].pos[1]>900&&frames[360].pos[1]<5);
checks('Opening • No leading card',!cuts[0].end&&R('luma')[0].luma>65);
checks('One title, on the last shot',cuts.filter(c=>c.end!=null).length===1&&cuts.at(-1).end>7);
checks('Maglev stays in motion',timeline.find(c=>c.id==='rail').trainSpeedRange[0]>68);
checks('Brief launch and visible ascent clock',shots.find(x=>x.id==='departure').duration===4&&Math.abs(timeline.find(x=>x.id==='departure').launchSecondsAfterRelease[0]-9.43)<.03);
const pcm=execFileSync('ffmpeg',['-v','error','-i',path,'-vn','-ac','2','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:40000000});
const samples=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
function rms(t,n){
 let sum=0;for(let j=t*2;j<(t+n)*2;j++)sum+=samples[j]**2;
 return 10*Math.log10(sum/(n*2));
}
const frameZero=rms(0,800),silences=Array.from({length:897},(_,i)=>i).filter(i=>rms(i*4800,4800)<-72);
const audioStats={song:mix.name,tempoBpm:mix.bpm,recordedSampleFrames:mix.frames,integratedLUFS:+loud.decoded.input_i,truePeakDbTP:+loud.decoded.input_tp,loudnessRangeLU:+loud.decoded.input_lra,
  measure:'FFmpeg loudnorm on the decoded final AAC',frameZeroRMSdBFS:frameZero,silent100msWindowsBeforeFade:silences,flybys:mix.moves,thunder:mix.thunder};
checks('First video frame already has the impact',frameZero>-38);
checks('90s original cue',mix.frames===4320000&&samples.length>=8640000);
checks('No 100ms audio dropouts before the final fade',!silences.length);
checks('Storm delay follows live flash',mix.thunder.some(e=>shots.find(s=>s.id==='bazaar').events.some(x=>x.frame+3840===e.frame&&Math.abs(e.t-e.frame/60-x.delay)<.0001)));
checks('Integrated within 0.25 LU of −14 LUFS',Math.abs(audioStats.integratedLUFS+14)<.25);
checks('True peak ceiling −1 dBTP',audioStats.truePeakDbTP<=-1);
const failed=ok.filter(q=>!q.pass);
const report={title:'Port Solana: City Tour',pass:!failed.length,totalChecks:ok.length,passed:ok.length-failed.length,failed,
  sha256:target,build:{file:'dist/PortSolana.html',sha256:disk,browserSha256:takes.map(x=>x.browserSha256),query:takes[0].params,source:'Frame-stepped live capture from the same verified release in Edge, using the game renderer and production vehicles.'},
  output:{file:movie,bytes:statSync(path).size,sha256:digest(readFileSync(path)),width:video.width,height:video.height,seconds:+video.duration,fps:60,codec:video.codec_name,pixelFormat:video.pix_fmt,bitrate:+video.bit_rate},
  frames:scan.frames,uniqueSourceFrames:unique,uniqueDecodedFrames:scan.uniqueLuma,blackFrames:scan.dark,freezes:scan.frozen,
  frameChecks:{frames:scan.frames,uniqueLuma:scan.uniqueLuma,events:scan.events,meanLumaRange:scan.meanLumaRange,ranges:scan.ranges,
    method:'Every decoded frame. Full-size FFmpeg blackdetect and freezedetect (−60 dB, 250 ms), plus exact duplicate, luma and consecutive difference tests on 192 × 108 area samples. Spike threshold 2.85 × adjacent change, excluding cuts and edges.',
    scope:'Static collision probes and hand-reviewed strips supplement the signal checks. They do not certify every dynamic surface or distant LOD.'},
  opening:{stripSeconds:strip.map(n=>n/60),firstCut:6.5,reviewedNearPassFrames:[249,250,251,252,253,254,298,299,300,301,302,303,304,305]},
  audio:audioStats,timeline,sheets:['opening.jpg','contact.jpg'],checks:ok};
writeFileSync(dir+'validation.json',JSON.stringify(report,null,2)+'\n');
console.log({passed:report.passed,total:ok.length,failed,frameZero,bytes:report.output.bytes,sha256:report.output.sha256});
if(failed.length)process.exitCode=1;
