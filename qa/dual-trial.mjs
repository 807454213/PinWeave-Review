import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {digest,decode} from '../capture.mjs';
import {external} from '../sources.mjs';
import {renderReport} from '../report/index.mjs';
import {wiringCsv} from '../report/rows.mjs';
import {offlineProject} from './offline-project.mjs';

try{
 const {action,out,manifest,summary}=offlineProject('dual-feed',pair=>{
   // No exercise title or expected issue in the prompt directory.
   pair.id='PC-17';delete pair.scope;
 });
 if(action==='check'){
   const read=f=>readFileSync(join(out,f));
   const names=['index.html','input.csv','result.json'];
   assert.deepEqual(readdirSync(out).sort(),names);
   const record=decode(read('result.json')),{original:r,separate}=record;
   assert.deepEqual(r,JSON.parse(JSON.stringify(await external(manifest,{}))));
   assert.equal(r.code,1);assert.equal(r.repair.reason,'SHARED_NET');
   assert.equal(r.recheckSkipped.reason,'SHARED_NET');
   assert.equal(r.lines.filter(l=>(l.pairReason??l.reason)==='OK').length,3);
   assert.equal(r.sharedNets[0].reason,'RAIL_CONFLICT');
   assert.deepEqual(r.sharedNets[0].wires,['orange','red']);
   assert.deepEqual(r.sharedNets[0].nets.find(n=>n.side==='B'&&n.net==='VIN')?.pins,['CN4.2','CN4.3']);
   assert.equal(r.solution,null);assert.equal(r.verification,null);assert.equal(r.independent,undefined);assert.equal(separate,null);
   assert.equal(digest(read('index.html')),digest(renderReport(record)));
   assert.equal(digest(read('input.csv')),digest(wiringCsv(r.lines)));
   Object.assign(summary,{original:r.code,reason:r.sharedNets[0].reason,wires:r.sharedNets[0].wires,
     candidate:r.solution,separate,filesSha256:Object.fromEntries(names.map(f=>[f,digest(read(f))]))});
 }
 console.log(JSON.stringify(summary,null,2));
}catch(e){console.error(e.message.slice(0,480));process.exitCode=2}
