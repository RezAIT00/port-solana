import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,readdir,rmdir,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {appendEntry,recordBounds} from './board.mjs';
import {checkBudgets} from './landing-report.mjs';
const view={name:'terraces_street',calls:1700,triangles:5000000,
  draws:{buildings:{calls:580,triangles:1650000,shadowCalls:50,shadowTriangles:500000}},
  peakDraws:{buildings:{calls:350,triangles:1400000,shadowCalls:100,shadowTriangles:1100000}}};
// Adding maxima across different frames would invent a budget violation.
assert.deepEqual(checkBudgets([view]),{flags:{},rows:[],global:[]});
view.peakDraws.buildings.shadowTriangles++;
view.maxTriangles=8000001;
view.ownerPeaks={gameplay:{calls:155,visibleCalls:153,triangles:90000,visibleTriangles:80000}};
const peaks=checkBudgets([view]);
assert.deepEqual(peaks.global,[view.name]);
assert.deepEqual(peaks.flags,{buildings:[view.name],gameplay:[view.name]});
assert.deepEqual(peaks.rows.map(row=>[row.owner,row.visible,row.triangles]),
  [['buildings',false,2500001],['gameplay',true,90000]]);
const temp=await mkdtemp(join(tmpdir(),'ps-bounds-'));
const board=join(temp,'docs/board'),file=join(board,'characters.md'),trace=join(temp,'out/engine/bounds');
await mkdir(board,{recursive:true});
await writeFile(file,'## Characters\nOriginal entry');
const event={mesh:'ped 3',owner:'characters',geometry:'jacket',
  firstNonFinite:{index:13,vertex:4,component:'y',value:'NaN'}};
assert.equal(await recordBounds(event,temp),true);
assert.equal(await recordBounds(event,temp),false);
await assert.rejects(appendEntry('characters','note','unauthorized',temp),/restricted/);
const body=await readFile(file,'utf8');
assert.match(body,/ped 3 .*vertex 4 component y scalar 13 = NaN/);
assert.ok(body.endsWith('Original entry'));
assert.equal(body.match(/QA P1/g).length,1);
const traces=await readdir(trace);
assert.equal(traces.length,1);
const report=join(trace,traces[0]);
assert.deepEqual(JSON.parse(await readFile(report,'utf8')),event);
await unlink(report);await unlink(file);
for(const d of [board,join(temp,'docs'),trace,join(temp,'out/engine'),join(temp,'out'),temp])await rmdir(d);
console.log('Bounds alerts file once on the owner board and retain the full trace.');
