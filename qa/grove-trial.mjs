import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {decode} from '../capture.mjs';
import {external} from '../sources.mjs';
import {verifyReport} from '../report/index.mjs';
import {offlineProject} from './offline-project.mjs';

try{
 const {action,out,manifest,summary}=offlineProject('grove',pair=>{
   pair.id='AX-25';
   pair.scope='两端是不同规格的插座。核对标称 3.3 V 条件，假定主板未额外启用上拉。没有实物测量记录。';
   pair.a.netlist='control.json';pair.b.netlist='module.json';
 });
 if(action==='check'){
   const board=decode(readFileSync(new URL('../examples/grove/board-map.json',import.meta.url)));
   const pins=board.pins.map(p=>p.b);
   assert.deepEqual(readdirSync(out).sort(),['assembly.csv','candidate.csv','index.html','input.csv','result.json']);
   const {original:r,separate:s}=decode(readFileSync(join(out,'result.json')));
   assert.deepEqual(r,JSON.parse(JSON.stringify(await external(manifest,{}))));
   assert.deepEqual(r.lines.map(l=>l.reason),['SIGNAL','SIGNAL','SIGNAL','SIGNAL']);
   assert.equal(r.moves,4);assert.deepEqual(r.solution,pins);
   assert.deepEqual(r.verification.lines.map(l=>({a:l.a.pin,b:l.b.pin})),board.pins);
   assert.deepEqual([r.code,r.verification.code,s.code],[1,0,0]);
   assert.deepEqual(s.lines,r.verification.lines);assert.deepEqual(s.map,pins);
   assert.deepEqual(s.source,r.source);assert.equal(s.agrees,true);
   assert.ok(s.lines.every(l=>l.code===0));
   const checks=verifyReport(out);
   Object.assign(summary,{original:r.code,moves:r.moves,map:pins,candidate:r.verification.code,
     separate:s.code,agrees:s.agrees,matching:s.lines.length,...checks});
 }
 console.log(JSON.stringify(summary,null,2));
}catch(e){console.error(e.message.slice(0,480));process.exitCode=2}
