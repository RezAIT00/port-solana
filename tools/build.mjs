import {build} from 'esbuild';
import {sigilSVG} from '../src/ui/meridian.js';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fixtureGLSL} from '../src/render/lights.js';
import {mkdir,readFile,writeFile,stat,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const vendor=path.join(root,'vendor/three');
const output=process.argv.indexOf('--out');
const dist=output>=0?path.resolve(process.argv[output+1]):path.join(root,'dist'),file=path.join(dist,'PortSolana.html');
const request=await readFile(path.join(dist,'release-audit.json'),'utf8').catch(e=>{if(e.code!=='ENOENT')throw e});
const track=!!request&&JSON.parse(request).enabled===true;
const revisions=track?(await import('./landing-report.mjs')).revisions:null;
const config={
  absWorkingDir:root,entryPoints:['src/main.js'],format:'iife',platform:'browser',
  target:'es2022',bundle:true,minify:true,legalComments:'inline',write:false,charset:'utf8',
  alias:{'three/addons':path.join(vendor,'examples/jsm'),three:path.join(vendor,'build/three.module.js')},
  metafile:true
};
let versions,result,worker;
for(let attempt=0;;attempt++){
  if(track)versions=await revisions();
  [result,worker]=await Promise.all([build(config),build({...config,entryPoints:['src/core/resident-worker.js']})]);
  if(!track)break;
  const after=await revisions();
  if(Object.keys(versions).every(k=>versions[k].code===after[k].code))break;
  if(attempt===4)throw Error('Source changed during all five build attempts');
  console.warn('Concurrent landing detected, rebuilding snapshot')
}
for(const input of new Set([...Object.keys(result.metafile.inputs),...Object.keys(worker.metafile.inputs)])){
  if(!/^(src|vendor\/three)\//.test(input))throw new Error('Unexpected runtime dependency '+input)
}
let template=await readFile(path.join(root,'index.html'),'utf8');
template=template.replace(/<span class="ps-imprint">[\s\S]*?<\/span>/,()=>'<span class="ps-imprint">'+sigilSVG+'MERIDIAN</span>');
const workerSource=worker.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
template=template.replace('<script type="module"',()=>'<script id="ps-residents" type="application/octet-stream">'+
  workerSource+'</script>\n<script type="module"');
const prelink=process.argv.indexOf('--programs');
if(prelink>=0){
  // Refresh the common light-cell chunk in pre-captured permutations. The
  // runtime still requires byte-exact vertex, fragment and binding matches.
  const kernels=JSON.parse(gunzipSync(await readFile(path.resolve(process.argv[prelink+1]))));
  const chunk=/uniform highp sampler2D psFixtures;[\s\S]*?vec3 psLightIrradiance\(vec3 w,vec3 n\)\{[^}]+\}/;
  kernels.texts=kernels.texts.map(text=>text.replace(chunk,()=>fixtureGLSL.trim()));
  const packed=gzipSync(JSON.stringify(kernels),{level:9});
  template=template.replace('<script type="module"',()=>'<script id="ps-kernels" type="application/octet-stream">'+
    packed.toString('base64')+'</script>\n<script type="module"')
}
const license=await readFile(path.join(vendor,'LICENSE'),'utf8');
const js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const unlabelled=template.replace(/<script type="importmap">[\s\S]*?<\/script>/,'')
  .replace('<script type="module" src="./src/main.js"></script>',()=>'<script>\n/* '+license+' */\n'+js+'\n</script>');
// The build ID hashes the complete bundle before its own label is inserted.
// The separate file digest is what the GPU harness and RC publisher verify.
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const id=sha(unlabelled);
const html=unlabelled.replace('<head>','<head>\n<meta name="port-solana-build" content="'+id+'">');
if(!html.includes(id)||html.includes('src="./src/main.js"'))throw Error('Bundle template mismatch');
await mkdir(dist,{recursive:true});
const temp=file+'.'+process.pid+'.tmp';
await writeFile(temp,html,'utf8');
await rename(temp,file);
const manifest=path.join(dist,'build.json');
await writeFile(temp,JSON.stringify({id,sha256:sha(html),bytes:Buffer.byteLength(html),programs:prelink>=0,versions,tag:track?new Date().toISOString().replace(/[:.]/g,'-'):undefined},null,2));
await rename(temp,manifest);
console.log('Build',id,'file',sha(html));
console.log(file,((await stat(file)).size/1048576).toFixed(2)+' MiB',Object.keys(result.metafile.inputs).length+' inputs');
