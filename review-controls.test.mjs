import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const local=name=>fileURLToPath(new URL(name,import.meta.url));
const entry=local('.agents/skills/pinweave-check/scripts/review.mjs');
const example=local('examples/bench.json');
function fixture(t,aligned=false){
 const dir=mkdtempSync(join(tmpdir(),'pinweave check '));
 t.after(()=>{
   if(dirname(dir)===resolve(tmpdir())&&basename(dir).startsWith('pinweave check '))rmSync(dir,{recursive:true});
 });
 const spec=JSON.parse(readFileSync(example,'utf8'));
 for(const port of [spec.a,spec.b,spec.before])for(const key of ['project','netlist'])port[key]=resolve(dirname(example),port[key]);
 if(aligned)spec.wires.forEach((w,i)=>{w.b=spec.recheck[i]});
 const file=join(dir,'接线记录.json'),report=join(dir,'核对.json');
 function run(status,{cli=false,restricted=false,live=false}={}){
   writeFileSync(file,JSON.stringify(spec));
   const args=cli?[local('run.mjs'),'check',file]:[entry,file,'--report',report];
   if(live)args.push('--live');
   if(restricted)args.unshift('--permission','--allow-fs-read=*','--allow-fs-write='+dir);
   const p=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',windowsHide:true,maxBuffer:8000000});
   assert.equal(p.status,status,p.stderr);
   if(status===2){
     assert.equal(p.stdout,'');assert.equal(existsSync(report),false);assert.ok(p.stderr.trim());
     return p.stderr;
   }
   const summary=JSON.parse(p.stdout);
   assert.equal(summary.code,status);
   if(cli)return summary;
   const data=JSON.parse(readFileSync(report,'utf8'));
   assert.equal(data.original.code,status);
   assert.equal(summary.separate?.agrees,data.separate?.agrees);
   return {...data,summary};
 }
 return {spec,run};
}
test('a supplied table without an eligible target is explicitly stopped in the CLI and Skill summary',t=>{
 for(const [cause,code,edit] of [
   ['UNKNOWN',3,s=>delete s.b.view],
   ['OPEN',1,s=>{s.wires[1].b=null}],
   ['DUPLICATE',1,s=>{s.wires[1].b=s.wires[2].b}],
   ['INCOMPATIBLE',1,s=>{s.a.contracts['3V3'].drive=[4.9,5.1]}]
 ]){
   const {spec,run}=fixture(t,true);edit(spec);
   const {summary,original,separate}=run(code,{restricted:true});
   assert.equal(separate,null);assert.equal(original.independent,undefined);
   assert.equal(original.recheckSkipped.reason,cause);
   assert.match(original.recheckSkipped.message,/装配表.*未执行/);
   assert.deepEqual(summary.recheckSkipped,original.recheckSkipped);
   assert.deepEqual(run(code,{cli:true}).recheckSkipped,original.recheckSkipped);
 }
});
test('an absent table is distinct from a blocked table',t=>{
 const {spec,run}=fixture(t,true);delete spec.recheck;
 const {summary,original,separate}=run(0,{restricted:true});
 assert.equal(original.recheckSkipped,undefined);assert.equal(separate,null);
 assert.equal(summary.recheckSkipped,undefined);assert.equal(summary.tableProvided,false);
});
test('aligned original does not hide a conflicting assembly table',t=>{
 const {spec,run}=fixture(t,true);
 spec.recheck=['2','1','4','3'];
 const {original,separate,summary}=run(0);
 assert.equal(original.solution,null);assert.equal(original.moves,0);
 assert.equal(separate?.code,1);assert.equal(separate.agrees,false);
 assert.deepEqual(separate.lines.filter(l=>l.code).map(l=>l.wire),['clock','data']);
 assert.deepEqual(summary.separate.differences,[
   {wire:'clock',expected:'3',actual:'4',reason:'SIGNAL'},
   {wire:'data',expected:'4',actual:'3',reason:'SIGNAL'}
 ]);
 assert.deepEqual(run(0,{cli:true}).independent,{map:spec.recheck,code:1,agrees:false});
});
test('aligned original and correct table are compared line by line',t=>{
 const {run}=fixture(t,true);
 const {original,separate}=run(0);
 assert.equal(separate?.code,0);assert.equal(separate.agrees,true);
 assert.deepEqual(separate.lines,original.lines);
});
test('public board example rechecks the supplied pin order even when the original passes',()=>{
 const file=local('examples/qwiic/pair.json');
 const p=spawnSync(process.execPath,[entry,file],{encoding:'utf8',windowsHide:true});
 assert.equal(p.status,0,p.stderr);
 const {original,separate}=JSON.parse(p.stdout);
 assert.equal(original.repair.reason,'ALIGNED');assert.equal(original.moves,0);
 assert.equal(separate.code,0);assert.equal(separate.agrees,true);
 assert.deepEqual(separate.map,['1','2','3','4']);assert.deepEqual(separate.lines,original.lines);
 assert.deepEqual(separate.source,original.source);
});
test('no supplied table cannot produce independent evidence',t=>{
 const {spec,run}=fixture(t);delete spec.recheck;
 const {original,separate}=run(1);
 assert.equal(original.verification.code,0);assert.equal(original.independent,undefined);
 assert.equal(separate,null);
});
test('invalid assembly input fails before writing a partial report',t=>{
 const {spec,run}=fixture(t,true);
 for(const invalid of [false,null,'2134',[],['2','1','3',null],['2','1','3','4,5']]){
   spec.recheck=invalid;
   assert.match(run(2),/独立/);
   assert.match(run(2,{cli:true}),/独立/);
 }
});
test('live child process denied by Node cannot fall back to the available offline netlist',t=>{
 const {run}=fixture(t);
 assert.match(run(2,{restricted:true,live:true}),/restricted|ERR_ACCESS_DENIED|PW_POLICY_BLOCKED/i);
});
test('denied independent process leaves no report even after a valid candidate',t=>{
 const {run}=fixture(t);
 assert.match(run(2,{restricted:true}),/restricted|ERR_ACCESS_DENIED|PW_POLICY_BLOCKED/i);
});
test('a user-supplied reference that reads EPERM is not an OS access failure',t=>{
 const {spec,run}=fixture(t);spec.a.ref='EPERM';
 const error=run(2);assert.match(error,/位号/);assert.doesNotMatch(error,/PW_PERMISSION_REQUIRED/);
});
for(const [label,change,pending] of [
 ['observation direction',s=>delete s.b.view,'viewB'],
 ['source',s=>delete s.a.source,'sourceA'],
 ['supply rating',s=>delete s.b.contracts.VCC.accept,'NO_RANGE:J1.1'],
 ['pull-up',s=>delete s.b.contracts.SCL.pull,'PULL_UNKNOWN:J1.3']
])test('missing '+label+' withholds approval despite a matching table',t=>{
 const {spec,run}=fixture(t,true);change(spec);
 const {original,separate}=run(3);
 assert.ok(original.pending.includes(pending),original.pending.join(','));
 assert.equal(original.repair.reason,'UNKNOWN');assert.equal(original.solution,null);
 assert.equal(original.verification,null);assert.equal(separate,null);
});
test('known conflict plus missing supply rating retains both findings without moving terminals',t=>{
 const {spec,run}=fixture(t);delete spec.b.contracts.VCC.accept;
 const {original,separate}=run(1);
 assert.ok(original.pending.includes('NO_RANGE:J1.1'));assert.equal(original.repair.reason,'UNKNOWN');
 assert.equal(original.solution,null);assert.equal(separate,null);
});
test('excess voltage cannot be repaired by a matching pin order',t=>{
 const {spec,run}=fixture(t,true);spec.a.contracts['3V3'].drive=[4.9,5.1];
 const {original,separate}=run(1);
 assert.equal(original.lines[1].reason,'VOLTAGE');assert.equal(original.impossible,true);
 assert.equal(original.repair.reason,'INCOMPATIBLE');assert.equal(original.solution,null);
 assert.equal(original.verification,null);assert.equal(separate,null);
});
