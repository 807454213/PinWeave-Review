import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,mkdirSync,rmSync,existsSync,writeFileSync} from 'node:fs';
import {tmpdir,homedir} from 'node:os';
import {join,basename,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const project=name=>fileURLToPath(new URL(name,import.meta.url));
const local='.agents/skills/pinweave-check',entry=local+'/scripts/review.mjs';
function run(cwd,script,args,status){
 const p=spawnSync(process.execPath,[script,...args],{cwd,encoding:'utf8',windowsHide:true});
 assert.equal(p.status,status,p.stderr);
 if(status===2){assert.equal(p.stdout,'');return p.stderr}
 return JSON.parse(p.stdout);
}
function temporary(t){
 const p=mkdtempSync(join(tmpdir(),'pinweave code test '));
 t.after(()=>{if(dirname(p)===resolve(tmpdir())&&basename(p).startsWith('pinweave code test '))rmSync(p,{recursive:true})});
 return p;
}
test('external registration resolves the canonical entry and can run a full independent review',t=>{
 const dir=temporary(t),dest=join(dir,local);
 const add=()=>run(dir,project('link-skill.mjs'),[dir],0);
 assert.equal(add().created,true);assert.equal(add().created,false);
 assert.equal(realpathSync(dest),realpathSync(project(local)));
 const file=join(dir,'验线 结果.json'),args=[project('examples/bench.json'),'--report',file];
 const summary=run(dir,entry,args,1);
 const data=readFileSync(file,'utf8'),{original,separate}=JSON.parse(data);
 assert.equal(summary.separate.agrees,true);assert.equal(summary.code,1);
 assert.equal(original.code,1);assert.equal(separate.code,0);
 assert.deepEqual(original.verification.lines,separate.lines);
 assert.match(run(dir,entry,args,2),/不覆盖/);assert.equal(readFileSync(file,'utf8'),data);
});
test('registration does not replace an unrelated skill or install globally',t=>{
 const dir=temporary(t),dest=join(dir,local),file=join(dest,'SKILL.md');
 mkdirSync(dest,{recursive:true});writeFileSync(file,'existing');
 assert.match(run(dir,project('link-skill.mjs'),[dir],2),/未覆盖/);
 assert.equal(readFileSync(file,'utf8'),'existing');
 assert.match(run(dir,project('link-skill.mjs'),[homedir()],2),/用户目录/);
});
test('live failure writes no report and cannot substitute an archived answer',t=>{
 const dir=temporary(t),file=join(dir,'report.json');
 const err=run(dir,project(entry),[project('examples/bench.json'),'--live','--eda',join(dir,'absent.exe'),'--report',file],2);
 assert.match(err,/EDA/);assert.doesNotMatch(err,/PW_PERMISSION_REQUIRED/);
 assert.equal(existsSync(file),false);
});
