// Exercise the bundled worker source and WebGL link hand-off without an
// extra browser or a GPU lease. Shader matching must never accept near misses.
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';
import {Worker} from 'node:worker_threads';
const {outputFiles}=await build({entryPoints:['src/core/parallel.js'],format:'esm',
  target:'es2022',platform:'browser',bundle:true,minify:true,write:false});
const {startParallel,flockData,rng}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
let script,worker;
const archive=gzipSync(JSON.stringify({texts:['vs0','fs0','vs1','fs1'],
  links:[[0,1,'position'],[2,3,null],[0,3,'unused']]})).toString('base64');
globalThis.document={getElementById:()=>({textContent:archive,remove(){}})};
globalThis.window=globalThis;
URL.createObjectURL=blob=>{script=blob;return 'worker'};
URL.revokeObjectURL=()=>{};
let complete;
const done=new Promise(resolve=>complete=resolve);
globalThis.Worker=class{
  async postMessage(msg){
    const source=await script.text();
    worker=new Worker(`const {parentPort}=require('node:worker_threads');
      globalThis.postMessage=(data,transfer)=>parentPort.postMessage(data,transfer);
      globalThis.close=()=>parentPort.close();
      ${source};
      parentPort.on('message',data=>onmessage({data}));`,{eval:true});
    worker.on('message',data=>this.onmessage({data}));worker.on('exit',complete);worker.postMessage(msg)
  }
  terminate(){worker?.terminate()}
};
const deleted=[],generated=[],bindings=[];
const gl={
  VERTEX_SHADER:1,FRAGMENT_SHADER:2,createProgram(){const p={};generated.push(p);return p},
  createShader:type=>({type}),shaderSource:(s,t)=>s.text=t,compileShader(){},attachShader(){},
  bindAttribLocation(...args){bindings.push(args)},linkProgram(){},isContextLost:()=>false,
  deleteShader:s=>deleted.push(s),deleteProgram:p=>deleted.push(p)
};
const renderer={extensions:{has:n=>n==='KHR_parallel_shader_compile'},getContext:()=>gl};
const game={renderer,params:{seed:4},events:{on(){}},loading:{timings:{}}};
const end=startParallel(game,['gameplay']);
assert.equal(renderer.takeLinkedProgram('vs0','fs1','unused'),undefined);
await done;
assert.equal(game.loading.timings.parallel.alreadyIssued,1);
assert.deepEqual(game.loading.flock,flockData(20000,48,15,rng('flock:101',4)));
assert.deepEqual(bindings,[[generated[0],0,'position']]);
assert.equal(renderer.takeLinkedProgram('vs0','fs0',null),undefined);
assert.equal(renderer.takeLinkedProgram('vs0','fs1','position'),undefined);
assert.equal(renderer.takeLinkedProgram('vs1','fs0','position'),undefined);
assert.equal(renderer.takeLinkedProgram('vs0','fs0','position').program,generated[0]);
assert.equal(renderer.takeLinkedProgram('vs0','fs0','position'),undefined);
end();end();
assert.equal(renderer.takeLinkedProgram,undefined);
assert.equal(deleted.length,3);assert.equal(deleted[0],generated[1]);
assert.equal(game.loading.timings.parallel.reused,1);
console.log('Passed bundled worker, seeded flock, exact GLSL/attribute reuse and cleanup.');
