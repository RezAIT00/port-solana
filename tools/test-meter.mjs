import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {createMeter} from '../src/render/meter.js';

const listeners={},tile={width:24,height:12},dst=new Uint8Array(1152);
let renderTarget=null,timeout=false,reads=0,copies=0,last=0;
const gl={
  PIXEL_PACK_BUFFER:1,WAIT_FAILED:2,TIMEOUT_EXPIRED:3,
  bindBuffer(){},createBuffer(){return {}},deleteBuffer(){},bufferData(){},
  fenceSync(){return {}},deleteSync(){},isContextLost(){return false},
  clientWaitSync(f,flags,wait){assert.equal(wait,0);return timeout?3:4},
  readPixels(){copies++},getBufferSubData(){reads++;last=frame}
};
const renderer={getContext:()=>gl,readRenderTargetPixelsAsync(){return 'other'},
  getRenderTarget:()=>renderTarget,setRenderTarget(t){renderTarget=t},getActiveCubeFace(){},getActiveMipmapLevel(){}};
const camera=new PerspectiveCamera(),streamStats={pending:0},stats={queued:0};
const meter=createMeter({renderer,camera,lod:{streamStats},render:{uploads:{stats}},
  city:{districtAt:x=>x<0?'west':'east'},params:{},events:{on:(name,f)=>listeners[name]=f}});
const request=()=>renderer.readRenderTargetPixelsAsync(tile,0,0,24,12,dst);
let frame=0;
function advance(n=1){
  while(n-->0){frame++;meter.poll();meter.guard()}
}
advance();
const first=request();
advance();assert.equal(copies,1);assert.equal(renderTarget,null);
advance(2);assert.equal(reads,0);
advance();assert.equal(reads,0);
camera.position.z+=1000;
const cut=frame+1;
advance(30);
assert.equal(reads,0);
advance();assert.equal(await first,dst);assert.equal(last-cut,30);
const second=request();
camera.position.x=-.01;
advance(30);assert.equal(copies,1);
stats.queued=6;advance(40);stats.queued=0;
streamStats.pending=2;advance(12);streamStats.pending=0;
assert.equal(copies,1);
timeout=true;advance(4);assert.equal(reads,1);
timeout=false;advance(6);
assert.equal(await second,dst);assert.equal(reads,2);
const third=request();
camera.rotateY(Math.PI);meter.guard();
advance(8);listeners['render:lost']();
await assert.rejects(third,/context lost/);
assert.equal(meter.stats.cuts,3);assert.equal(meter.stats.dropped,1);
assert.equal(renderer.readRenderTargetPixelsAsync({},0,0,1,1,dst),'other');
console.log('Meter holds through cuts, pending uploads, district changes and timeout fences. Recovery and unrelated readbacks verified.');
