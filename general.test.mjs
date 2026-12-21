import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseNet, evaluatePair, minimumChange} from './judge.mjs';

function example(n){
 const pins=Array.from({length:n},(_,i)=>i===0?'01':i===1?'1':'P'+(i+5));
 const board=(side)=>{
   const nets=pins.map((pin,i)=>({number:pin,net:side+'_'+i}));
   const sheet=parseNet({components:{header:{props:{Designator:'CN7'},pinInfoMap:nets},chip:{props:{Designator:'U21'},pinInfoMap:nets}}});
   const contracts=Object.fromEntries(nets.map((p,i)=>[p.net,side==='A'?{role:'out',signal:'ch'+i,drive:[1.7,1.9]}:{role:'in',signal:'ch'+i,accept:[1.6,2]}]));
   return {sheet,ref:'CN7',view:'numbered',source:'test',contracts};
 };
 return {a:board('A'),b:board('B'),wires:pins.map((a,i)=>({id:'cable-'+i,a,b:pins[(i+1)%n]}))};
}
for(const n of [1,7,16,32,64])test('sparse alphanumeric pin ids '+n,()=>{
 const c=example(n),r=evaluatePair(c);
 assert.equal(r.code,n===1?0:1);
 if(n>1){
   assert.equal(r.moves,n);assert.equal(r.verification.code,0);
   assert.deepEqual(r.solution.map(String),c.wires.map(w=>w.a));
   assert.equal(r.lines[0].wire,'cable-0');assert.equal(r.lines[0].a.pin,'01');
   assert.equal(r.lines[1].a.pin,'1');
 }
});
test('minimum, forbidden edges, no perfect matching, equal optima',()=>{
 const x=Infinity;
 const r=minimumChange([[0,1,x],[1,x,1],[x,1,0]]);
 assert.equal(r.cost,2);assert.equal(r.tied,true);
 assert.deepEqual(minimumChange([[0,1,x],[1,x,x],[x,1,0]]),{cost:2,assignment:[1,0,2],tied:false});
 assert.equal(minimumChange([[0,x],[1,x]]),null);
});
test('explicit structural reasons and locked pins',()=>{
 for(const [b,reason] of [[null,'OPEN'],['1','DUPLICATE']]){
  const c=example(18);c.wires[3].b=b;
  const r=evaluatePair(c);assert.equal(r.code,1);assert.equal(r.solution,null);
  assert.equal(r.repair.reason,reason);assert.ok(r.repair.message);assert.equal(r.impossible,false);
 }
 const c=example(19);c.wires[0].locked=true;
 assert.equal(evaluatePair(c).repair.reason,'LOCKED');
});
test('missing conductor, missing reference and tied application-level assignment',()=>{
 const c=example(3);c.wires.pop();assert.equal(evaluatePair(c).repair.reason,'OPEN');
 const d=example(4);d.b.ref='bad';assert.throws(()=>evaluatePair(d));
 const e=example(4);
 for(const side of ['a','b'])Object.values(e[side].contracts).forEach((p,i)=>p.signal=i%2?'odd':'even');
 const r=evaluatePair(e);assert.equal(r.repair.reason,'TIED');assert.equal(r.solution,null);assert.equal(r.moves,4);
});
