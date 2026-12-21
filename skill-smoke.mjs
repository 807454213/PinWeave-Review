// Exercise the documented entry from a fresh directory with no catalog references.
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join,dirname,basename,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const skill=fileURLToPath(new URL('.agents/skills/pinweave-check/',import.meta.url));
const entry=join(skill,'scripts','review.mjs');
const seed=process.argv[2]??randomBytes(12).toString('hex');
const hash=x=>createHash('sha256').update(x).digest('hex');
const label=x=>hash(seed+'|'+x).slice(0,9);
const n=23,order=Array.from({length:n},(_,i)=>i);
const pins=(side,i)=>side+label(side+i);
const root=mkdtempSync(join(tmpdir(),'pinweave unseen '));
function put(file,value){writeFileSync(join(root,file),JSON.stringify(value)+'\n',{flag:'wx'})}
function port(side){
 const ref='CN'+label(side),netlist=label(side)+'.json',contracts={},header={},device={};
 for(const i of [...order].reverse()){
   const net=side+label('net'+i),signal=label('channel'+i);
   const number=pins(side,i);
   header[label(side+'row'+i)]={net,number};device['K'+i]={net,number:'K'+i};
   const role=i===0?'ground':i===1?(side==='A'?'supply':'load'):(side==='A'?'out':'in');
   contracts[net]={role,signal,via:['U99.K'+i],...(i===0?{}:side==='A'?{drive:[1.7,1.9]}:{accept:[1.6,2]})};
 }
 put(netlist,{components:{s:{props:{Designator:ref},pinInfoMap:header},d:{props:{Designator:'U99'},pinInfoMap:device}}});
 return {ref,netlist,contracts,view:'numbered mating face',source:'synthetic '+label(side+'src')};
}
function invoke(file,spec,code){
 put(file,spec);
 const p=spawnSync(process.execPath,[entry,file],{cwd:root,windowsHide:true,encoding:'utf8',maxBuffer:8000000});
 assert.equal(p.status,code,p.stderr);
 const result=JSON.parse(p.stdout);
 assert.equal(result.original.code,code);
 return result;
}
try{
 // Freeze the reference map before introducing a three-cycle into the measured map.
 const reference=order.map(i=>pins('B',i));
 const cycle=order.slice().sort((a,b)=>label('slot'+a).localeCompare(label('slot'+b))).slice(0,3);
 const actual=reference.slice();
 cycle.forEach((i,k)=>actual[i]=reference[cycle[(k+1)%cycle.length]]);
 const spec={a:port('A'),b:port('B'),recheck:reference,
   wires:order.map(i=>({id:'lead'+label('line'+i),a:pins('A',i),b:actual[i]}))};
 const {original:r,separate:s}=invoke('case new.json',spec,1);
 assert.deepEqual(r.solution,reference);
 assert.equal(r.moves,cycle.length);assert.equal(r.examined,n*n);
 assert.equal(r.verification.code,0);assert.equal(s.code,0);assert.equal(s.agrees,true);
 const missing=structuredClone(spec);delete missing.a.view;
 const unknown=invoke('missing.json',missing,3);
 assert.equal(unknown.original.solution,null);assert.equal(unknown.separate,null);
 const wrong=invoke('bad-table.json',{...spec,recheck:actual},1);
 assert.equal(wrong.separate.code,1);assert.equal(wrong.separate.agrees,false);
 const normalized=file=>hash(readFileSync(file,'utf8').replaceAll('\r\n','\n'));
 console.log(JSON.stringify({seed,skillSha256:normalized(join(skill,'SKILL.md')),entrySha256:normalized(entry),
    manifestSha256:r.manifestSha256,source:r.source,pins:n,examined:r.examined,code:r.code,reason:r.repair.reason,
    moves:r.moves,changes:r.lines.flatMap((l,i)=>l.code?[{wire:l.wire,a:l.a.pin,from:l.b.pin,to:r.solution[i],reason:l.reason}]:[]),
    candidate:r.verification.code,separate:s.code,agrees:s.agrees,missingView:unknown.original.code,
    badRecheck:{code:wrong.separate.code,agrees:wrong.separate.agrees}},null,2));
}finally{
 if(dirname(root)===resolve(tmpdir())&&basename(root).startsWith('pinweave unseen '))rmSync(root,{recursive:true});
}
