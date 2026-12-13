// Capture only shader sources emitted by this project's procedural renderer.
// No scene imagery, program binaries, vendor-specific caches, or game state.
import {options,load,withBrowser} from './harness.mjs';
import {gzipSync} from 'node:zlib';
import {writeFile,mkdir,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
export async function attachCapture(page){
  await page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype,db=new WeakMap(),sources=new WeakMap();
    window.__GLSL__=[];
    function hook(name,fn){
      const native=gl[name];
      gl[name]=function(...args){fn(...args);return native.apply(this,args)}
    }
    hook('shaderSource',(shader,text)=>sources.set(shader,text));
    hook('attachShader',(program,shader)=>{
      if(!db.has(program))db.set(program,{sources:[]});
      db.get(program).sources.push(sources.get(shader))
    });
    hook('bindAttribLocation',(program,index,name)=>{if(!index&&db.has(program))db.get(program).attr=name});
    hook('linkProgram',program=>{
      const entry=db.get(program);
      if(entry?.sources.length===2&&entry.sources.every(Boolean))window.__GLSL__?.push([entry.sources[0],entry.sources[1],entry.attr??null])
    })
  });
}
export async function saveCapture(ctx,out,meta){
  await mkdir(out,{recursive:true});
  const {page}=ctx;
  if(meta.errors.length||meta.pageErrors.length)throw Error('Invalid source bundle '+JSON.stringify(meta.errors).slice(0,350));
  const source=await page.evaluate(()=>{const list=window.__GLSL__;window.__GLSL__=null;return list});
  const unique=new Map(),texts=[];
  const intern=s=>{if(!unique.has(s)){unique.set(s,texts.length);texts.push(s)}return unique.get(s)};
  const links=source.map(([vs,fs,id])=>[intern(vs),intern(fs),id]);
  const packed=gzipSync(JSON.stringify({texts,links}),{level:9});
  const result={...ctx.settings,...meta,programs:links.length,sources:texts.length,bytes:packed.length,
    sha256:createHash('sha256').update(packed).digest('hex')};
  const file=path.join(out,'programs.json.gz');
  await writeFile(file+'.tmp',packed);await rename(file+'.tmp',file);
  await writeFile(path.join(out,'cook.json'),JSON.stringify(result,null,2));
  console.log(links.length,'procedural programs',texts.length,'sources',packed.length,'bytes')
}
if(import.meta.main){
  const opt=options();opt.params='quality=high&drs=0&cook=1';opt.warm=.05;
  await withBrowser(opt,async ctx=>{
    await attachCapture(ctx.page);
    await saveCapture(ctx,path.resolve(opt.out),await load(ctx,opt,'rain_street_night'))
  })
}
