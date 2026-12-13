// Exercise a real module response failure with no changes to the shared tree.
import assert from 'node:assert/strict';
import {load,options,withBrowser} from './harness.mjs';
const opt={...options(),w:400,h:225,warm:.1,only:'materials',file:false};
await withBrowser(opt,async ctx=>{
  const {page}=ctx;
  const selector='**/src/materials/index.js';
  await page.route(selector,route=>route.fulfill({status:404,contentType:'text/javascript',body:''}));
  const broken=await load(ctx,opt,'core_approach');
  assert.ok(broken.errors.some(e=>/Module load failed \(HTTP 404\).*materials\/index.js/.test(e)));
  await page.unroute(selector);
  const clean=await load(ctx,{...opt,only:'none'},'core_approach');
  assert.deepEqual(clean.errors,[]);
  assert.ok(await page.evaluate(()=>window.__READY__));
  console.log('Missing material module reported as a shot error. Next navigation clean.')
})
