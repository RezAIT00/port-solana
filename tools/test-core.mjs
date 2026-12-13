import assert from 'node:assert/strict';
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,Scene,PerspectiveCamera,ShaderLib,Vector3,Vector4,MathUtils} from 'three';
import * as THREE from 'three';
import {validateBounds,firstInvalidPosition} from '../src/core/bounds.js';
import {createUploads,serviceLayout} from '../src/render/warm.js';
import {objectMotion} from '../src/render/motion.js';
import {createSun} from '../src/render/sun.js';
import {receiverTest} from '../src/render/receivers.js';
import {createLights} from '../src/render/lights.js';
import {materialTools} from '../src/render/materials.js';
import {createLod} from '../src/core/lod.js';

{
  const camera=new PerspectiveCamera(),geo=new BoxGeometry();
  const mask=new THREE.Uint8BufferAttribute(new Uint8Array(geo.attributes.position.count),1,true);
  mask.setX(0,1);
  geo.setAttribute('psResident',mask);
  const object=new THREE.SkinnedMesh(geo,new MeshStandardMaterial());
  const bone=new THREE.Bone();object.add(bone);object.bind(new THREE.Skeleton([bone]));
  const probe=serviceLayout({camera,characters:{robots:[{object}]}});
  assert.equal(probe.material,object.material);assert.equal(probe.skeleton,object.skeleton);
  assert.equal(probe.geometry.index.count,3);
  const attr=probe.geometry.attributes.psResident;
  assert.equal(attr.normalized,true);assert.ok(attr.array instanceof Uint8Array);
  assert.notEqual(attr.array.buffer,mask.array.buffer);
  assert.equal(attr.getX(0),mask.getX(geo.index.getX(0)));
  assert.ok(probe.position.y < -camera.far);
  probe.geometry.dispose();
  assert.equal(object.geometry.attributes.psResident,mask);
  assert.equal(serviceLayout({camera}),undefined);
  console.log('Service skin preload keeps the normalized vertex layout and leaves shared resources intact.');
}
const game={scene:new Scene(),camera:new PerspectiveCamera(),uniforms:{uNight:{value:0}}};
{
  const messages=[],log=console.error;
  const debug={},events={on(){}};
  const restore=validateBounds({THREE,scene:game.scene,debug,events,onBeforeRender(){}},()=> 'test-owner',()=> 'test-owner');
  const bad=new THREE.BufferGeometry();
  bad.setAttribute('position',new THREE.Float32BufferAttribute([0,1,2,3,NaN,5],3));
  try{
    console.error=(...args)=>messages.push(args.join(' '));
    bad.computeBoundingSphere();
    const mesh=new Mesh(bad);mesh.name='Heritage test';game.scene.add(mesh);
    await Promise.resolve();game.scene.remove(mesh);
  }finally{restore();console.error=log}
  assert.equal(debug.badBounds[0].owner,'test-owner');
  assert.equal(debug.badBounds[0].mesh,'Heritage test');
  assert.deepEqual(debug.badBounds[0].firstNonFinite,{index:4,vertex:1,component:'y',value:'NaN'});
  assert.ok(messages.some(m=>m.includes('[bounds]')));
  const mixed=new THREE.InterleavedBuffer(new Float32Array([0,1,2,3,4,5,6,Infinity]),4);
  assert.equal(firstInvalidPosition(new THREE.InterleavedBufferAttribute(mixed,3,1)).index,7);
  console.log('Passed late mesh naming, NaN, Infinity and interleaved position diagnostics.')
}
{
  const scene=new Scene(),camera=new PerspectiveCamera(60,16/9,.1,20000);
  const params={},tiles=[],cleared=[],renderer={domElement:new EventTarget(),
    state:{scissor:v=>cleared.push(v.toArray())},clear(){},shadowMap:{render(){
      shadow.updateMatrices(sun,camera);
      if(shadow.map.scissorTest)cleared.push(shadow.map.scissor.toArray());
      for(let face=0;face<shadow.getViewportCount();face++){
        const tile=shadow.getCamera(face).userData.psCascade;
        shadow.getViewport(face);
        assert.equal(shadow.getFrustum(face),shadow._frustums[tile]);
        tiles.push(tile)
      }
      shadow.needsUpdate=false
    }}};
  const api=createSun({scene,renderer,params}),sun=api.sun,shadow=sun.shadow;
  api.quality('high');sun.position.set(.7,.7,0).normalize();
  shadow.map={scissor:new Vector4()};
  const draw=()=>{
    cleared.length=tiles.length=0;camera.updateMatrixWorld();
    renderer.shadowMap.render([sun],scene,camera);
    assert.equal(shadow.getViewportCount(),4);
    return tiles
  };
  for(let i=0;i<4;i++)assert.deepEqual(draw(),[0,1,2,3]);
  const counts=[0,0,0,0];
  for(let i=0;i<6;i++){
    const prev=shadow._matrices.map(m=>m.clone());
    camera.position.x+=.7;draw();
    assert.equal(tiles.length,2);
    assert.deepEqual(cleared,tiles.map(t=>[(t&1)*2048,(t>>1)*2048,2048,2048]));
    for(const tile of tiles)counts[tile]++;
    for(let j=0;j<4;j++)if(!tiles.includes(j))assert.ok(prev[j].equals(shadow._matrices[j]));
  }
  assert.deepEqual(counts,[6,3,2,1]);
  for(let i=0;i<12;i++)draw();
  const cached=[0,0,0,0];
  for(let i=0;i<12;i++)for(const tile of draw())cached[tile]++;
  assert.deepEqual(cached,[12,6,2,1]);
  camera.position.x+=15;assert.deepEqual(draw(),[0,1,2,3]);
  params.shadowCache='0';assert.deepEqual(draw(),[0,1,2,3]);
  console.log('Passed 4-tile shadow cuts, scissored clears, staggered cadence and cached transforms.')
}
{
  const scene=new Scene(),camera=new PerspectiveCamera(),compiled=[],sent=[];
  const renderer={
    async compileAsync(root,eye,target){compiled.push({root,target})},
    initGeometry(o){sent.push(o)},initTexture(t){sent.push(t)},properties:{get:()=>({})}
  };
  const queue=createUploads({renderer,events:{on(){}},yieldFrame:async()=>{}});
  const material=new THREE.ShaderMaterial(),proxy=new Mesh(new BoxGeometry(),material);
  proxy.name='Preload private layer';proxy.visible=false;scene.add(proxy);
  const separate=new Mesh(new BoxGeometry(),new THREE.ShaderMaterial());
  const owner=new Scene();owner.add(separate);queue.composite(separate);
  await queue.prime(scene,camera,new Set());
  assert.equal(queue.stats.composites,2);
  assert.deepEqual(compiled.at(-1).root.children.map(o=>o.material),[separate.material,material]);
  assert.notEqual(compiled.at(-1).root,scene);
  assert.equal(compiled.at(-1).target,undefined);
  assert.equal(separate.parent,owner);assert.equal(proxy.parent,scene);
  assert.equal(sent.length,2);
  for(let i=0;i<3;i++){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(250002),3));
    const o=new Mesh(geo,material);queue.mesh(o);queue.mesh(o)
  }
  assert.equal(queue.stats.queued,3);
  for(let i=0;i<3;i++){queue.flush();assert.equal(queue.stats.queued,2-i)}
  assert.equal(queue.stats.peak,1000008);
  assert.equal(sent.length,5);
  const rig={mesh:new Mesh(new BoxGeometry(),material)},agent={rig,
    streetGeometry:new BoxGeometry(),fineGeometry:new BoxGeometry()};
  const actors=createUploads({renderer,events:{on(){}},yieldFrame:async()=>{},
    characters:{peds:[agent]},gameplay:{stream:{rigs:[agent]}}});
  await actors.prime(new Scene(),camera,new Set());
  assert.equal(actors.stats.wardrobeMeshes,2);
  assert.equal(sent.at(-1).geometry,agent.fineGeometry);
  assert.equal(sent.at(-2).geometry,agent.streetGeometry);
  assert.notEqual(rig.mesh.geometry,sent.at(-1).geometry);
  console.log('Passed unlit layers, detached resident LODs, shared attributes and 1 MiB stream queue.')
}
{
  const camera=new PerspectiveCamera(60,16/9,.1,24000),uniforms={};
  const make=(x,z)=>{
    const object=new Group();object.position.set(x,0,z);object.updateMatrix();
    return {object,position:object.position,speed:80,spec:{width:2,height:2,length:5}}
  };
  const a=make(-2,-8),b=make(4,-11),list=[a,b],params={};
  const motion=objectMotion({camera,vehicles:{list},params},uniforms),vp=camera.projectionMatrix;
  motion.update(vp,vp,false);
  assert.equal(uniforms.moving.value,0);
  const local=new Vector4(.8,.4,-.3,1),old=local.clone().applyMatrix4(a.object.matrix).applyMatrix4(vp);
  a.position.x+=80/60;a.object.rotation.y=.4;a.object.updateMatrix();list.reverse();
  motion.update(vp,vp,true);
  assert.equal(uniforms.moving.value,1);
  const now=local.clone().applyMatrix4(a.object.matrix).applyMatrix4(vp);
  const previous=now.applyMatrix4(uniforms.toBody.value[0]).applyMatrix4(uniforms.lastBody.value[0]);
  assert.ok(previous.sub(old).length()<1e-9);
  motion.update(vp,vp,true);
  assert.equal(uniforms.moving.value,0);
  params.vectors='0';motion.update(vp,vp,true);delete params.vectors;
  a.position.x+=.5;a.object.updateMatrix();motion.update(vp,vp,true);
  assert.equal(uniforms.moving.value,0);
  console.log('Passed rigid history at 80 m/s, fleet reorder, rotation, stationary bodies and history invalidation.')
}
const lights=createLights(game);
const lamp=lights.addStatic({position:[8,4,8],color:0xffefaa,intensity:10,range:9,nightOnly:true});
lights.update();
const data=lights.uniforms.psFixtures.value.image.data;
const cell=(128*256+128)*16;
assert.ok(data[cell]>0);
assert.equal(lights.uniforms.psFixturesOn.value,false);
game.uniforms.uNight.value=.85;
lights.update();
assert.equal(lights.uniforms.psFixturesOn.value,true);
lights.removeStatic(lamp);lights.update();
assert.equal(data[cell],0);
assert.equal(lights.uniforms.psFixtureBlocks.value,0);
for(let i=1;i<=19;i++)lights.addStatic({position:[8,4,8],color:0xffffff,intensity:i,range:9});
lights.update();
for(let i=0;i<16;i++)assert.equal(data[data[cell+i]*4+4],19-i);
assert.equal(lights.uniforms.psFixtureBlocks.value,4);
const pool=Array.from({length:12},()=>lights.acquireDynamic(()=>0));
assert.equal(lights.acquireDynamic(()=>1),null);
pool[3].release();
const beam=lights.acquireDynamic(()=>1,'spot');
assert.ok(beam.light.isSpotLight&&beam.light.target.parent===game.scene);
pool[3].release();
assert.equal(lights.acquireDynamic(()=>1),null);
beam.release();assert.equal(beam.light.intensity,0);
const render=game.render=materialTools(game,lights);
const fade={value:1},stages=[];
const source=new MeshStandardMaterial();
source.onBeforeCompile=()=>stages.push('first');
const m=render.prepareMaterial(source,{lodFade:fade,puddles:true,onBeforeCompile:()=>stages.push('second')});
assert.equal(m,source);
assert.equal(render.prepareMaterial(m),source);
const shader={...ShaderLib.standard,uniforms:{}};
m.onBeforeCompile(shader);
assert.deepEqual(stages,['first','second']);
for(const token of ['psE_air','psE_fade','psE_wet','psLocalLighting'])assert.ok(shader.fragmentShader.includes(token));
assert.ok(shader.vertexShader.includes('psE_pos'));
assert.equal(shader.uniforms.psE_fade,fade);
assert.equal(shader.uniforms.psFixtures,lights.uniforms.psFixtures);
assert.ok(shader.fragmentShader.includes('return vec2(film,pools);'));
const district={value:new Vector4(686,0,0,0)};
game.uniforms.uDistrictWet=district;
game.env={waterGLSL:'uniform vec4 uDistrictWet; vec2 psLocalWater(float x,float a,float b){return uDistrictWet.yz;}',
  wetVerticalGLSL:'float wallWater=psE_wet;'};
const regional={...ShaderLib.standard,uniforms:{}};
m.onBeforeCompile(regional);
assert.equal(regional.uniforms.uDistrictWet,district);
assert.match(regional.fragmentShader,/psE_local=psLocalWater\(psE_pos\.x,psE_film,psE_basins\)/);
assert.match(regional.fragmentShader,/psE_wet=psE_local\.x,psE_pool=psE_local\.y;[\s\S]*wallWater=psE_wet;/);
delete game.env;delete game.uniforms.uDistrictWet;
const parent=new Group(),near=new Mesh(undefined,m),far=new Mesh(undefined,new MeshStandardMaterial());
near.userData.shadow='receive';far.userData.shadow='none';
parent.add(near,far);render.prepareMaterial(far.material,{lodFade:true});render.prepareObject(parent);
assert.ok(near.receiveShadow&&!near.castShadow&&!far.castShadow&&!far.receiveShadow);
const lod=createLod(game),levels=[{distance:0,object:near},{distance:50,object:far}];
const place=d=>{game.camera.position.set(d,0,0);lod.update()};
assert.equal(lod.tileKey(-.01,-201),'-1,-2');
const stop=lod.add(parent,{levels,hysteresis:.1});
place(0);assert.ok(near.visible&&!far.visible);
place(51);assert.ok(!near.visible&&far.visible);
place(49);assert.ok(!near.visible&&far.visible);
place(43);assert.ok(near.visible&&!far.visible);stop();
lod.add(parent,{levels,fadeDistance:10});
place(42);assert.ok(near.visible&&far.visible);
assert.ok(Math.abs(fade.value-.8)<1e-6&&Math.abs(render.fadeFor(far.material).value+.2)<1e-6);
place(50);assert.ok(!near.visible&&far.visible);
// Every sampled ray ending in a visible receiver must survive the broad phase.
const cam=new PerspectiveCamera(60,16/9,.15,14000),test=receiverTest(cam);
const sun=new Vector3(),receiver=new Vector3();
const wall=new Mesh(new BoxGeometry(2,4,2));
wall.geometry.computeBoundingBox();
const split=new Vector4(18,65,61,0);
const rnd=()=>MathUtils.seededRandom();
for(let i=0;i<3000;i++){
  cam.position.set(800*rnd()-400,4+70*rnd(),900*rnd()-450);
  cam.rotation.set(.2-.5*rnd(),rnd()*6.28,0,'YXZ');cam.updateMatrixWorld();
  const depth=split.x+(split.y-split.x)*rnd();
  receiver.set((rnd()-.5)*depth*1.8,(rnd()-.5)*depth,-depth).applyMatrix4(cam.matrixWorld);
  if(receiver.y<0)continue;
  sun.set(rnd()-.5,.04+rnd(),rnd()-.5).normalize();
  wall.position.copy(receiver).addScaledVector(sun,rnd()*300);wall.rotation.y=rnd()*6.28;
  wall.updateMatrixWorld();
  assert.ok(test(wall,sun,split,i),'Dropped caster projecting onto a visible receiver');
}
cam.position.set(0,1,0);cam.rotation.set(0,0,0);cam.updateMatrixWorld();
wall.position.set(50,6,100);wall.updateMatrixWorld();
assert.equal(test(wall,sun.set(0,1,0),split,3500),false);
console.log('Passed swept shadow caster visibility checks.');
console.log('Passed light ranking, night filtering, pooled leases, shader hooks, shadow flags, LOD fades and hysteresis.');
