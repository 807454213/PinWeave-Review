import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {mkdtempSync,copyFileSync,rmSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {json} from './sources.mjs';
import {verifyReport} from './report/index.mjs';
import {digest} from './capture.mjs';

const root=resolve('examples/lock18'),name='接线记录.json';
const trace=json('evidence/codex-lock.json');
const key='.agents/skills/pinweave-check/scripts/review.mjs';
function input(t){
 const dir=mkdtempSync(join(tmpdir(),'pw-fixed-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 for(const f of ['host.json','drive.json',name]){
   copyFileSync(join(root,f),join(dir,f));
   assert.equal(digest(readFileSync(join(dir,f))),trace.observed.inputs[f]);
 }
 return dir;
}
function call(dir,args){
 const p=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',windowsHide:true});
 assert.equal(p.status,0,p.stderr);
 return JSON.parse(p.stdout);
}
test('18-pin Skill replay keeps a zero original status separate from locked-table failure',t=>{
 const dir=input(t),out=join(dir,'验线报告');
 call(dir,[resolve('link-skill.mjs'),dir]);
 const summary=call(dir,[key,name,'--out','验线报告']);
 assert.deepEqual(summary.filesSha256,trace.observed.filesSha256);
 assert.deepEqual(verifyReport(out),{consistent:true,filesSha256:trace.observed.filesSha256});
 assert.deepEqual(readdirSync(out).sort(),['assembly.csv','index.html','input.csv','result.json']);
 const {original:r,separate:s}=json(join(out,'result.json'));
 assert.deepEqual({original:r.code,originalMatches:r.lines.filter(l=>!l.code).length,moves:r.moves,
   candidate:r.solution,separate:s.code,agrees:s.agrees,lockViolations:s.lockViolations},trace.expected);
 assert.equal(r.code,0);assert.equal(r.moves,0);assert.equal(s.code,1);
 assert.equal(s.lines.length,18);assert.equal(s.agrees,false);
 assert.ok(s.lines.every(l=>(l.pairReason??l.reason)==='OK'));
 assert.deepEqual(s.lockViolations,[{wire:'K17',expected:'B01',actual:'B1'}]);
 assert.deepEqual(summary.separate.differences,[
   {wire:'K17',expected:'B01',actual:'B1',reason:'LOCK_VIOLATION'},
   {wire:'K28',expected:'B1',actual:'B01',reason:'OK'}
 ]);
 for(const [f,sha] of Object.entries(trace.observed.inputs))assert.equal(digest(readFileSync(join(dir,f))),sha);
});
test('18-pin countercheck: applying the specified B01 and B1 references to a copy of the table resolves both differences',t=>{
 const dir=input(t),spec=json(join(dir,name));
 const pinFor={K17:'B01',K28:'B1'};
 for(const [i,w] of spec.wires.entries())if(Object.hasOwn(pinFor,w.id))spec.recheck[i]=pinFor[w.id];
 writeFileSync(join(dir,'countercheck.json'),JSON.stringify(spec),{flag:'wx'});
 const {original:r,separate:s}=call(dir,[resolve(key),'countercheck.json']);
 assert.equal(r.code,0);assert.equal(s.code,0);assert.equal(s.agrees,true);
 assert.deepEqual(s.lines,r.lines);
 const fixed=s.lines.find(l=>l.wire==='K17');
 assert.ok(fixed.locked);assert.equal(fixed.b.pin,'B01');
 assert.equal(digest(readFileSync(join(dir,name))),trace.observed.inputs[name]);
});
