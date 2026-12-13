import assert from 'node:assert/strict';
import {Box3,Vector3,Group,PerspectiveCamera} from 'three';
import {createLod} from '../src/core/lod.js';
import {createInput} from '../src/core/input.js';
import {standardShots} from '../src/core/shots.js';
import {standard,legacy} from './standard.mjs';

const game={camera:new PerspectiveCamera(),state:'playing',player:{vehicle:{}},debug:{shots:new Map(),addShot(k,v){this.shots.set(k,v)}}};
standardShots(game);
assert.equal(standard.length,18);
for(const k of [...standard,...legacy])assert.ok(game.debug.shots.has(k),k);
const lod=createLod(game),p=game.camera.position;
const far=lod.impostor({profile:[[0,90],[1800,52],[3200,1]]});
assert.equal(far.geometry.boundingSphere.radius>1500,true);
const root=new Group(),near=new Group(),mid=new Group();
const bounds=new Box3(new Vector3(-90,0,-90),new Vector3(90,3200,90));
const release=lod.mega(root,{near,mid,far,bounds});
for(const [x,y,level] of [[20,3000,near],[780,2000,mid],[6020,300,far],[10,6000,far]]){
  p.set(x,y,0);lod.update();assert.deepEqual(root.children.filter(o=>o.visible),[level])
}
assert.equal(far.parent,root);
assert.equal(near.parent,null);assert.equal(mid.parent,null);
p.set(24,2800,0);lod.update(1/60);
assert.equal(near.parent,root);assert.ok(near.visible&&!far.visible);
root.clear();release();
assert.equal(root.children.length,0);
assert.equal(lod.streamStats.active,0);
const tierChanges=lod.streamStats.updates;
assert.ok(tierChanges>=4);
const registered=[],loaded=new Set(),prepared=new Map();
let missed=0;
for(let i=0;i<80;i++){
  const x=i%40*200,y=i>=40?295:0;
  registered.push(lod.stream({bounds:new Box3(new Vector3(x,y,-10),new Vector3(x+30,y+10,10)),range:110,
    prefetch:()=>prepared.set(i,p.x),load:()=>loaded.add(i),unload:()=>loaded.delete(i)}))
}
for(let step=0;step<6300;step++){
  p.set(-300+step*(80/60),300,0);lod.update(1/60);
  const i=Math.round(p.x/200);
  if(i>=0&&i<40&&Math.abs(p.x-i*200)<70&&!loaded.has(i+40))missed++;
  for(const cell of loaded)assert.ok(cell>=40)
}
assert.equal(missed,0);
assert.equal(prepared.size,40);
assert.ok(prepared.get(41)<200-110-160,'Airborne cells should prefetch one tier before attachment');
assert.equal(lod.streamStats.updates-tierChanges,80);
registered.forEach(f=>f());
assert.equal(lod.streamStats.active,0);

globalThis.window=new EventTarget();
let controller=null;
Object.defineProperty(navigator,'getGamepads',{value:()=>[controller]});
const input=createInput(new EventTarget(),game);
const key=(code,down=true,ctrlKey=false)=>{
  const event=Object.assign(new Event(down?'keydown':'keyup'),{code,ctrlKey});
  window.dispatchEvent(event)
};
key('KeyW');key('KeyA');key('Space');key('KeyH');input.beginFrame(1/60);
assert.deepEqual(input.flight,{throttle:1,bank:-1,lift:1,hoverPressed:true,lookX:0,lookY:0});
input.endFrame();key('Space',false);key('ControlLeft',true,true);input.beginFrame(1/60);
assert.equal(input.flight.lift,-1);assert.equal(input.flight.hoverPressed,false);
window.dispatchEvent(new Event('blur'));
controller={axes:[1,.8,.7,.8],buttons:Array.from({length:16},(_,i)=>({value:i===6?.86:0,pressed:i===14}))};
input.beginFrame(1/60);assert.equal(input.flight.throttle,-.86);assert.ok(input.flight.bank>.99&&input.flight.lift<-.7);
assert.ok(input.flight.hoverPressed&&input.mouse.dx>0&&input.mouse.dy>0);
input.endFrame();input.beginFrame(1/60);assert.ok(!input.flight.hoverPressed);
console.log('Passed both camera sets, 3.2 km tower tiers, 80 m/s flight through 40 airborne cells, keyboard and gamepad.')
