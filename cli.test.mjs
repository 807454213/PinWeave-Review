import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {readFileSync} from 'node:fs';
import {contentDigest} from './capture.mjs';

const path=x=>fileURLToPath(new URL(x,import.meta.url));
const q=path('examples/qwiic/pair.json'),bench=path('examples/bench.json');
function invoke(script,args,status){
 const p=spawnSync(process.execPath,[path(script),...args],{cwd:tmpdir(),encoding:'utf8',windowsHide:true,maxBuffer:8000000});
 assert.equal(p.status,status,p.stderr+' '+script);
 if(status===2){assert.equal(p.stdout,'');assert.ok(p.stderr.trim());return p.stderr}
 const r=JSON.parse(p.stdout);
 if(script==='run.mjs'&&args[0]==='check')assert.equal(r.code,status);
 return r;
}
const check=(status,...args)=>invoke('run.mjs',['check',...args],status);
test('public schematic projections match keyed pads, signals and peer paths',()=>{
 const r=check(0,q);
 assert.equal(r.repair.reason,'ALIGNED');assert.equal(r.pending.length,0);
 assert.match(r.scope,/3.3 V nominal/);
 assert.deepEqual(r.lines.map(l=>[l.a.net,l.b.net,l.reason]),[
   ['GND','GND','OK'],['+3V3','VDD','OK'],['SDA1','D1/SDA/PICO','OK'],['SCL1','D0/SCL/SCK','OK']]);
 assert.ok(r.lines[2].a.peers.includes('IC2.34'));assert.ok(r.lines[3].b.peers.includes('OLED1.16'));
 const swapped=check(1,q,'--wire','1,2,4,3');
 assert.deepEqual(swapped.solution,['1','2','3','4']);
 assert.equal(swapped.moves,2);assert.equal(swapped.independent.agrees,true);
});
test('external inspect and raw pair without declarations stop at draft',()=>{
 const host=path('net/Host4.json'),other=path('net/Node6.json');
 const sheet=invoke('run.mjs',['inspect',host,'--ref','J2'],0);
 assert.equal(sheet.pins['1'].net,'GND');
 const r=check(3,'--a',host,'--ref-a','J2','--b',other,'--ref-b','J1');
 assert.ok(r.pending.includes('UNCONFIRMED_WIRES'));assert.equal(r.solution,null);
 assert.equal(r.lines.length,0);assert.equal(r.draft.length,4);
});
test('CLI rejects structural faults with a reason and never suggests a move',()=>{
 for(const [map,reason] of [['1,-,3,4','OPEN'],['1,1,3,4','DUPLICATE']]){
    const r=check(1,bench,'--wire',map);
    assert.equal(r.repair.reason,reason);assert.ok(r.repair.message);assert.equal(r.solution,null);
    assert.equal(r.verification,null);assert.equal(r.moves,null);
 }
});
test('live errors never return a cached answer',()=>{
 assert.match(check(2,q,'--live'),/缺少工程/);
 assert.match(check(2,bench,'--live','--eda',path('not-an-eda-binary.exe')),/EDA/);
 assert.match(check(2,bench,'--a',path('net/Host4.json'),'--live'),/输入类型/);
 assert.match(check(2,bench,'--a',path('eda/PinWeave-Bench-1221.eprj3')),/输入类型/);
 assert.match(check(2,bench,'--ref-a','absent'),/位号/);
});
test('only copy-specific ID and property order may vary between sessions',()=>{
 const raw=JSON.parse(readFileSync(path('net/Host4.json'),'utf8'));
 const key=contentDigest(JSON.stringify(raw));
 raw.projectId='different';
 assert.equal(contentDigest(JSON.stringify(Object.fromEntries(Object.entries(raw).reverse()))),key);
 Object.values(Object.values(raw.components)[0].pinInfoMap)[0].net='reassigned';
 assert.notEqual(contentDigest(JSON.stringify(raw)),key);
});
test('project skill is runnable on a newly generated 23-pin harness, including negative controls',()=>{
 const smoke=invoke('skill-smoke.mjs',[],0);
 assert.equal(smoke.pins,23);assert.equal(smoke.moves,3);assert.equal(smoke.separate,0);
 assert.equal(smoke.missingView,3);assert.equal(smoke.badRecheck.agrees,false);
});
