// Repeatable software-only regression. Construct the expected pin correspondence
// BEFORE introducing errors. Never promote a computed solution into the oracle.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {sweep} from '../simulate.mjs';
import {external} from '../sources.mjs';
import {digest} from '../capture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const seed=821387;
function randomize(start){
  let x=start;
  return items=>{
    const copy=items.slice();
    for(let i=copy.length-1;i>0;i--){
      x=(Math.imul(x,1664525)+1013904223)>>>0;
      const j=Math.floor((x/4294967296)*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  };
}

// Synthetic JLCEDA-shaped JSON. Peer pads are explicitly simulated.
// Every signal is unique here so exact recovery can be predicted independently.
function harness(dir,n,shuffle){
  const seq=Array.from({length:n},(_,i)=>i);
  const pin=(side,i)=>side+(i===0?'01':i===1?'1':String(3*i+5));
  const record={id:'synthetic-'+n,scope:'纯仿真，未接实物'};
  const profiles=[
    ['return','ground','ground'],['VIO','supply','load'],['PWM','out','in'],
    ['TACH','in','out'],['SCL','bus','bus'],['SDA','bus','bus'],
    ['SCK','out','in'],['NCS','out','in'],['MISO','in','out'],['MOSI','out','in'],
    ['TX','out','in'],['RX','in','out'],['AUX_12V','supply','load']
  ];
  for(const side of ['a','b']){
    const a=side==='a',ref=(a?'PORT':'JX')+n,peer=a?'HOST':'DEVICE';
    const connector={},device={},contracts={};
    for(const i of shuffle(seq)){
      const [signal,left,right]=profiles[i]??['GPIO-'+i,i%2?'out':'in',i%2?'in':'out'];
      const role=a?left:right,net=(a?'send_':'local_')+(19*i+7);
      const label=pin(a?'A':'Z',i);
      const voltage=signal==='AUX_12V'?[11.4,12.6]:signal==='VIO'?[1.7,1.9]:[3.1,3.5];
      const rule={role,signal,via:[peer+'.'+label]};
      if(role==='out'||role==='supply')rule.drive=voltage;
      if(role==='in'||role==='load'||role==='bus')rule.accept=voltage;
      if(role==='bus')rule.pull=a?voltage:false;
      contracts[net]=rule;
      connector['pad'+i]={number:label,net};
      device['signal'+i]={number:label,net};
    }
    const netlist=side+' 端.json';
    writeFileSync(join(dir,netlist),JSON.stringify({components:{
      connector:{props:{Designator:ref},pinInfoMap:connector},
      device:{props:{Designator:peer},pinInfoMap:device}
    }}));
    record[side]={ref,netlist,source:'synthetic '+side,view:'插合面 '+side,contracts};
  }
  record.wires=shuffle(seq).map(i=>({id:'lead-'+(7*i+3),a:pin('A',i),b:pin('Z',i)}));
  return record;
}

function checkEnumeration(r){
  assert.equal(r.code,0);
  const n=r.pins.length;
  assert.equal(r.possible,n+n*(n-1)+n*(n-1)/2);
  assert.equal(r.executed,r.cases.length);
  assert.equal(r.exhaustive,r.executed===r.possible);
  const known=new Map(r.pins.map(p=>[p.wire,p.b]));
  const unique=new Set();
  for(const c of r.cases){
    const map=new Map(known);
    for(const change of c.changes){
      assert.equal(known.get(change.wire),change.from);
      assert.notEqual(change.from,change.to);
      map.set(change.wire,change.to);
    }
    const pins=[...map.values()];
    const shape=pins.includes(null)?'open':new Set(pins).size<n?'duplicate':'swap';
    assert.equal(c.kind,shape);
    assert.equal(c.changes.length,shape==='swap'?2:1);
    if(shape==='swap')assert.deepEqual(pins.slice().sort(),r.baselineMap.slice().sort());
    else{assert.equal(c.code,1);assert.equal(c.restored,false)}
    unique.add(JSON.stringify(pins));
  }
  assert.equal(unique.size,r.executed);
}

function brief(r){
  checkEnumeration(r);
  return {id:r.id,pins:r.pins.length,baseline:r.baseline,possible:r.possible,executed:r.executed,
    ...r.summary,reasons:r.reasons,trialSha256:digest(JSON.stringify(r.cases))};
}

async function run(dir){
  const fixed=[],generated=[],checks=[];
  for(const [path,recheck,count,restored,ambiguous] of [
    ['bench',true,22,6,0],['uart',true,51,15,0],['grove/pair',true,22,6,0],
    ['qwiic/pair',false,22,6,0],['spi8/pair',true,92,25,1],
    ['atlas16/接线记录',true,376,120,0],['lock18/接线记录',false,477,135,0]
  ]){
    const r=await sweep(join(root,'examples',path+'.json'),{recheck});
    assert.equal(r.executed,count);
    assert.equal(r.exhaustive,true);
    assert.deepEqual(r.summary,{conflict:count-ambiguous,pending:0,indistinguishable:ambiguous,restored});
    if(path.startsWith('lock18')){
      assert.equal(r.reasons.LOCK_VIOLATION,17);assert.equal(r.reasons.SHARED_NET,1);
      assert.equal(r.independent.agrees,false);
    }
    fixed.push({path,...brief(r)});
  }
  const shuffle=randomize(seed);
  const file=join(dir,'外部接线.json');
  const save=spec=>writeFileSync(file,JSON.stringify(spec));
  let permutations=0;
  for(const n of [1,2,3,4,5,6,7,8,10,12,16,18,20,24,32,40,64,96,128]){
    const spec=harness(dir,n,shuffle);
    save(spec);
    const ref=spec.wires.map(w=>w.b);
    const r=await sweep(file,{limit:n*n});
    assert.equal(r.summary.conflict,r.executed);
    assert.equal(r.summary.restored,r.groups.swap.executed);
    assert.equal(r.exhaustive,true);
    assert.deepEqual(r.baselineMap,ref);
    generated.push(brief(r));
    if(n===1)continue;
    for(let t=0;t<5;t++){
      const map=t===0?ref.slice().reverse():t===1?[...ref.slice(1),ref[0]]:shuffle(ref);
      const moved=ref.filter((p,i)=>p!==map[i]).length;
      const actual=await external(file,{live:false,wire:map.join(',')});
      assert.equal(actual.code,moved?1:0);
      assert.equal(actual.moves,moved);
      assert.deepEqual(actual.solution??actual.map,ref);
      if(moved)assert.equal(actual.verification.code,0);
      permutations++;
    }
  }

  const spec=harness(dir,16,shuffle);
  const row=(d,side,s)=>Object.values(d[side].contracts).find(p=>p.signal===s);
  // Explicit circuit assumptions. The voltage envelopes touch both limits in
  // the nominal case, so these checks also cover inclusive comparisons.
  for(const [name,edit,code,reason] of [
    ['range-boundaries',()=>{},0,'ALIGNED'],
    ['undervoltage',d=>row(d,'a','VIO').drive=[1.65,1.9],1,'INCOMPATIBLE'],
    ['overvoltage',d=>row(d,'a','AUX_12V').drive=[11.4,12.61],1,'INCOMPATIBLE'],
    ['no-voltage',d=>delete row(d,'b','VIO').accept,3,'UNKNOWN'],
    ['no-view',d=>d.a.view=null,3,'UNKNOWN'],
    ['no-source',d=>d.b.source='',3,'UNKNOWN'],
    ['no-peer',d=>row(d,'a','PWM').via=['missing.1'],3,'UNKNOWN'],
    ['pull-unknown',d=>delete row(d,'a','SCL').pull,3,'UNKNOWN'],
    ['no-pull',d=>row(d,'a','SDA').pull=false,3,'UNKNOWN'],
    ['two-pulls',d=>row(d,'b','SDA').pull=[3.1,3.5],3,'UNKNOWN'],
    ['wrong-direction',d=>Object.assign(row(d,'b','PWM'),{role:'out',drive:[3.1,3.5]}),1,'INCOMPATIBLE'],
    ['wrong-signal',d=>row(d,'b','TACH').signal='other',1,'INCOMPATIBLE'],
    ['wire-missing',d=>d.wires[1].b=null,1,'OPEN'],
    ['wire-duplicate',d=>d.wires[1].b=d.wires[0].b,1,'DUPLICATE'],
    ['locked-error',d=>{const [u,v]=d.wires;u.locked=true;[u.b,v.b]=[v.b,u.b]},1,'LOCKED']
  ]){
    const copy=structuredClone(spec);edit(copy);save(copy);
    const checked=await sweep(file,{limit:1});
    assert.equal(checked.code,code,name);assert.equal(checked.inputReason,reason,name);
    if(code)assert.equal(checked.executed,0,name);
    checks.push({name,code,reason});
  }
  const all=[...fixed,...generated];
  const totals=Object.fromEntries(['possible','executed','conflict','pending','indistinguishable','restored']
    .map(k=>[k,all.reduce((sum,x)=>sum+x[k],0)]));
  return {scope:'纯软件仿真，仅核对声明与接法。未做硬件实测、人工对照、波形仿真或新模型调用。',seed,
    totals,permutations,fixed,generated,checks};
}

const args=process.argv.slice(2);
if(args.length>1||(args.length&&!['--json','--check'].includes(args[0])))throw Error('node qa/simulations.mjs [--json | --check]');
const dir=mkdtempSync(join(tmpdir(),'pw-sim-'));
try{
  const report=await run(dir);
  if(args[0]==='--check')assert.deepEqual(report,JSON.parse(readFileSync(join(root,'evidence/simulation.json'),'utf8')));
  console.log(JSON.stringify(args[0]==='--json'?report:{seed,totals:report.totals,
    examples:report.fixed.length,synthetic:report.generated.length,permutations:report.permutations,
    assumptions:report.checks.length,archiveMatched:args[0]==='--check'?true:undefined},null,2));
}finally{rmSync(dir,{recursive:true,force:true})}
