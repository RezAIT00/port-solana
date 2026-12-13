import assert from 'node:assert/strict';
import {serve} from './harness.mjs';
import {Worker} from 'node:worker_threads';
import {MeshStandardMaterial} from 'three';
import {descriptors} from '../src/core/resident-worker.js';
import {person,model,tailoredGeometry} from '../src/characters/body.js';
import {takeResident} from '../src/characters/wardrobe.js';
import {rng} from '../src/core/parallel.js';
const quality='high',seed=489;
const roster=await descriptors(seed,quality);
assert.equal(roster.length,98);
assert.equal(new Set(roster.map(o=>o.seed)).size,98);
assert.equal((await descriptors(seed,'low')).length,54);
const server=await serve(),base='http://127.0.0.1:'+server.address().port;
let bundle;
try{
  const html=await (await fetch(base+'/index.html?bench=1')).text();
  bundle=html.match(/<script id="ps-residents" type="application\/octet-stream">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(bundle);
  assert.ok(!(await (await fetch(base+'/?only=city')).text()).includes('id="ps-residents"'));
  assert.equal((await fetch(base+'/src/main.js')).status,200)
}finally{server.closeAllConnections();server.close()}
const source=`const {parentPort}=require('node:worker_threads');
globalThis.self=globalThis;globalThis.postMessage=(value,transfer)=>parentPort.postMessage(value,transfer);
globalThis.close=()=>parentPort.close();
${bundle}
parentPort.on('message',data=>onmessage({data}))`;
const game={rng:name=>rng(name,seed),params:{seed},loading:{wardrobes:new Map()}};
const material=new MeshStandardMaterial();
const same=(a,b)=>a.constructor===b.constructor&&a.length===b.length&&
  Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength));
const verify=(packet,i)=>{
  const options=roster[i];
  assert.deepEqual(packet.options,options);
  game.loading.wardrobes.set(packet.seed,packet);
  const body=person(game,options);
  assert.equal(takeResident(game,{...options,age:101},body),undefined);
  const received=takeResident(game,options,body);
  assert.equal(game.loading.wardrobes.size,0);
  const actual=person(game,options);
  actual.random();
  const rig=model(actual,material,1);
  const street=tailoredGeometry(person(game,options),0,rig);
  for(const [wire,local] of [[received.fine,rig.mesh.geometry],[received.street,street]]){
    assert.ok(same(wire.index.array,local.index.array),'index mismatch on '+i);
    for(const [attr,a] of Object.entries(local.attributes))
      assert.ok(same(wire.attributes[attr].array,a.array),attr+' mismatch on '+i);
    assert.deepEqual(wire.groups,local.groups);
    assert.deepEqual(wire.drawRange,local.drawRange)
  }
};
for(const index of [0,5,13]){
  const worker=new Worker(source,{eval:true});
  await new Promise((resolve,reject)=>{
    let i=index,done=false;
    worker.on('message',packet=>{
      if(packet.done){done=true;return}
      if(packet.failed)return reject(Error('worker transfer failed'));
      verify(packet,i);i+=56
    });
    worker.once('error',reject);
    worker.once('exit',code=>code||!done||i<98?reject(Error('worker stopped early')):resolve());
    worker.postMessage({quality,seed,index,count:56})
  })
}
console.log('Transferred six paired wardrobes, byte-identical street and portrait attributes, indices and groups.');
