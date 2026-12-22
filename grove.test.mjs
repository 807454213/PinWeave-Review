import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {external,json} from './sources.mjs';
import {digest} from './capture.mjs';
import {boardPads,project} from './examples/eagle.mjs';

const file='examples/grove/pair.json';
const board=json('examples/grove/board-map.json');
const pins=board.pins.map(p=>p.b);
const specimen=json(file);
const dirFor=t=>{
 const dir=mkdtempSync(join(tmpdir(),'pw-grove-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 return dir;
};
test('QT Py to Grove: independent PCB pad pairs agree with a unique four-terminal correction',async()=>{
 const r=await external(file,{});
 assert.equal(r.code,1);assert.equal(r.moves,4);assert.equal(r.repair.reason,'VERIFIED');
 assert.deepEqual(r.lines.map(l=>l.reason),Array(4).fill('SIGNAL'));
 assert.deepEqual(board.pins.map(p=>[p.a,p.b]),[['1','4'],['2','3'],['3','2'],['4','1']]);
 assert.equal(board.a.checkedPads+board.b.checkedPads,20);
 assert.deepEqual(r.solution,pins);assert.deepEqual(specimen.recheck,pins);
 assert.deepEqual(r.independent,{code:0,agrees:true,map:pins});
 assert.equal(r.verification.code,0);
 for(const [i,l] of r.verification.lines.entries()){
   assert.equal(l.code,0);
   for(const side of ['a','b']){
     const port=board[side],p=port.port.find(p=>p.pad===board.pins[i][side]);
     assert.equal(l[side].ref,port.ref);assert.equal(l[side].pin,p.pad);
     assert.equal(l[side].net,p.net);assert.deepEqual(l[side].absent,[]);
     assert.ok(l[side].via.length&&l[side].via.every(endpoint=>l[side].peers.includes(endpoint)));
   }
 }
 assert.equal(r.source.a.sha256,digest(readFileSync('examples/qwiic/qt.json')));
 assert.equal(r.source.b.sha256,digest(readFileSync('examples/grove/sht31.json')));
});
test('Grove correction survives a fresh CLI process, while partial fixes isolate supply and signal errors',()=>{
 const skill=spawnSync(process.execPath,['.agents/skills/pinweave-check/scripts/review.mjs',file],{encoding:'utf8',windowsHide:true});
 assert.equal(skill.status,1,skill.stderr);
 const {original,separate}=JSON.parse(skill.stdout);
 assert.equal(separate.code,0);assert.equal(separate.agrees,true);
 assert.deepEqual(separate.lines,original.verification.lines);
 assert.deepEqual(separate.map,pins);assert.deepEqual(separate.source,original.source);
 for(const [wire,codes] of [['4,3,1,2',['OK','OK','SIGNAL','SIGNAL']],['3,4,2,1',['POWER_GND','POWER_GND','OK','OK']]]){
   const p=spawnSync(process.execPath,['run.mjs','check',file,'--wire',wire],{encoding:'utf8',windowsHide:true});
   assert.equal(p.status,1,p.stderr);
   const r=JSON.parse(p.stdout);
   assert.deepEqual(r.lines.map(l=>l.reason),codes);assert.equal(r.moves,2);
   assert.deepEqual(r.solution,pins);
 }
});
test('the correct Grove pin numbers cannot compensate for missing pull-up or wrong resistor evidence',async t=>{
 const dir=dirFor(t),spec=structuredClone(specimen);
 spec.a.netlist='qt.json';spec.b.netlist='sht31.json';
 const boardB=json('examples/grove/sht31.json');
 const save=(name,data)=>writeFileSync(join(dir,name),JSON.stringify(data),{flag:'wx'});
 save('qt.json',json('examples/qwiic/qt.json'));
 boardB.components.R3.pinInfoMap['1'].net='isolated';
 save('sht31.json',boardB);save('missing.json',spec);
 const r=await external(join(dir,'missing.json'),{wire:pins.join(',')});
 assert.equal(r.code,3);assert.equal(r.solution,null);
 assert.ok(r.pending.includes('NO_EVIDENCE:R3.1'));
 assert.deepEqual(r.lines[3].b.absent,['R3.1']);assert.equal(r.independent,undefined);
 delete spec.b.contracts.SDA.pull;
 spec.b.netlist='normal.json';save('normal.json',json('examples/grove/sht31.json'));save('unknown.json',spec);
 const unknown=await external(join(dir,'unknown.json'),{wire:pins.join(',')});
 assert.equal(unknown.code,3);assert.ok(unknown.pending.includes('PULL_UNKNOWN:J1.2'));
 assert.equal(unknown.recheckSkipped.reason,'UNKNOWN');
});
test('example readers reject a non-pinned board or schematic before projecting any nets',()=>{
 const buf=Buffer.from('<board/>');
 assert.throws(()=>boardPads(buf,board.b.sha256),/Unrecognized source/);
 assert.throws(()=>project(buf,{hash:json('examples/grove/sht31.json').origin.sha256}),/Unrecognized source/);
});
test('the Grove project Skill can replay the recorded inputs and five outputs without a model',t=>{
 const project=join(dirFor(t),'温湿度 板');
 const trial=fileURLToPath(new URL('./qa/grove-trial.mjs',import.meta.url));
 const invoke=(args,status,cwd=process.cwd())=>{
   const p=spawnSync(process.execPath,args,{cwd,windowsHide:true,encoding:'utf8'});
   assert.equal(p.status,status,p.stderr);
   if(status!==2)return JSON.parse(p.stdout);
   assert.equal(p.stdout,'');return p.stderr;
 };
 const proof=json('evidence/codex-grove.json');
 const setup=invoke([trial,'prepare',project],0);
 assert.deepEqual(setup.inputs,proof.observed.inputs);
 assert.equal(setup.entryLinked,true);
 const summary=invoke(['.agents/skills/pinweave-check/scripts/review.mjs','接线记录.json','--out','验线报告'],1,project);
 assert.deepEqual(summary.filesSha256,proof.observed.filesSha256);
 const checked=invoke([trial,'check',project],0);
 for(const [k,v] of Object.entries(proof.expected))assert.deepEqual(checked[k],v,k);
 assert.deepEqual(checked.filesSha256,summary.filesSha256);
 const report=join(project,'验线报告','assembly.csv'),bytes=readFileSync(report);
 writeFileSync(report,Buffer.concat([bytes,Buffer.from(' ')]));
 assert.match(invoke([trial,'check',project],2),/assembly\.csv/);
});
