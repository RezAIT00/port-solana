// "Above the Gardens", an original forty-five bar cue. A single beat spans
// thirty exposures. The drum stems have no master fade-in, even on the first hit.
export async function music(job){
  const {mixer,gain,pan,filter,source,ramp,buffer,rng,hz}=await import('/src/audio/dsp.js');
  const {noiseBank,effects}=await import('/src/audio/effects.js');
  const {flyer}=await import('/src/audio/field.js');
  const {ambience}=await import('/src/audio/ambience.js');
  const {civicSounds}=await import('/src/audio/civic.js');
  const rate=48000,ctx=new OfflineAudioContext(2,rate*90,rate),b=mixer(ctx);
  const noise=noiseBank(ctx),cue=effects(ctx,noise),bed=ambience(ctx,gain(ctx,b.ambience,1.19),noise,cue);
  const random=rng(58924),A=(p,a)=>a.forEach(([t,v],i)=>i?p.linearRampToValueAtTime(v,t):p.setValueAtTime(v,t));
  const envelope=(bus,t,d,level,atk=.002,hold=0,rel=0)=>{
    const g=gain(ctx,bus,0),p=g.gain;
    p.setValueAtTime(0,t);p.linearRampToValueAtTime(level,t+atk);
    if(hold)p.linearRampToValueAtTime(level*.87,t+atk+hold);
    if(rel)p.linearRampToValueAtTime(0,t+d);else p.exponentialRampToValueAtTime(.000013,t+d);
    return g;
  };
  const osc=(bus,f,t,d,form='sine',v=1,det=0)=>{
    const o=ctx.createOscillator();o.type=form;o.frequency.value=f;o.detune.value=det;
    o.connect(v===1?bus:gain(ctx,bus,v));o.start(t);o.stop(t+d+.008);return o;
  };
  function spray(bus,t,d,f,q,v,atk=.001,mode='bandpass',color='white',f1=f){
    const band=filter(ctx,envelope(bus,t,d,v,atk),mode,f,q);
    if(f!==f1)band.frequency.exponentialRampToValueAtTime(f1,t+d);
    const n=source(ctx,band,noise[color],.83+.31*random(),true);n.start(t,random()*4.5);n.stop(t+d+.02);
  }
  const aux=ctx.createConvolver();
  aux.buffer=buffer(ctx,3.78,(t,i,s)=>(random()*2-1)*Math.min(1,Math.max(0,(t-.013-.012*s)*87))*Math.exp(-t*2.13),2,48000);
  aux.connect(filter(ctx,filter(ctx,gain(ctx,b.music,.42),'lowpass',4300),'highpass',246));
  const slap=ctx.createDelay(.6);slap.delayTime.value=.375;
  slap.connect(filter(ctx,gain(ctx,slap,.28),'lowpass',2500,.58));slap.connect(pan(ctx,gain(ctx,b.music,.31),.49));
  const rhythm=gain(ctx,b.music,1.01),pads=gain(ctx,b.music,.92),keys=gain(ctx,b.music,.93);
  pads.connect(gain(ctx,aux,.92));keys.connect(aux);keys.connect(slap);
  const bassBus=gain(ctx,b.music,1);
  const hit=(t,v)=>{
    const tail=envelope(rhythm,t,.497,.72*v,.002,.026);
    const o=osc(tail,167,t,.5);
    o.frequency.setValueAtTime(171,t);o.frequency.exponentialRampToValueAtTime(60,t+.032);o.frequency.exponentialRampToValueAtTime(43,t+.139);
    osc(envelope(rhythm,t,.162,.094*v,.001),121,t,.165,'triangle');
    spray(rhythm,t,.064,3500,.77,.262*v);
    spray(rhythm,t,.12,428,1.2,.25*v);
  };
  function clap(t,v){
    for(const [d,s] of [[0,-.4],[.008,.4],[.016,-.2],[.022,.18]]){
      const out=pan(ctx,rhythm,s);
      spray(out,t+d,.072,1780,1.1,.312*v);spray(out,t+d,.16,6300,.58,.142*v);
    }
    const rim=envelope(rhythm,t,.19,.135*v);rim.connect(gain(ctx,aux,.38));
    osc(rim,184,t,.19,'sine').frequency.exponentialRampToValueAtTime(151,t+.08);
    spray(rhythm,t+.021,.41,1530,.88,.22*v,.002,'bandpass');
  }
  // Each row is a bass plus a four-voice inversion. Keep the common tones
  // through the promenade and displace the top voice on the night return.
  const chords=[
    [30,54,57,61,68],[26,54,57,61,64],[33,52,57,61,71],[28,52,56,59,66],
    [35,54,57,62,66],[32,52,56,61,64],[37,52,56,59,64],[26,50,57,64,69],
    [30,52,57,61,66],[28,54,57,59,64],[33,56,59,61,64],[35,54,57,61,69]];
  const progression=[0,1,2,3,1,2,4,9,0,3,1,9,7,7,10,2,4,1,9,0,8,4,4,5,1,3,0,2,1,3,4,6,0,8,7,9,1,3,2,6,7,3,0,8,0];
  function chordPad(midi,t,d,level,freq,width,i){
    const ch=pan(ctx,pads,width);
    const stage=envelope(ch,t,d,level,t===0?.016:.16+i*.021,d*.438,1);
    const lp=filter(ctx,stage,'lowpass',freq*.46,.68);
    A(lp.frequency,[[t,freq*.42],[t+.402,freq],[t+d*.57,freq*.8],[t+d,freq*.38]]);
    const f=hz(midi);
    osc(lp,f,t,d,'sawtooth',.72,-5.6);osc(lp,f,t,d,'triangle',.68,2.1);osc(lp,f,t,d,'sawtooth',.48,7.3);
  }
  function mallet(n,t,v,side,d=.76){
    const pop=envelope(pan(ctx,keys,side),t,d,v,.004,.021);
    const f=hz(n);
    osc(pop,f,t,d,'triangle');osc(pop,f*1.0021,t,d,'sine',.52);
    const zing=envelope(pop,t,.169,.47);
    osc(zing,f*2.006,t,.18);osc(zing,f*3.97,t,.18,'sine',.46);
  }
  function bass(t,d,n,v){
    const f=hz(n),env=envelope(bassBus,t,d,.255*v,.012,d*.48,1);
    osc(env,f,t,d);osc(env,f*2,t,d,'triangle',.41);osc(env,f*3,t,d,'sine',.116);
    const top=filter(ctx,env,'lowpass',590,.9);
    top.frequency.exponentialRampToValueAtTime(125,t+d*.64);
    osc(top,f*2,t,d,'sawtooth',.215,-6.8);
  }
  const hooks=[
    [0,73,3,76,6,80,11,78,14,73],[2,69,6,73,9,76,12,73],[0,71,3,73,7,76,12,80],[3,78,7,76,10,71],
    [0,69,4,73,10,78],[2,71,5,73,10,68,13,66],[0,66,7,69,11,73,14,71],[2,68,6,71,12,76]];
  function arrange(bar){
    const a=bar*2,c=chords[progression[bar]],root=c[0];
    const air=bar<=2||bar>=8&&bar<12||bar===19;
    const quiet=bar>=12&&bar<=14||bar>=21&&bar<=22||bar===32||bar===33;
    const climax=bar>=35&&bar<43,rail=bar>=24&&bar<=31,ending=bar>=43;
    const v=climax?1.08:quiet?.64:air||rail?.96:.78;
    for(let i=0;i<4;i++)chordPad(c[i+1],a,ending?2.55:2.58,.068*v,ending?980:quiet?1100:climax?3470:air?2720:1850,[-.71,.34,-.21,.74][i],i);
    if(ending){if(bar===43){bass(a,2.94,30,.88);mallet(78,a+.5,.137,.05,2.75)}return}
    const kicks=quiet?(bar===32?[0,11]:[0]):air&&bar!==1?[0,4,8,11,14]:bar%8===7?[0,4,8,10,11,14]:climax||rail?[0,4,8,12]:[0,6,8,14];
    for(const k of kicks)hit(a+.125*k,v*(k%4?.56:.83));
    if(!quiet&&bar>0){
      for(const k of (rail||climax||air?[4,12]:[8]))clap(a+.125*k+.008,v*(bar%3===1?.87:.76));
      const base=pan(ctx,rhythm,bar%2?.29:-.32);
      for(let i=0;i<16;i++){
        if(i%2===0&&i%4===0||i%2&&(!rail&&!climax||random()<.36))continue;
        const open=i%4===2&&i!==14;
        spray(base,a+.125*i+(i%2?.011:0),open?.207:.086,open?7400:9560,.58,(open?.112:.078)*v*(.76+.53*random()),.001,'highpass');
      }
    }
    if(quiet){bass(a+.098,1.85,root,.88)}
    else for(const k of [1,5,9,13]){
      if(k===5&&bar%3===0)continue;
      bass(a+k*.125,k===13?.323:.358,root+(k===13&&bar%4===3?12:0),v*(k===9?1.08:.91));
    }
    if(bar<3||bar>=8&&bar<12||bar>=15&&bar<=18||bar>=24&&bar<=31||bar>=35){
      const line=hooks[(bar+(bar>=35?2:0))%8];
      for(let j=0;j<line.length;j+=2){
        const t=a+line[j]*.125;
        mallet(line[j+1],t,.103*v*(j===0?1.18:.83),-.24+.32*random(),climax?1.21:.813);
        if(climax&&j%4===0)mallet(line[j+1]-12,t+.017,.072,.34,1.17);
      }
    }else{
      mallet(c[3]+12,a+.382,.066,-.27,1.33);
      if(bar%2)mallet(c[2]+12,a+1.25,.048,.59,1.21);
    }
    if(rail||climax||air&&bar>0){
      const notes=bar%2?[1,2,3,4,3,1,2,4]:[1,3,4,2,3,4,2,3];
      notes.forEach((k,i)=>mallet(c[k]+(bar>=39?12:0),a+i*.25+.006,.042*v,i%2?.62:-.59,.362));
    }
  }
  // Inhale into each change of scale. At the port the distant pressure
  // wave is printed under the ascent. The mix clears for the first thunder.
  const at=(name,t,v,pitch=1,x=0)=>cue(gain(ctx,pan(ctx,b.sfx,x),v),name,t,pitch);
  const shape=(n,pts)=>A(n.gain,pts);
  for(const t of [0,4,6.5,12,16.5,24,31,38,42,47.5,55.5,64,71.5,79,86.5]){
    const hero=[0,16.5,38,47.5,71.5,79,86.5].includes(t);
    if(t>0){
      const d=hero?1.38:.68;
      spray(pan(ctx,b.music,random()-.5),t-d,d+.04,342,.87,hero?.149:.073,d-.04,'bandpass','white',4920);
    }
    if(hero||!t){
      at('core',t,t===0?.89:.45,t===0?.9:1.03);
      spray(rhythm,t,2.19,7100,.44,t===0?.19:.109,.002,'highpass');
      const thud=osc(envelope(bassBus,t,1.03,t===0?.294:.133,.004),96,t,1.04);
      thud.frequency.exponentialRampToValueAtTime(34,t+.248);
    }
  }
  const moves=[];
  // Doppler comes from the radial part of the relative velocity. Change
  // both level and high-frequency absorption with the instantaneous range.
  function pass(kind,t,speed,dmin,side,level){
    const first=Math.max(0,t-1.83),last=t+1.9;
    const point=pan(ctx,gain(ctx,b.sfx,level),-side),air=filter(ctx,point,'lowpass',3300);
    const prop=flyer(ctx,air,noise,kind,true,first);
    for(let i=0;i<=180;i++){
      const a=first+(last-first)*i/180,x=(a-t)*speed,d=Math.hypot(dmin,x),r=x/d;
      point.pan.setTargetAtTime(side*r,a,.016);
      ramp(air.frequency,1600+12400*dmin/d,a,.026);
      prop.update({speed,flight:{thrust:.91,verticalSpeed:7}},a,343/(343+speed*r),Math.min(1,8/d)*Math.min(1,(last-a)*3,first?(a-first)*3:1));
    }
    prop.stop(last);moves.push({kind,t,speed,dmin});
  }
  pass('skimmer',.27,62,5.7,1,1.68);pass('cruiser',.69,83,9,-1,.86);
  pass('interceptor',2.55,115,5.2,1,1.32);pass('skimmer',3.34,103,5,-1,1.41);
  pass('air_taxi',253/60,95,2,1,1.7);pass('family_pod',5.26,49,9,-1,.77);
  pass('air_taxi',17.68,74,5.8,-1,1.62);pass('interceptor',23.2,57,8.2,1,1.21);
  pass('cruiser',34.68,61,19,1,.65);pass('skimmer',58.1,32,8.4,-1,.78);
  pass('family_pod',61.72,24,9,1,.64);pass('cruiser',80.7,64,19,-1,.71);
  const air=gain(ctx,b.ambience,0),edge=filter(ctx,air,'bandpass',986,.7);
  source(ctx,edge,noise.white,.94,true).start();
  shape(air,[[0,.028],[2,.072],[3.9,.11],[5.2,.062],[6.7,.004],[15.91,.006],[16.91,.039],[19.91,.089],[23.6,.039],[24.35,.004],[31,.007],[33,.028],[39,.02],[42,.004],[47,.002],[48,.031],[52,.077],[55.39,.046],[55.85,.005],[78.8,.001],[79.5,.033],[86,.008],[90,0]]);
  A(edge.frequency,[[0,811],[3.78,2270],[6.6,680],[17,920],[21,1590],[24,552],[48,631],[53,1640],[59,711]]);
  for(let i=0;i<450;i++){
    const t=i*.2,id=job.cuts.findLast(x=>x.start<=t*60).id;
    const shore=id==='tide',port=id==='departure',wild=id==='ruins',marina=id==='lumen',cafe=id==='terraces',night=t>54;
    const city=['plaza','heritage','bazaar','terraces'].includes(id),storm=id==='bazaar',rail=id==='rail',rain=id==='heritage';
    bed.update({future:true,coast:shore?1:marina?.31:port?.43:0,beachDistance:shore?1:14,
      water:shore||port||marina||wild?1:0,city:city?.73:rail?.27:.083,night:night?1:wild?.52:0,
      urban:city?.52:id==='spires'?.6:0,port:port?.63:0,windSpeed:port||shore||rail?6:1,glades:wild?.96:0,
      rain:storm?.89:rain?.61:0,wall:storm?.83:rain?.57:0,shelter:storm?.63:0,surface:'road',
      crowd:cafe?1:city?.73:.05,foliage:cafe?.52:wild?1:storm?.33:0,heritage:rain||shore},t);
  }
  at('accord',.008,.51,.811,-.2);
  for(let i=0;i<10;i++)at('step_concrete',6.77+i*.522,.226,.98+.055*random(),i%2?.22:-.25);
  for(const [t,x] of [[7.66,-.55],[8.03,-.62],[10.4,.47],[64.82,-.24],[65.31,.61],[70,.24]])at('ceramic',t,.221,.84+random()*.5,x);
  for(let i=0;i<28;i++)spray(pan(ctx,b.ambience,random()-.5),11.86+i*.162,.62,1490+random()*3300,.81,.082+.004*i,.077);
  for(let i=0;i<9;i++)at('step_water',12.1+i*.48,.14,.86+random()*.52,.42-.14*i/2);
  const civic=civicSounds(ctx,b.sfx,b.ambience,noise);
  civic.chorus(23.83,.49)(31.21);civic.chorus(79.58,.53)(87);
  for(const [t,k,s] of [[24.15,.43,0],[24.38,.19,.45],[24.54,.14,-.67],[86.6,.62,0]])at('accord',t,k,.833,s);
  const pad=gain(ctx,b.sfx,0),range=1835;
  const delay=civicSounds(ctx,pad,pad,noise).launch(38-9.43-1.35,range,.04,false);
  shape(pad,[[37.54,0],[38.21,1.43],[39.76,1.9],[41.6,1.25],[42.56,0]]);
  for(let i=0;i<3;i++)at('frog',42.82+1.22*i,.23,1.05+i*.08,.63-.47*i);
  at('maglev',47.43,.42,1.02,-.51);at('maglev',51.84,.31,.91,-.33);
  for(let i=0;i<31;i++){
    const t=47.45+.26*i;
    spray(pan(ctx,b.sfx,-.49),t,.21,328,1.1,.192,.012,'bandpass','pink');
    spray(pan(ctx,b.sfx,.31),t+.052,.17,1381,1.03,.078);
  }
  const thunder=job.thunder;
  for(const {t} of thunder){at('thunder',t,.79,.88,-.17);at('thunder',t+.483,.18,.73,.62)}
  for(let i=0;i<6;i++)at('step_wet',64.68+i*.685,.18,.94+random()*.33,i%2?.19:-.23);
  at('ceramic',71.64,.29,.91,-.42);
  const ride=[[0,.863],[.62,.91],[4.15,.73],[6.55,.87],[12,.78],[16.5,.96],[23.85,.97],[24.3,.87],[30.11,.76],
    [31.56,.87],[37.66,.96],[38.54,.71],[41.61,.85],[42.11,.76],[46.55,.67],[47.31,.96],[54.2,1.04],[55.74,.91],[63.84,.92],[64.32,.77]];
  for(const {t} of thunder)if(t>=64.55&&t<70.8)ride.push([t-.08,.55],[t+.27,.56],[t+.68,.719]);
  ride.push([71.24,.89],[71.75,1],[79,1.03],[84,1.07],[86.26,.9],[87.2,.81],[89,.69]);
  shape(b.music,ride.sort((a,b)=>a[0]-b[0]));
  shape(b.master,[[0,.82],[87.9,.82],[89.07,.57],[89.98,0]]);
  // Add four bars at a time, before their first exposure. This keeps the
  // Web Audio thread from traversing thousands of unsounded voices.
  let print;
  for(let bar=0;bar<45;bar+=4){
    for(let i=bar;i<Math.min(bar+4,45);i++)arrange(i);
    const next=bar+4<45?ctx.suspend((bar+4)*2-.0625):null;
    if(!print)print=ctx.startRendering();else await ctx.resume();
    if(next)await next;
    console.log('Tour score bar',bar);
  }
  const mix=await print,L=mix.getChannelData(0),R=mix.getChannelData(1);
  const bytes=new ArrayBuffer(44+mix.length*4),view=new DataView(bytes);
  const chars=(s,n)=>[...s].forEach((c,i)=>view.setUint8(n+i,c.charCodeAt(0)));
  const u16=(n,v)=>view.setUint16(n,v,true),u32=(n,v)=>view.setUint32(n,v,true);
  chars('RIFF',0);u32(4,bytes.byteLength-8);chars('WAVEfmt ',8);u32(16,16);u16(20,1);u16(22,2);
  u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);chars('data',36);u32(40,bytes.byteLength-44);
  const pcm=new Int16Array(bytes,44);
  for(let i=0;i<mix.length;i++){
    pcm[2*i]=Math.round(32767*Math.min(1,Math.max(-1,L[i])));
    pcm[2*i+1]=Math.round(32767*Math.min(1,Math.max(-1,R[i])));
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));a.download='score.wav';document.body.appendChild(a);a.click();console.log('Rendered',mix.length);
  return {name:'Above the Gardens',bpm:120,rate,frames:mix.length,moves,thunder,range,delay};
}
