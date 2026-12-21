import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join,dirname,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';

const local=x=>fileURLToPath(new URL(x,import.meta.url));
const entry=local('run.mjs'),read=file=>JSON.parse(readFileSync(file,'utf8'));
const ports=['--a',local('net/Host4.json'),'--ref-a','J2','--b',local('net/Flip4.json'),'--ref-b','J1'];
function temp(t){
 const dir=mkdtempSync(join(tmpdir(),'pinweave intake '));
 t.after(()=>{if(dirname(dir)===resolve(tmpdir())&&basename(dir).startsWith('pinweave intake '))rmSync(dir,{recursive:true})});
 return dir;
}
function invoke(cwd,args,status,script=entry){
 const p=spawnSync(process.execPath,[script,...args],{cwd,encoding:'utf8',windowsHide:true});
 assert.equal(p.status,status,p.stderr);
 if(status===2){assert.equal(p.stdout,'');return p.stderr}
 return JSON.parse(p.stdout);
}
test('two external JSON ports give a non-operational template that can be completed and independently checked',t=>{
 const dir=temp(t),folder=join(dir,'新目录'),file=join(folder,'验线 草稿.json');
 mkdirSync(folder);
 const r=invoke(dir,['check',...ports,'--template',file],3);
 assert.ok(r.pending.includes('UNCONFIRMED_WIRES'));assert.deepEqual(r.lines,[]);
 assert.equal(r.template.pins.a.find(p=>p.pin==='2').net,'3V3');
 assert.equal(r.template.pins.b.find(p=>p.pin==='1').net,'VCC');
 const spec=read(file),source=read(local('examples/bench.json'));
 for(const [k,path] of [['a',ports[1]],['b',ports[5]]]){
   assert.equal(resolve(folder,spec[k].netlist),path);
   assert.equal(spec[k].project,undefined);assert.equal(spec[k].schematic,undefined);
   assert.equal(spec[k].source,null);assert.equal(spec[k].view,null);
   assert.deepEqual(Object.keys(spec[k].contracts).sort(),Object.keys(source[k].contracts).sort());
   for(const rule of Object.values(spec[k].contracts))assert.deepEqual(rule,{role:null,signal:null});
 }
 assert.equal(spec.wires,undefined);assert.equal(spec.recheck,undefined);
 assert.deepEqual(spec.wireDraft,['1','2','3','4'].map(a=>({id:null,a,b:null})));
 assert.equal(invoke(dir,['check',file],3).blocked,true);
 for(const k of ['a','b'])for(const key of ['source','view','contracts'])spec[k][key]=source[k][key];
 writeFileSync(file,JSON.stringify(spec));
 assert.ok(invoke(dir,['check',file],3).pending.includes('UNCONFIRMED_WIRES'));
 delete spec.wireDraft;spec.wires=source.wires;spec.recheck=source.recheck;
 writeFileSync(file,JSON.stringify(spec));
 const review=invoke(dir,[file],1,local('.agents/skills/pinweave-check/scripts/review.mjs'));
 assert.equal(review.original.moves,2);assert.equal(review.separate.code,0);assert.equal(review.separate.agrees,true);
});
test('external Skill link uses the canonical CLI, preserving unusual pin IDs and grouping exact network names',t=>{
 const dir=temp(t),path=join(dir,'测量.json'),file=join(dir,'清单.json');
 const pinInfoMap=['01','1','Q4','B1','x'].map((number,i)=>({number,net:['__proto__','__proto__','VIN','vin',''][i]}));
 writeFileSync(path,JSON.stringify({components:{one:{props:{Designator:'X'},pinInfoMap}}}));
 invoke(dir,[dir],0,local('link-skill.mjs'));
 const shim='.agents/skills/pinweave-check/scripts/intake.mjs';
 const args=['check','--a','测量.json','--ref-a','X','--b','测量.json','--ref-b','X','--template',file];
 const r=invoke(dir,args,3,shim),spec=read(file);
 assert.deepEqual(Object.keys(spec.a.contracts).sort(),['VIN','__proto__','vin']);
 assert.equal(spec.a.netlist,'测量.json');
 assert.equal(r.template.pins.b.length,5);
 assert.deepEqual(spec.wireDraft.map(l=>l.a).sort(),pinInfoMap.map(p=>p.number).sort());
 assert.equal(invoke(dir,['check',file],3).code,3);
 assert.equal(Object.keys(invoke(dir,['inspect','测量.json','--ref','X'],0,shim).pins).length,5);
});
test('template cannot overwrite inputs or combine with a manifest, saved report or position overrides',t=>{
 const dir=temp(t),file=join(dir,'review.json'),out=join(dir,'tmp');
 for(const other of [[local('examples/bench.json')],['--out',out],['--wire','1,2,3,4'],['--ref-b','X1']]){
   invoke(dir,['check',...ports,'--template',file,...other],2);assert.ok(!existsSync(file)&&!existsSync(out));
 }
 invoke(dir,['check',...ports,'--template','not-json.txt'],2);
 assert.ok(!existsSync(join(dir,'not-json.txt')));
 writeFileSync(file,'existing');
 assert.match(invoke(dir,['check',...ports,'--template',file],2),/不覆盖/);
 assert.equal(readFileSync(file,'utf8'),'existing');
});
test('a failed live read cannot write a draft or silently use bundled netlists',t=>{
 const dir=temp(t),file=join(dir,'intake.json'),index=local('eda/PinWeave-Bench-1221.eprj3');
 const args=['check','--a',index,'--ref-a','J2','--b',index,'--ref-b','J1','--template',file];
 assert.match(invoke(dir,[...args,'--live','--sheet-a','Host4','--sheet-b','Flip4','--eda',join(dir,'missing-eda.exe')],2),/EDA/);
 invoke(dir,args,2);assert.ok(!existsSync(file));
});
