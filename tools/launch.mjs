// Capture an actual live ascent once. Waiting for the end of a five-second
// performance window would miss the shuttle entirely. This is called before
// profiling starts, so PNG readback cannot distort the 1% low.
export async function captureLaunch(page,png){
  const state=await page.evaluate(async()=>{
    const g=window.__GAME__,life=g.gameplay?.life,site=life?.feature;
    if(site?.kind!=='launch')return;
    const deadline=performance.now()+9000;
    while(performance.now()<deadline){
      const event=life.active.get(site);
      const height=event?.ship?.position.y-site.y;
      if(event?.live&&height>=(life.launcher?32:9)){
        const launch=life.launcher,cloud=launch?.wake;
        return {height,age:event.t-event.start,site:[site.x,site.y,site.z],
          hold:launch?.hold,plumeKey:launch?.key?.w,steamVisible:!!cloud?.visible,
          volumeVisible:!!cloud?.userData.banks?.visible,steamInstances:cloud?.geometry?.instanceCount,
          jetsVisible:!!launch?.jets?.visible}
      }
      await g.yieldFrame()
    }
    throw Error('Launch vignette did not reach liftoff')
  });
  if(state)await page.screenshot({path:png,timeout:60000});
  return state
}
