import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {external,json} from './sources.mjs';
import {verifyReport} from './report/index.mjs';
import {wiringCsv} from './report/rows.mjs';

const skill='.agents/skills/pinweave-check/scripts/review.mjs';
function folder(t){
 const dir=mkdtempSync(join(tmpdir(),'pinweave-lock-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
}
function save(dir,name,data){
 const path=join(dir,name);
 writeFileSync(path,JSON.stringify(data),{flag:'wx'});
 return path;
}
function run(entry,args,status){
 const p=spawnSync(process.execPath,[entry,...args],{encoding:'utf8',windowsHide:true});
 assert.equal(p.status,status,p.stderr||'wrong exit status');
 return JSON.parse(p.stdout);
}
function uart(dir,i,b){
 const spec=json('examples/uart.json');
 for(const port of [spec.a,spec.b,spec.before])port.netlist=resolve('examples',port.netlist);
 spec.wires[i].locked=true;
 if(b!==undefined)spec.wires[i].b=b;
 return save(dir,'input.json',spec);
}
function equivalent(dir){
 // Two functionally interchangeable grounds still have distinct latches.
 const pad=(number)=>({number,net:'COM'});
 const def={props:{Designator:'P'},pinInfoMap:[pad('01'),pad(1),pad('B2')]};
 const port={netlist:'ground.json',ref:'P',source:'layout',view:'pad numbers',
   contracts:{COM:{role:'ground',signal:'return'}}};
 save(dir,'ground.json',{components:{P:def}});
 return save(dir,'input.json',{a:port,b:port,wires:[
   {id:'cat',a:'01',b:'01',locked:true},{id:'dog',a:1,b:1},{id:'fox',a:'B2',b:'B2'}],recheck:[1,'01','B2']});
}
test('manual --wire cannot relabel a locked pin as ALIGNED, even if all six signals fit',t=>{
 const dir=folder(t),manifest=uart(dir,2,3),out=join(dir,'preview');
 const original=run('run.mjs',['check',manifest],1);
 assert.equal(original.repair.reason,'LOCKED');
 assert.equal(original.wireSource,undefined);
 const moved=run('run.mjs',['check',manifest,'--wire','1,2,4,3,5,6','--out',out],1);
 assert.equal(moved.repair.reason,'LOCK_VIOLATION');
 assert.equal(moved.wireSource,'--wire');
 assert.deepEqual(moved.lockViolations,[{wire:'W03',expected:'3',actual:'4'}]);
 assert.equal(moved.lines[2].pairReason,'OK');
 assert.equal(moved.lines[2].reason,'LOCK_VIOLATION');
 assert.equal(moved.lines[2].lockedAt,'3');
 assert.equal(moved.code,1);assert.equal(moved.solution,null);assert.equal(moved.verification,null);
 assert.equal(moved.recheckSkipped.reason,'LOCK_VIOLATION');
 assert.equal(moved.examined,0);assert.equal(moved.impossible,false);
 assert.match(readFileSync(join(out,'input.csv'),'utf8'),/LOCK_VIOLATION/);
 assert.equal(verifyReport(out).consistent,true);
 assert.equal(json(manifest).wires[2].b,3);
});
test('a retained lock allows a different pair to move and accepts numeric and string versions of the same pin',async t=>{
 const file=uart(folder(t),0,1);
 const original=await external(file,{});
 assert.equal(original.repair.reason,'VERIFIED');
 assert.equal(original.independent.agrees,true);
 const candidate=await external(file,{wire:'1,2,4,3,5,6'});
 assert.equal(candidate.code,0);assert.equal(candidate.lockViolations,undefined);
 assert.equal(candidate.lines[0].locked,true);
});
test('table-only conflict is not hidden by electrically identical ground terminals or by an aligned original',async t=>{
 const dir=folder(t),file=equivalent(dir),out=join(dir,'result');
 const violation=[{wire:'cat',expected:'01',actual:'1'}];
 const initial=await external(file,{});
 assert.equal(initial.code,0);assert.equal(initial.repair.reason,'ALIGNED');
 assert.deepEqual(initial.independent,{map:['1','01','B2'],code:1,agrees:false});
 assert.deepEqual(initial.tableDetail.lockViolations,violation);
 const summary=run(skill,[file,'--out',out],0);
 assert.equal(summary.separate.code,1);assert.equal(summary.separate.agrees,false);
 assert.deepEqual(summary.separate.lockViolations,violation);
 const {original,separate}=json(join(out,'result.json'));
 assert.equal(original.code,0);
 assert.equal(separate.code,1);assert.equal(separate.lines[0].reason,'LOCK_VIOLATION');
 assert.deepEqual(separate.lockViolations,violation);
 assert.match(readFileSync(join(out,'assembly.csv'),'utf8'),/LOCK_VIOLATION/);
 assert.equal(verifyReport(out).consistent,true);
});
test('structural errors remain visible along with a moved lock, including a disconnected terminal',async t=>{
 const file=uart(folder(t),0);
 for(const [wire,reason,actual] of [['-,2,3,4,5,6','OPEN',null],['2,2,3,4,5,6','DUPLICATE','2']]){
   const r=await external(file,{wire});
   assert.equal(r.code,1);assert.equal(r.repair.reason,reason);
   assert.equal(r.lines[0].reason,reason);
   assert.ok(wiringCsv(r.lines).includes(reason+'+LOCK_VIOLATION'));
   assert.deepEqual(r.lockViolations,[{wire:'W01',expected:'1',actual}]);
   assert.equal(r.solution,null);
 }
});
test('an override does not hide an invalid or originally disconnected lock anchor',async t=>{
 const invalid=uart(folder(t),2,'different');
 await assert.rejects(external(invalid,{wire:'1,2,4,3,5,6'}),/找不到针号/);
 const blank=await external(uart(folder(t),2,null),{wire:'1,2,4,3,5,6'});
 assert.equal(blank.code,1);
 assert.deepEqual(blank.lockViolations,[{wire:'W03',expected:null,actual:'4'}]);
});
