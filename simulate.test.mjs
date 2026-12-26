import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {sweep,markdown} from './simulate.mjs';
import {external} from './sources.mjs';

const local=s=>fileURLToPath(new URL(s,import.meta.url));
const spi=local('examples/spi8/pair.json'),uart=local('examples/uart.json');
const lock=local('examples/lock18/接线记录.json');
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'pinweave 外部 '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const cli=(cwd,...args)=>spawnSync(process.execPath,[local('simulate.mjs'),...args],{cwd,encoding:'utf8',windowsHide:true});
const json=path=>JSON.parse(readFileSync(path,'utf8'));
function fixture(dir,edit){
  const spec=json(spi);
  for(const p of [spec.a,spec.b])copyFileSync(local('examples/spi8/'+p.netlist),join(dir,p.netlist));
  edit(spec);
  const file=join(dir,'外部线表.json');
  writeFileSync(file,JSON.stringify(spec));
  return file;
}

test('SPI8 uses pin strings and distinct clock and select signals, with independent pin table',async()=>{
  const r=await external(spi,{live:false});
  assert.equal(r.code,1);
  assert.deepEqual(r.lines.filter(l=>l.code!==0).map(l=>[l.wire,l.a.pin,l.b.pin,l.reason]),
    [['clock','B04','L3','SIGNAL'],['select','B1','L8','SIGNAL']]);
  assert.deepEqual(r.solution,['K7','K2','L8','L3','M05','M5','N1','U2']);
  assert.equal(r.independent.agrees,true);
});

test('a failed original is not silently repaired and used as truth',async()=>{
  const r=await sweep(spi);
  assert.equal(r.code,1);assert.equal(r.inputReason,'VERIFIED');assert.equal(r.executed,0);
  assert.equal(r.cases,undefined);
});

test('all 92 changes are distinct and the two equivalent returns are reported as a blind spot',async()=>{
  const r=await sweep(spi,{recheck:true});
  assert.equal(r.executed,92);assert.equal(r.exhaustive,true);
  assert.equal(new Set(r.cases.map(c=>JSON.stringify(c.changes))).size,92);
  assert.deepEqual(r.reasons,{OPEN:8,DUPLICATE:56,SHARED_NET:2,VERIFIED:25,ALIGNED:1});
  assert.deepEqual(r.attention[0].changes,[{wire:'shield',from:'K7',to:'U2'},{wire:'logic-return',from:'U2',to:'K7'}]);
  assert.equal(r.attention[0].restored,false);
  assert.match(markdown(r),/声明仍相符/);
  assert.match(markdown(r),/HOST_RET/);
  assert.match(markdown(r),/logic-return/);
});

test('all directed duplicate injections leave one pin free and flag both involved wires',async()=>{
  const r=await sweep(uart,{wire:'1,2,4,3,5,6'});
  const dup=r.cases.filter(x=>x.kind==='duplicate');
  assert.equal(dup.length,30);assert.equal(r.executed,51);
  for(const item of dup){
    assert.equal(item.changes.length,1);
    assert.equal(item.findings.filter(f=>f.reason==='DUPLICATE').length,2);
    assert.equal(item.restored,false);
  }
  assert.equal(r.groups.open.conflict,6);
  assert.equal(r.groups.swap.restored,15);
});

test('manual baseline and confirmed independent baseline give identical injections',async()=>{
  const truth=await sweep(uart,{recheck:true});
  assert.deepEqual((await sweep(uart,{wire:'1,2,4,3,5,6'})).cases,truth.cases);
  assert.equal((await sweep(uart,{wire:'1,2,-,3,5,6'})).executed,0);
  await assert.rejects(sweep(uart,{wire:'1,2,4,3,5,6',recheck:true}),/不能并用/);
});

test('locked return is never moved by a suggested repair, and an inconsistent recheck is rejected',async()=>{
  const r=await sweep(lock);
  assert.equal(r.independent.agrees,false);
  assert.equal(r.reasons.LOCK_VIOLATION,17);
  assert.equal(r.reasons.SHARED_NET,1);
  assert.equal(r.cases.filter(c=>c.locked?.length&&c.restored).length,0);
  const blocked=await sweep(lock,{recheck:true});
  assert.equal(blocked.code,1);assert.equal(blocked.executed,0);
  assert.match(markdown(r),/装配表与所选基准不符/);
});

test('omitted evidence, absent table, and failed multi-net input cannot produce passing simulation',async t=>{
  const dir=temp(t);
  const file=fixture(dir,s=>{s.b.view=null});
  const r=await sweep(file);
  assert.equal(r.code,3);assert.equal(r.executed,0);assert.ok(r.pending.includes('viewB'));
  fixture(dir,s=>{s.wires.forEach((w,i)=>w.b=s.recheck[i]);delete s.recheck});
  assert.equal((await sweep(file,{recheck:true})).code,3);
  const shared=await sweep(local('examples/dual-feed/pair.json'));
  assert.equal(shared.inputReason,'SHARED_NET');assert.equal(shared.executed,0);
});

test('a two-wire fault may expose a new missing pull-up or parallel pull-ups, never count this as a conflict', async t=>{
  const dir=temp(t);
  const file=fixture(dir,s=>{
    for(const [port,clock,select,first] of [[s.a,'SPI2_CK','NCS',true],[s.b,'CLK_IN','SELECT_N',false]]){
      for(const [net,pull] of [[clock,first],[select,!first]]){
        Object.assign(port.contracts[net],{role:'bus',signal:'bus',accept:[3,3.6],pull:pull?[3,3.6]:false});
      }
    }
    s.wires.forEach((w,i)=>w.b=s.recheck[i]);
  });
  const r=await sweep(file);
  assert.equal(r.summary.pending,1);
  const item=r.attention.find(x=>x.code===3);
  assert.deepEqual(item.pending.sort(),['MULTI_PULLUP','NO_PULLUP']);
  assert.equal(item.restored,false);
});

test('deterministic sampling never implies exhaustive coverage and spreads cases across the harness',async()=>{
  const x=await sweep(lock,{limit:4}),y=await sweep(lock,{limit:4});
  assert.equal(x.exhaustive,false);assert.equal(x.executed,12);assert.equal(x.possible,477);
  assert.deepEqual(x,y);
  assert.equal(new Set(x.cases.map(c=>JSON.stringify(c.changes))).size,12);
  assert.ok(x.cases.some(c=>c.changes[0].wire===x.pins[15].wire));
  for(const limit of [0,-2,1.1,100001])await assert.rejects(sweep(lock,{limit}),/limit/);
});

test('external directory with Unicode paths, untrusted labels, immutable inputs and new outputs only',t=>{
  const dir=temp(t);
  const file=fixture(dir,s=>{s.id='<svg>|[x](url)';s.wires[0].id='|a\nb|';s.wires.forEach((w,i)=>w.b=s.recheck[i])});
  const paths=[file,join(dir,'sensor.json'),join(dir,'controller.json')];
  const before=paths.map(p=>readFileSync(p,'utf8'));
  const out=join(dir,'报告 1');
  const p=cli(dir,'外部线表.json','--out',out);
  assert.equal(p.status,0,p.stderr);
  const raw=json(join(out,'simulation.json')),note=readFileSync(join(out,'summary.md'),'utf8');
  assert.equal(JSON.parse(p.stdout).executed,92);assert.equal(raw.cases.length,92);
  assert.ok(!note.includes('<svg>')&&!note.includes('|a\nb|'));
  assert.equal(cli(dir,file,'--out',out).status,2);
  assert.equal(readFileSync(join(out,'summary.md'),'utf8'),note);
  assert.deepEqual(paths.map(p=>readFileSync(p,'utf8')),before);
});

test('offline CLI has explicit 0/1/2/3 status and rejects live or unsupported switches',t=>{
  const dir=temp(t),file=fixture(dir,s=>{s.a.source=null;s.wires.forEach((w,i)=>w.b=s.recheck[i])});
  assert.equal(cli(dir,spi,'--recheck','--limit','2').status,0);
  assert.equal(cli(dir,spi,'--out','should-not-exist').status,1);
  assert.equal(existsSync(join(dir,'should-not-exist')),false);
  assert.equal(cli(dir,file).status,3);
  for(const flags of [['--live'],['--limit','1.2'],['--bad'],['--recheck','--wire','K7']])
    assert.equal(cli(dir,spi,...flags).status,2);
  assert.equal(cli(dir,'does-not-exist.json').status,2);
});
