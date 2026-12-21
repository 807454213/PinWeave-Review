import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {dirname,resolve,basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import * as core from './judge.mjs';
import {external,sample} from './sources.mjs';

const local=f=>fileURLToPath(new URL(f,import.meta.url));
const skill=local('.agents/skills/pinweave-check/scripts/review.mjs');
const uart=local('examples/uart.json');
function workspace(t){
 const work=mkdtempSync(join(tmpdir(),'pinweave report '));
 t.after(()=>{if(dirname(work)===resolve(tmpdir())&&basename(work).startsWith('pinweave report '))rmSync(work,{recursive:true})});
 const spec=JSON.parse(readFileSync(uart,'utf8'));
 for(const side of ['a','b','before'])for(const key of ['project','netlist'])spec[side][key]=resolve(dirname(uart),spec[side][key]);
 const file=join(work,'输入 清单.json');
 return {work,spec,file,run(expected,folder='报告',args=['check',file],fromSkill=false){
   writeFileSync(file,JSON.stringify(spec));
   const dest=join(work,folder);
   const p=spawnSync(process.execPath,[fromSkill?skill:local('run.mjs'),...args,'--out',dest],{cwd:work,encoding:'utf8',windowsHide:true});
   assert.equal(p.status,expected,p.stderr);
   if(expected===2){
     assert.equal(p.stdout,'');return p.stderr;
   }
   const data=JSON.parse(readFileSync(join(dest,'result.json'),'utf8'));
   const html=readFileSync(join(dest,'index.html'),'utf8');
   const embedded=html.match(/<script type="application\/json" id="record">([\s\S]*?)<\/script>/);
   assert.ok(embedded);
   assert.deepEqual(JSON.parse(embedded[1]),data);
   const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
   const hash=createHash('sha256').update(js).digest('base64');
   assert.ok(html.includes("script-src 'sha256-"+hash+"'"));
   assert.doesNotMatch(html,/<script\s+src=|<link\s|<iframe\s|<img\s/i);
   assert.doesNotThrow(()=>new Function(js));
   const stdout=JSON.parse(p.stdout);
   if(fromSkill){
     assert.equal(stdout.html,join(dest,'index.html'));assert.equal(stdout.code,data.original.code);
     for(const name of readdirSync(dest))assert.equal(stdout.filesSha256[name],createHash('sha256').update(readFileSync(join(dest,name))).digest('hex'));
   }
   else assert.deepEqual(stdout,data);
   return {data,html,dest,files:readdirSync(dest).sort()};
 }};
}

test('read-only report inspection identifies edited HTML, missing CSV and unrequested files together',t=>{
 const {run}=workspace(t),{dest}=run(1);
 const check=(exit,...args)=>{
   const p=spawnSync(process.execPath,[local('run.mjs'),'verify-report',dest,...args],{encoding:'utf8',windowsHide:true});
   assert.equal(p.status,exit,p.stderr);
   if(exit===0)return JSON.parse(p.stdout);
   assert.equal(p.stdout,'');return p.stderr;
 };
 const proof=check(0);
 assert.equal(proof.consistent,true);assert.equal(Object.keys(proof.filesSha256).length,4);
 assert.equal(proof.filesSha256['index.html'],createHash('sha256').update(readFileSync(join(dest,'index.html'))).digest('hex'));
 const other=join(dest,'不应创建');check(2,'--out',other);assert.ok(!existsSync(other));
 writeFileSync(join(dest,'index.html'),'edited');
 writeFileSync(join(dest,'装配表核对.json'),'extra');
 rmSync(join(dest,'candidate.csv'));
 const err=check(2);
 for(const name of ['index.html','candidate.csv','装配表核对.json'])assert.ok(err.includes(name));
 assert.equal(readFileSync(join(dest,'index.html'),'utf8'),'edited');
 assert.equal(readFileSync(join(dest,'装配表核对.json'),'utf8'),'extra');
 assert.ok(!existsSync(join(dest,'candidate.csv')));
});
test('read-only inspection accepts a verified Skill report but rejects malformed inputs or non-report records',t=>{
 const {run,file,work}=workspace(t),{dest}=run(1,'五份',[file],true);
 const check=(dir,exit)=>{
   const p=spawnSync(process.execPath,[local('run.mjs'),'verify-report',dir],{encoding:'utf8',windowsHide:true});
   assert.equal(p.status,exit,p.stderr);
   if(exit===0)return JSON.parse(p.stdout);
   assert.equal(p.stdout,'');assert.ok(p.stderr.trim());
 };
 assert.equal(Object.keys(check(dest,0).filesSha256).length,5);
 check(work,2);
 for(const raw of ['{}','{','{"lines":[]}','{"original":null}']){
   writeFileSync(join(dest,'result.json'),raw);check(dest,2);
 }
});
test('the offline dual-supply response can be reproduced byte for byte and extra model files are detected',t=>{
 const {work}=workspace(t),dir=join(work,'外部 目录'),out=join(dir,'验线报告');
 const evidence=JSON.parse(readFileSync(local('evidence/codex-dual.json'),'utf8'));
 const trial=local('qa/dual-trial.mjs');
 const call=(cmd,status,cwd=work)=>{
   const p=spawnSync(process.execPath,cmd,{cwd,encoding:'utf8',windowsHide:true});
   assert.equal(p.status,status,p.stderr);
   if(status!==2)return JSON.parse(p.stdout);
   return p.stderr;
 };
 const init=call([trial,'prepare',dir],0);
 assert.deepEqual(init.inputs,evidence.observed.inputs);assert.ok(!existsSync(out));
 assert.equal(init.entryLinked,true);
 const summary=call(['.agents/skills/pinweave-check/scripts/review.mjs','接线记录.json','--out','验线报告'],1,dir);
 assert.deepEqual(summary.filesSha256,evidence.observed.filesSha256);
 assert.equal(summary.recheckSkipped.reason,'SHARED_NET');
 const proof=call([trial,'check',dir],0);
 for(const [k,v] of Object.entries(evidence.expected))assert.deepEqual(proof[k],v);
 assert.deepEqual(proof.filesSha256,evidence.observed.filesSha256);
 writeFileSync(join(out,'额外模拟.json'),'{}',{flag:'wx'});
 assert.match(call([trial,'check',dir],2),/额外模拟/);
 assert.match(call([local('run.mjs'),'verify-report',out],2),/额外模拟/);
});
test('external six-pin report is a standalone snapshot and never replaces a previous report',t=>{
 const {run}=workspace(t);
 const {data,files,html,dest}=run(1);
 assert.deepEqual(files,['candidate.csv','index.html','input.csv','result.json']);
 assert.deepEqual(data.changed,['3','4']);assert.equal(data.moves,2);
 assert.deepEqual(data.lines.filter(l=>l.code).map(l=>l.wire),['W03','W04']);
 assert.equal(data.independent.agrees,true);assert.equal(data.separate,undefined);
 assert.match(run(2),/EEXIST|已存在/);
 assert.equal(readFileSync(join(dest,'index.html'),'utf8'),html);
});
test('Skill report captures separate-process evidence and surfaces a wrong assembly table',t=>{
 const {run,spec,file}=workspace(t);
 const right=run(1,'对照',[file],true);
 assert.equal(right.data.separate.code,0);assert.equal(right.data.separate.agrees,true);
 assert.deepEqual(right.data.separate.lines,right.data.original.verification.lines);
 assert.ok(right.files.includes('assembly.csv'));
 spec.wires.forEach((w,i)=>{w.b=spec.recheck[i]});
 spec.recheck=['1','2','3','4','5','6'];
 const wrong=run(0,'错表',[file],true);
 assert.equal(wrong.data.separate.agrees,false);
 assert.equal(wrong.data.separate.code,1);
 assert.equal(wrong.data.original.solution,null);
 assert.ok(!wrong.files.includes('candidate.csv'));
 const a=run(0,'普通').data;
 assert.equal(a.independent.agrees,false);
 assert.deepEqual(a.tableDetail.lines,wrong.data.separate.lines);
});
test('untrusted labels remain literal data in offline HTML, CSV and JSON',t=>{
 const {spec,run}=workspace(t);
 const malicious='</script><img src=x onerror="bad()"> & $& \u2028';
 spec.id=malicious;spec.a.source=malicious;
 spec.wires[0].id='=2+5,"x"\n';
 const {data,html,dest}=run(1);
 assert.ok(!html.includes('<img src=x'));
 assert.equal(data.id,malicious);
 assert.ok(readFileSync(join(dest,'input.csv'),'utf8').includes("\"'=2+5,\"\"x\"\"\n\""));
});
test('draft, missing view, duplicate, voltage and no-table results never invent a verified route',t=>{
 const {spec,run}=workspace(t);
 assert.equal(run(1,'过压',['V6']).data.repair.reason,'INCOMPATIBLE');
 assert.equal(run(3,'资料',['R2']).data.repair.reason,'UNKNOWN');
 delete spec.recheck;
 const noTable=run(1,'缺表');assert.equal(noTable.data.independent,undefined);
 assert.ok(!noTable.files.includes('assembly.csv'));
 spec.wires[1].b=spec.wires[0].b;
 const dup=run(1,'重占');
 assert.equal(dup.data.repair.reason,'DUPLICATE');assert.ok(!dup.files.includes('candidate.csv'));
 delete spec.a.view;
 const view=run(3,'视角');assert.equal(view.data.blocked,true);assert.equal(view.data.lines.length,0);
 delete spec.wires;
 const draft=run(3,'草案');assert.equal(draft.data.draft.length,6);assert.equal(draft.data.lines.length,0);
 assert.deepEqual(draft.files,['index.html','result.json']);
});
test('invalid inputs and failed live capture publish no report directory',t=>{
 const {work,file,run}=workspace(t);
 assert.match(run(2,'错误',['check',file,'--ref-b','J999']),/位号/);
 assert.match(run(2,'采集',[file,'--live','--eda',join(work,'missing-eda.exe')],true),/EDA/);
 for(const out of ['错误','采集'])assert.equal(existsSync(join(work,out)),false);
});
test('trial rewiring reuses the same rule verdicts, respects locks and never mutates the source',async()=>{
 const record=await external(uart,{}),copy=structuredClone(record);
 for(const route of [record.map,record.solution,['1','2','4','3','6','5']]){
  const trial=core.replayTerminals(record,route);
  const actual=await external(uart,{wire:route.join(',')});
  assert.deepEqual(trial.lines,actual.lines);
  assert.equal(trial.code,actual.code);
 }
 assert.deepEqual(record,copy);
 assert.throws(()=>core.replayTerminals(record,['1','1','3','4','5','6']),/一一/);
 assert.throws(()=>core.replayTerminals(record,['2','1']),/一一/);
 record.lines[2].locked=true;
 assert.throws(()=>core.replayTerminals(record,record.solution),/锁定/);
 for(const key of ['R2','V6']){
   const r=await sample(key,{});
   assert.throws(()=>core.replayTerminals(r,r.map),/试接/);
 }
});
test('the Atlas16 offline projection preserves all five moves and 16 independent results',t=>{
 const {run}=workspace(t);
 const f=local('examples/atlas16/接线记录.json');
 const {data:{original:r,separate:s}}=run(1,'十六针',[f],true);
 assert.equal(r.moves,5);assert.equal(r.lines.length,16);
 assert.deepEqual(r.lines.flatMap((l,i)=>l.code?[[l.wire,l.a.pin,l.b.pin,r.solution[i]]]:[]),[
  ['青灰-35','3','15','1'],['白紫-37','5','8','6'],['灰黄-42','10','11','8'],
  ['棕绿-44','12','1','11'],['银灰-48','16','6','15']
 ]);
 assert.equal(s.code,0);assert.equal(s.agrees,true);assert.equal(s.lines.length,16);
 assert.ok(s.lines.every(l=>l.code===0));
 assert.deepEqual(core.replayTerminals(r,r.solution).lines,s.lines);
});
test('offline replay reproduces all five files and refuses an existing output',t=>{
 const {work}=workspace(t),out=join(work,'原始记录');
 const replay=()=>spawnSync(process.execPath,[local('qa/replay.mjs'),out],{cwd:work,encoding:'utf8',windowsHide:true});
 const done=replay();
 assert.equal(done.status,0,done.stderr);
 assert.equal(JSON.parse(done.stdout).matchedFiles,5);
 assert.equal(JSON.parse(done.stdout).liveRun,false);
 const actual=readFileSync(join(out,'result.json'));
 assert.deepEqual(actual,readFileSync(local('evidence/uart-live.json')));
 assert.equal(replay().status,2);
 assert.deepEqual(readFileSync(join(out,'result.json')),actual);
});
test('trial setup has no cached netlist or answer and detects changed input',t=>{
 const {work}=workspace(t),out=join(work,'试用工程');
 const invoke=mode=>spawnSync(process.execPath,[local('qa/uart-trial.mjs'),mode,out],{cwd:work,encoding:'utf8',windowsHide:true});
 const done=invoke('prepare');assert.equal(done.status,0,done.stderr);
 assert.deepEqual(readdirSync(out).sort(),['.agents','eda','接线记录.json'].sort());
 const file=join(out,'接线记录.json'),spec=JSON.parse(readFileSync(file,'utf8'));
 for(const side of ['a','b','before']){
   assert.equal(spec[side].netlist,undefined);
   assert.ok(existsSync(join(out,spec[side].project)));
 }
 assert.equal(JSON.parse(done.stdout).manifestSha256,JSON.parse(readFileSync(local('evidence/uart-live.json'),'utf8')).original.manifestSha256);
 assert.equal(invoke('prepare').status,2);
 assert.equal(invoke('check').status,2);
 // Only place the archived report here to exercise the file validator.
 // This is not an automatic selection or live acquisition test.
 const replay=spawnSync(process.execPath,[local('qa/replay.mjs'),join(out,'验线报告')],{cwd:work,encoding:'utf8',windowsHide:true});
 assert.equal(replay.status,0,replay.stderr);
 const valid=invoke('check');assert.equal(valid.status,0,valid.stderr);
 writeFileSync(file,JSON.stringify({...spec,id:'changed'}));
 const invalid=invoke('check');
 assert.equal(invalid.status,2);assert.match(invalid.stderr,/接线记录有变化/);
});
