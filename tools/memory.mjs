// Optional diagnostic. Tracks nominal WebGL allocations, including render
// targets, texture levels and buffer replacements. Driver overhead, programs
// and swap-chain storage are not exposed to WebGL. Run separately from FPS tests.
import {load,options,withBrowser} from './harness.mjs';

const opt=options();
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  await page.addInitScript(()=>{
    const P=WebGL2RenderingContext.prototype;
    const counts={texture:0,buffer:0,renderbuffer:0,peak:0,unknown:0};
    const allocations=new WeakMap(),formats=new Map();
    for(const [bytes,names] of [
      [1,'R8 R8UI R8I R8_SNORM RED ALPHA LUMINANCE STENCIL_INDEX8'],
      [2,'RG8 RG8UI RG8I RG8_SNORM RG R16F R16I R16UI RGB565 RGB5_A1 RGBA4 DEPTH_COMPONENT16'],
      [3,'RGB RGB8 RGB8UI RGB8I SRGB8'],
      [4,'RGBA RGBA8 RGBA8UI RGBA8I RGBA8_SNORM SRGB8_ALPHA8 R32F R32I R32UI RG16F RG16UI RG16I R11F_G11F_B10F RGB10_A2 RGB9_E5 DEPTH_COMPONENT DEPTH_COMPONENT24 DEPTH_COMPONENT32F DEPTH_STENCIL DEPTH24_STENCIL8'],
      [6,'RGB16F RGB16UI RGB16I'],
      [8,'RGBA16F RGBA16UI RGBA16I RG32F RG32UI RG32I DEPTH32F_STENCIL8'],
      [12,'RGB32F RGB32I RGB32UI'],
      [16,'RGBA32F RGBA32I RGBA32UI']
    ])for(const name of names.split(' '))formats.set(P[name],bytes);
    function record(obj,kind,bytes,field=0){
      if(!obj)return;
      let slots=allocations.get(obj);
      if(!slots){slots=new Map();allocations.set(obj,slots)}
      counts[kind]+=bytes-(slots.get(field)||0);
      slots.set(field,bytes);
      counts.peak=Math.max(counts.peak,counts.buffer+counts.texture+counts.renderbuffer)
    }
    for(const [kind,method] of [['texture','deleteTexture'],['buffer','deleteBuffer'],['renderbuffer','deleteRenderbuffer']]){
      const orig=P[method];P[method]=function(obj){
        const slots=allocations.get(obj);
        if(slots){for(const bytes of slots.values())counts[kind]-=bytes;allocations.delete(obj)}
        return orig.call(this,obj)
      }
    }
    function size(format){
      let bytes=formats.get(format);
      if(!bytes){counts.unknown++;bytes=4}
      return bytes
    }
    function hook(name,fn){
      const orig=P[name];P[name]=function(...a){fn(this,...a);return orig.apply(this,a)}
    }
    const bindings=new Map();
    for(const target of ['ARRAY_BUFFER','ELEMENT_ARRAY_BUFFER','UNIFORM_BUFFER','PIXEL_PACK_BUFFER','PIXEL_UNPACK_BUFFER'])
      bindings.set(P[target],P[target+'_BINDING']);
    hook('bufferData',(gl,t,data,usage,offset=0,length)=>{
      if(!bindings.has(t))return;
      const n=typeof data==='number'?data:length?length*data.BYTES_PER_ELEMENT:data.byteLength-offset*(data.BYTES_PER_ELEMENT||1);
      record(gl.getParameter(bindings.get(t)),'buffer',n)
    });
    hook('renderbufferStorage',(gl,t,f,w,h)=>record(gl.getParameter(gl.RENDERBUFFER_BINDING),'renderbuffer',size(f)*w*h));
    hook('renderbufferStorageMultisample',(gl,t,s,f,w,h)=>record(gl.getParameter(gl.RENDERBUFFER_BINDING),'renderbuffer',size(f)*w*h*Math.max(1,s)));
    function tex(gl,t){
      const binding=t===gl.TEXTURE_3D?gl.TEXTURE_BINDING_3D:t===gl.TEXTURE_2D_ARRAY?gl.TEXTURE_BINDING_2D_ARRAY:
        t===gl.TEXTURE_2D?gl.TEXTURE_BINDING_2D:gl.TEXTURE_BINDING_CUBE_MAP;
      return gl.getParameter(binding)
    }
    function storage(gl,t,levels,f,w,h,depth=1){
      let n=0;
      for(let i=0;i<levels;i++)n+=Math.max(1,w>>i)*Math.max(1,h>>i)*Math.max(1,t===gl.TEXTURE_3D?depth>>i:depth);
      record(tex(gl,t),'texture',n*size(f)*(t===gl.TEXTURE_CUBE_MAP?6:1))
    }
    hook('texStorage2D',storage);hook('texStorage3D',storage);
    hook('texImage2D',(gl,t,i,f,...args)=>{
      const [w,h]=args.length===3?[args[2]?.width,args[2]?.height]:args;
      if(w&&h)record(tex(gl,t),'texture',w*h*size(f),t*100+i)
    });
    hook('texImage3D',(gl,t,i,f,w,h,d)=>record(tex(gl,t),'texture',w*h*d*size(f),t*100+i));
    window.__ALLOCATIONS__=counts
  });
  const shot=opt.shots?.split(',')[0]||'beach_drive';
  const {errors,pageErrors}=await load(ctx,opt,shot);
  const counts=await page.evaluate(()=>window.__ALLOCATIONS__);
  const mib=Object.fromEntries(Object.entries(counts).filter(([k])=>k!=='unknown').map(([k,v])=>[k,Math.round(v/1048576)]));
  console.log(JSON.stringify({shot,gpu:ctx.gpu,mib,unknownFormats:counts.unknown,errors,pageErrors},null,2));
  if(errors.length||pageErrors.length)process.exitCode=1
})
