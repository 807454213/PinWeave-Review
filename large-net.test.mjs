import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNet} from './judge.mjs';
import {json} from './sources.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';

test('peer lists for a shared net are sorted, stable per pad, isolated and complete after JSON serialization',()=>{
 const part=(Designator,nets)=>({props:{Designator},pinInfoMap:nets.map(([number,net])=>({number,net}))});
 const components={late:part('Z1',[['X4','0V'],['X5','0V']]),first:part('U1',[[4,'0V'],[5,' '],[6,'']]),
   header:part('J5',[['01','0V'],['1','0V'],['B2','']])};
 const index=parseNet({components});
 const pins=index.J5;
 assert.deepEqual(pins['01'].peers,['J5.1','U1.4','Z1.X4','Z1.X5']);
 assert.equal(pins['01'].peers,pins['01'].peers);
 assert.deepEqual(pins.B2.peers,[]);assert.deepEqual(index.U1[5].peers,[]);assert.deepEqual(index.U1[6].peers,[]);
 assert.deepEqual(JSON.parse(JSON.stringify(pins['1'])),{ref:'J5',pin:'1',net:'0V',peers:['J5.01','U1.4','Z1.X4','Z1.X5']});
 pins['01'].peers.pop();
 assert.deepEqual(index.U1[4].peers,['J5.01','J5.1','Z1.X4','Z1.X5']);
 assert.deepEqual(structuredClone(index.Z1.X4).peers,['J5.01','J5.1','U1.4','Z1.X5']);
});
test('inspect --ref lists a connected high fan-out net in full and omits unrelated references',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pw-large-net-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,'large.json'),data=json('net/Host4.json'),peers=[];
 const header=Object.values(data.components).find(x=>x.props.Designator==='J2');
 const pad=Object.values(header.pinInfoMap).find(p=>p.net==='GND');
 const expected=parseNet(data).J2[pad.number].peers;
 for(let i=0;i<2048;i++){
   const ref='TP'+(i+1000);
   data.components['extra'+i]={props:{Designator:ref},pinInfoMap:[{number:'X1',net:pad.net},{number:'X2',net:'unrelated'}]};
   peers.push(ref+'.X1');
 }
 writeFileSync(file,JSON.stringify(data),{flag:'wx'});
 const p=spawnSync(process.execPath,['run.mjs','inspect',file,'--ref','J2'],{windowsHide:true,encoding:'utf8'});
 assert.equal(p.status,0,p.stderr);
 const result=JSON.parse(p.stdout);
 assert.equal(Object.keys(result.pins).length,Object.keys(header.pinInfoMap).length);
 assert.deepEqual(result.pins[pad.number].peers,expected.concat(peers).sort());
});
