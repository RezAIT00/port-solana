import assert from 'node:assert/strict';
import {options,withBrowser} from './harness.mjs';
const opt=options();
if(opt.perf)opt.trackGpu=true;
await withBrowser(opt,async({page,gpu,url})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(url+'?'+opt.params);
  await page.waitForFunction(()=>window.__READY__||window.__FATAL__,null,{timeout:120000});
  async function state(){
    return page.evaluate(()=>{
      const g=window.__GAME__;
      return {state:g.state,photo:g.debug.photo,freecam:g.debug.freecam,errors:g.errors,
        ready:window.__READY__,loaded:g.modules.map(m=>m.name),position:g.player?.position.toArray(),
        scale:g.render.scale,width:g.uniforms.uResolution.value.x,quality:g.render.quality}
    })
  }
  const initial=await state();
  assert.equal(initial.ready,true);assert.equal(initial.loaded.length,10);assert.equal(initial.state,'title');
  async function press(key){
    await page.keyboard.down(key);await page.waitForTimeout(120);await page.keyboard.up(key);await page.waitForTimeout(120)
  }
  await press('Enter');
  const game=await state();assert.equal(game.state,'playing');
  await page.keyboard.down('w');await page.waitForTimeout(550);await page.keyboard.up('w');
  assert.ok((await state()).position.some((p,i)=>i!==1&&Math.abs(p-game.position[i])>.05),'Player failed to move');
  await press('F2');assert.equal((await state()).photo,true);
  await press('F2');assert.equal((await state()).photo,false);
  await press('p');assert.equal((await state()).state,'paused');
  await press('p');assert.equal((await state()).state,'playing');
  await press('m');assert.equal((await state()).state,'map');
  await press('m');assert.equal((await state()).state,'playing');
  const driving=await page.evaluate(async()=>{
    const g=window.__GAME__,lane=g.city.roads.nearestLane(-697,0).lane;
    const [x,y,z]=lane.points[1],next=lane.points[2];
    const v=g.vehicles.spawn('sedan',{position:[x,y,z],heading:Math.atan2(next[0]-x,next[2]-z),seed:442});
    g.player.enterVehicle(v,true);
    for(let i=0;i<12;i++)await g.yieldFrame();
    return g.player.mode
  });
  assert.equal(driving,'vehicle');
  await page.keyboard.down('w');await page.waitForTimeout(800);await page.keyboard.up('w');
  const speed=await page.evaluate(()=>window.__GAME__.player.vehicle?.speed);
  assert.ok(speed>.2,'No drive response');
  let flight;
  if(await page.evaluate(()=>!!window.__GAME__.player.vehicle?.flight)){
    const before=await page.evaluate(()=>window.__GAME__.player.vehicle.position.y);
    await page.keyboard.down('Space');await page.waitForTimeout(900);await page.keyboard.up('Space');
    const after=await page.evaluate(()=>window.__GAME__.player.vehicle.position.y);
    await press('h');
    const hold=await page.evaluate(()=>window.__GAME__.player.vehicle.flight.hoverHold);
    await page.keyboard.down('ControlLeft');await page.waitForTimeout(350);
    const down=await page.evaluate(()=>window.__GAME__.input.flight.lift);
    await page.keyboard.up('ControlLeft');
    flight={before,after,hold,down};
    assert.ok(after>before+.1,'No liftoff '+JSON.stringify(flight));
    assert.ok(hold&&down===-1,'Flight controls '+JSON.stringify(flight))
  }
  await page.evaluate(()=>window.__GAME__.player.exitVehicle(true));
  assert.equal(await page.evaluate(()=>window.__GAME__.player.mode),'foot');
  const modes=[];
  for(const q of ['medium','low','ultra','high']){
    await page.evaluate(q=>{
      const g=window.__GAME__;g.render.setScale(.8);g.render.setQuality(q)
    },q);
    await page.evaluate(async()=>{for(let i=0;i<12;i++)await window.__GAME__.yieldFrame()});
    const s=await state();
    assert.equal(s.quality,q);assert.equal(s.width,Math.floor(opt.w*.8));
    modes.push(s.quality)
  }
  const final=await state();assert.deepEqual(final.errors,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({gpu,title:initial.state,loaded:initial.loaded,movement:true,photo:true,pause:true,map:true,speed,flight,modes,errors}))
})
