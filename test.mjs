import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseNet} from './judge.mjs';
import {scan} from './samples.mjs';
import {load} from './load.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const db=load(),run=(id,settings={},map,source=db)=>scan(source,id,settings,map);
for(const [id,code,issue,lines] of [
 ['K7',1,'POWER_GND',[1,2]], ['M8',0,'OK',[1,2,3,4]], ['R2',3,'NO_RANGE',[2]],
 ['V4',1,'VOLTAGE',[2]], ['V6',1,'VOLTAGE',[2]], ['P6',1,'POWER_GND',[1,2]],
 ['U6',1,'DIRECTION',[3,4]], ['D6',0,'OK',[1,2,3,4,5,6]]]){
 test(id,()=>{
  const r=run(id);
  assert.equal(r.code,code);
  assert.deepEqual(r.lines.filter(l=>l.reason===issue).map(l=>l.i),lines.map(String));
  if(db.retained[id]){
    assert.deepEqual(r.solution,db.retained[id]);
    assert.equal(r.moves,2);assert.equal(r.verification.code,0);
    assert.equal(run(id,{},db.retained[id]).code,0);
  }else assert.equal(r.solution,null);
  if(id==='V4'||id==='V6')assert.equal(r.impossible,true);
  if(id==='R2')assert.equal(r.impossible,false);
 });
}
test('revision compares numerical pins and local peer continuity',()=>{
 const r=run('K7');
 assert.deepEqual(r.changed,['1','2']);assert.deepEqual(run('U6').changed,['3','4']);
 assert.deepEqual(r.lines[0].b.peers,['H2.2']);
 assert.deepEqual(r.lines[1].a.peers,['H1.2','R1.1','R2.1']);
 assert.equal(r.examined,16);assert.equal(run('U6').examined,36);
});
for(const [key,val] of [['viewA',null],['viewB',''],['sourceB',null],['pullB',null],['pullA',false],['pullB',[3,3.6]],['busB',null]]){
 test('missing or unresolved '+key+' '+String(val),()=>{
    const r=run('M8',{[key]:val});
    assert.equal(r.code,3);assert.equal(r.solution,null);assert.equal(r.impossible,false);
    if(key.startsWith('view'))assert.equal(r.lines.length,0);
 });
}
test('unknown with a known short retains evidence, no validated repair',()=>{
 for(const change of [{accept:null},{pullB:null},{sourceB:null}]){
   const r=run('K7',change);assert.equal(r.code,1);assert.ok(r.pending.length);
   assert.equal(r.solution,null);assert.equal(r.impossible,false);
 }
});
test('boundary inclusion and rechecking with corrected data',()=>{
 assert.equal(run('R2',{accept:[3.1,3.5]}).code,0);
 assert.equal(run('R2',{accept:[4.75,5.25]}).code,1);
 assert.equal(run('M8',{accept:[3.1,3.49]}).code,1);
 assert.throws(()=>run('M8',{accept:[3.8,3.3]}));
});
test('open / duplicate / wrong pin',()=>{
 for(const map of [[1,null,3,4],[1,2,2,4]]){
  const ret=run('M8',{},map);assert.equal(ret.code,1);assert.equal(ret.solution,null);
 }
 assert.throws(()=>run('M8',{},[1,2,9,4]));
 assert.throws(()=>run('M8',{refB:'J9'}));
});
test('bus swap, labels and role do not substitute for missing data',()=>{
 assert.equal(run('M8',{},[1,2,4,3]).code,1);
 const d=structuredClone(db);delete d.roles.A.SCL;assert.equal(run('M8',{},undefined,d).code,3);
});
test('net evidence must be complete and unique',()=>{
 const bad=structuredClone(db);const j=bad.sheets.Host4;
 j.J2[2].peers=[];assert.equal(run('M8',{},undefined,bad).code,3);
 assert.throws(()=>parseNet({components:{a:{props:{Designator:'A'},pinInfoMap:{a:{number:'1',net:'X'},b:{number:'1',net:'X'}}}}}));
});
test('wire evaluation is not keyed by case ID',()=>{
 const other=structuredClone(db);other.cases.ZZ=other.cases.K7;
 assert.deepEqual(run('ZZ',{},undefined,other).solution,['2','1','3','4']);
 assert.equal(run('K7',{},[2,1,3,4]).code,0);
});
test('supply and ground conflicts use actual circuit facts',()=>{
 const r=run('K7');assert.equal(r.lines[0].b.net,'VCC');assert.equal(r.lines[1].a.net,'3V3');
 assert.equal(r.lines[1].b.net,'GND');
});
test('explicit pull states must correspond to the declared topology',()=>{
 const d=structuredClone(db);d.sheets.Host4.R1[2].net='SDA';
 const v=run('M8',{},undefined,d);assert.equal(v.code,3);assert.ok(v.pending.includes('NO_EVIDENCE:R1.2'));
 assert.equal(run('M8',{pullA:false}).lines[2].reason,'NO_PULLUP');
 assert.equal(run('M8',{pullB:[3,3.3]}).lines[3].reason,'MULTI_PULLUP');
});
// A fixed input-coverage check against known targets, never used to search for a repair.
test('four-wire input coverage agrees with the frozen independent wiring',()=>{
 for(const id of ['M8','K7','V4','R2']){
   let count=0;
   const ideal=db.retained[id]||['1','2','3','4'];
   for(let i=0;i<256;i++){
     const map=[0,2,4,6].map(s=>String(1+((i>>s)&3)));
     if(new Set(map).size!==4)continue;
     count++;const r=run(id,{},map);
     if(id==='V4'){assert.equal(r.code,1);assert.equal(r.impossible,true)}
     else if(id==='R2'){assert.notEqual(r.code,0);assert.equal(r.solution,null)}
     else if(String(map)===String(ideal))assert.equal(r.code,0);
     else {assert.deepEqual(r.solution,ideal);assert.equal(r.moves,map.filter((p,i)=>p!==ideal[i]).length)}
   }
   assert.equal(count,24);
 }
});
test('CLI returns distinct statuses including malformed input',()=>{
 for(const [arg,expected] of [['K7',1],['K7 --wire 2,1,3,4',0],['R2',3],['M8 --wire 1,2,3,9',2]]){
   const proc=spawnSync(process.execPath,[fileURLToPath(new URL('run.mjs',import.meta.url)),...arg.split(' ')],{encoding:'utf8'});
   assert.equal(proc.status,expected);if(expected!==2)assert.equal(JSON.parse(proc.stdout).code,expected);
 }
});
