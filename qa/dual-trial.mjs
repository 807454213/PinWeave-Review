import {readFileSync,readdirSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {digest,decode} from '../capture.mjs';
import {external} from '../sources.mjs';
import {renderReport} from '../report/index.mjs';
import {wiringCsv} from '../report/rows.mjs';

const [action,target,...rest]=process.argv.slice(2);
const local=f=>fileURLToPath(new URL('../'+f,import.meta.url));
const source=f=>readFileSync(local('examples/dual-feed/'+f));
const name='接线记录.json',skill='.agents/skills/pinweave-check/SKILL.md';
try{
 if(!target||rest.length||!['prepare','check'].includes(action))throw Error('用法：node qa/dual-trial.mjs prepare|check <外部项目目录>');
 const dir=resolve(target),out=join(dir,'验线报告'),manifest=join(dir,name);
 const pair=decode(source('pair.json'));
 // Do not include the exercise title, expected issue or readme in the prompt directory.
 pair.id='PC-17';delete pair.scope;
 const files={'control.json':source('control.json'),'module.json':source('module.json'),
   [name]:Buffer.from(JSON.stringify(pair,null,2)+'\n')};
 if(action==='prepare'){
   mkdirSync(dir);
   for(const [f,data] of Object.entries(files))writeFileSync(join(dir,f),data,{flag:'wx'});
   execFileSync(process.execPath,[local('link-skill.mjs'),dir],{windowsHide:true});
 }
 assert.equal(realpathSync(join(dir,skill)),realpathSync(local(skill)),'技能入口未连接主干');
 const inputs={};
 for(const [f,data] of Object.entries(files)){
   inputs[f]=digest(readFileSync(join(dir,f)));
   assert.equal(inputs[f],digest(data),f+' 有变更');
 }
 const summary={inputs,entryLinked:true};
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
