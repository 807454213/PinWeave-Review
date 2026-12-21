import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {parseNet,evaluatePair,replayTerminals} from './judge.mjs';
import {external} from './sources.mjs';

const local=p=>fileURLToPath(new URL(p,import.meta.url));
const drive=(lo=3.1,hi=3.4)=>({role:'supply',signal:'v',drive:[lo,hi]});
const load=()=>({role:'load',signal:'v',accept:[3,5.5]});
const output=()=>({role:'out',signal:'sync',drive:[3.2,3.4]});
const input=()=>({role:'in',signal:'sync',accept:[3,3.6]});
const bus=pull=>({role:'bus',signal:'bus',accept:[3,3.6],pull});
function port(nets,contracts){
  function part(ref){return {props:{Designator:ref},pinInfoMap:nets.map((net,i)=>({number:'P'+i,net}))}}
  return {ref:'X',source:'fixture',view:'keyed',contracts,
    sheet:parseNet({components:{x:part('X'),y:part('U')}})};
}
const line=(a,b,ix)=>({a,b,wires:ix.map((v,i)=>({id:'L'+i,a:'P'+i,b:'P'+v}))});
const pair=(a,b)=>line(a,b,[0,1]);
const wide=()=>port(['VIN','VIN'],{VIN:load()});
const sources=()=>port(['REG','VUSB'],{REG:drive(),VUSB:drive(4.75,5.25)});

test('different rails shorted through two distinct receiver pins cannot pass the CLI or Skill',async()=>{
  const file=local('examples/dual-feed/pair.json');
  const r=await external(file,{});
  assert.equal(r.code,1);assert.equal(r.repair.reason,'SHARED_NET');
  assert.equal(r.recheckSkipped.reason,'SHARED_NET');
  assert.match(r.recheckSkipped.message,/未执行/);
  assert.equal(r.independent,undefined);assert.equal(r.solution,null);assert.equal(r.impossible,false);
  assert.deepEqual(r.lines.map(l=>l.reason),['OK','RAIL_CONFLICT','RAIL_CONFLICT']);
  assert.deepEqual(r.sharedNets[0].wires,['orange','red']);
  assert.deepEqual(r.sharedNets[0].nets.map(n=>[n.side,n.net,n.pins]),[
    ['A','LDO_OUT',['P9.2']],['B','VIN',['CN4.2','CN4.3']],['A','USB_OUT',['P9.3']]
  ]);
  assert.ok(r.lines.slice(1).every(l=>l.pairReason==='OK'));
  for(const [entry,args] of [['run.mjs',['check',file]],['.agents/skills/pinweave-check/scripts/review.mjs',[file]]]){
    const proc=spawnSync(process.execPath,[local(entry),...args],{encoding:'utf8',windowsHide:true});
    assert.equal(proc.status,1,proc.stderr);
    const data=JSON.parse(proc.stdout);assert.deepEqual((data.original??data).sharedNets,r.sharedNets);
    if(data.original)assert.equal(data.separate,null);
  }
});
test('source keys use side and network, irrespective of ref, labels and endpoint order',()=>{
  const a=port(['VIN','VIN'],{VIN:load()});
  const b=port(['VIN','A:VIN'],{VIN:drive(), 'A:VIN':drive(4.9,5.1)});
  const r=evaluatePair(pair(a,b));
  assert.equal(r.code,1);assert.equal(r.sharedNets[0].reason,'RAIL_CONFLICT');
  assert.equal(r.sharedNets[0].nets.length,3);
  const ok=evaluatePair(pair(a,port(['V','V'],{V:drive()})));
  assert.equal(ok.code,0);assert.equal(ok.sharedNets,undefined);
  const separate=evaluatePair(pair(port(['b','a'],{a:drive(),b:drive()}),port(['a','b'],{a:load(),b:load()})));
  assert.equal(separate.code,0);
});
test('overlapping supplies, combined outputs and shared pull-ups need independent review',()=>{
  const runs=[
    [port(['a','b'],{a:drive(),b:drive(3.4,3.6)}),wide(),'SHARED_DRIVERS'],
    [port(['a','b'],{a:output(),b:output()}),port(['r','r'],{r:input()}),'SHARED_DRIVERS'],
    [port(['a','b'],{a:bus([3.1,3.4]),b:bus([3.1,3.4])}),port(['r','r'],{r:bus(false)}),'SHARED_PULLUPS']
  ];
  for(const [a,b,reason] of runs){
    const r=evaluatePair(pair(a,b));
    assert.equal(r.code,3);assert.deepEqual(r.pending,[reason]);
    assert.ok(r.lines.every(l=>l.reason===reason&&l.code===3));assert.equal(r.solution,null);
  }
});
test('a transitive conflict is also caught in a manual trial, without mutating the original',()=>{
  const a=port(['R','R','Q','G'],{R:drive(),Q:drive(4.9,5.2),G:{role:'ground',signal:'0'}});
  const b=port(['L','L','Y','G'],{L:load(),Y:load(),G:{role:'ground',signal:'0'}});
  const baseline=evaluatePair(line(a,b,[0,1,2,3])),copy=structuredClone(baseline);
  assert.equal(baseline.code,0);
  const trial=replayTerminals(baseline,['P0','P2','P1','P3']);
  assert.equal(trial.code,1);assert.deepEqual(trial.sharedNets[0].wires,['L0','L1','L2']);
  assert.deepEqual(trial.lines,evaluatePair(line(a,b,[0,2,1,3])).lines);
  assert.equal(trial.lines[3].reason,'OK');assert.deepEqual(baseline,copy);
});
test('a pairwise optimum is withheld when the new complete circuit would join two supplies',()=>{
  const a=port(['P','Q','I'],{P:drive(),Q:drive(4.9,5.2),I:input()});
  const b=port(['R','R','O'],{R:load(),O:output()});
  const r=evaluatePair(line(a,b,[0,2,1]));
  assert.equal(r.code,1);assert.equal(r.sharedNets,undefined);
  assert.equal(r.candidateIssues[0].reason,'RAIL_CONFLICT');
  assert.equal(r.repair.reason,'UNSAFE_CANDIDATE');assert.equal(r.impossible,false);
  assert.equal(r.moves,null);assert.equal(r.solution,null);assert.equal(r.verification,null);
});
test('indirect ground path, duplicate pin, and missing ranges retain the strongest evidence',()=>{
  const a=port(['P','G'],{P:drive(),G:{role:'ground',signal:'0'}});
  const q=evaluatePair(pair(a,wide()));
  assert.equal(q.code,1);assert.equal(q.sharedNets[0].reason,'SHARED_SHORT');
  const dup=evaluatePair(line(sources(),wide(),[0,0]));
  assert.equal(dup.repair.reason,'DUPLICATE');assert.ok(dup.lines.every(l=>l.reason==='DUPLICATE'));
  const z=sources();delete z.contracts.REG.drive;
  const missing=evaluatePair(pair(z,wide()));
  assert.equal(missing.code,3);assert.ok(missing.pending.includes('NO_RANGE:X.P0'));
  assert.ok(missing.pending.includes('SHARED_DRIVERS'));assert.equal(missing.verification,null);
});
