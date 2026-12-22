// Isolate one pair of offline inputs. Only prepare creates files. Check never
// invokes the Skill or a model and validates the exact requested input set.
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {digest,decode} from '../capture.mjs';

const local=f=>fileURLToPath(new URL('../'+f,import.meta.url));
const name='接线记录.json',skill='.agents/skills/pinweave-check/SKILL.md';
export function offlineProject(example,preparePair){
 const [action,target,...rest]=process.argv.slice(2);
 if(!target||rest.length||!['prepare','check'].includes(action))throw Error('需要 prepare|check <外部项目目录>');
 const source=f=>readFileSync(local('examples/'+example+'/'+f));
 const pair=decode(source('pair.json'));
 const a=source(pair.a.netlist),b=source(pair.b.netlist);
 preparePair(pair);
 const files={[pair.a.netlist]:a,[pair.b.netlist]:b,[name]:Buffer.from(JSON.stringify(pair,null,2)+'\n')};
 assert.deepEqual(Object.keys(files).sort(),['control.json','module.json',name].sort());
 const dir=resolve(target),out=join(dir,'验线报告'),manifest=join(dir,name);
 if(action==='prepare'){
   mkdirSync(dir);
   for(const [f,data] of Object.entries(files))writeFileSync(join(dir,f),data,{flag:'wx'});
   execFileSync(process.execPath,[local('link-skill.mjs'),dir],{windowsHide:true});
 }
 assert.equal(realpathSync(join(dir,skill)),realpathSync(local(skill)),'技能入口未连接主干');
 const inputs={};
 for(const [f,data] of Object.entries(files)){
   inputs[f]=digest(readFileSync(join(dir,f)));
   assert.equal(inputs[f],digest(data),f+' 有变更');
 }
 return {action,out,manifest,summary:{inputs,entryLinked:true}};
}
