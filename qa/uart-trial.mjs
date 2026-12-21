// Prepare the public six-pin scenario in an isolated project, or check an
// already finished run. Neither action starts a model or runs the Skill.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync,realpathSync,constants} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {digest,decode} from '../capture.mjs';
import {external} from '../sources.mjs';
import {renderReport} from '../report/index.mjs';
import {wiringCsv} from '../report/rows.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=file=>readFileSync(file,'utf8');
const rel=p=>join(root,p);
const source=rel('examples/uart.json');
const sample=decode(read(source));
const key='.agents/skills/pinweave-check/SKILL.md';
const document=rel('eda/PinWeave-Bench-1221.eprj3');
const inputs=[document,rel('eda/pcb/PCB1.epcb2'),rel('eda/panel/Panel1.epan2')];
for(const name of Object.keys(decode(read(rel('capture.json'))))){
  inputs.push(rel('eda/sch/'+name+'/'+name+'.ecfg'),rel('eda/sch/'+name+'/P1.esch2'));
}
for(const side of ['a','b','before']){
  sample[side].project=relative(root,document).replaceAll('\\','/');
  delete sample[side].netlist;
}
const manifest=JSON.stringify(sample,null,2)+'\n';
const [action,target,...extra]=process.argv.slice(2);
try{
  if(!target||extra.length||!['prepare','check'].includes(action))throw Error('用法：node qa/uart-trial.mjs prepare|check <外部项目目录>');
  const path=resolve(target),file=join(path,'接线记录.json'),out=join(path,'验线报告');
  const local=f=>join(path,relative(root,f));
  if(action==='prepare'){
    mkdirSync(path);
    for(const f of inputs){
      mkdirSync(dirname(local(f)),{recursive:true});
      copyFileSync(f,local(f),constants.COPYFILE_EXCL);
    }
    writeFileSync(file,manifest,{flag:'wx'});
    execFileSync(process.execPath,[rel('link-skill.mjs'),path],{windowsHide:true});
  }
  assert.equal(read(file),manifest,'接线记录有变化');
  assert.equal(realpathSync(join(path,key)),realpathSync(rel(key)),'入口未关联此主干');
  for(const f of inputs)assert.equal(digest(readFileSync(local(f))),digest(readFileSync(f)),relative(root,f)+' 文件有变化');
  const summary={inputs:inputs.length+1,manifestSha256:digest(manifest),entryLinked:true};
  if(action==='check'){
    const expected=JSON.parse(JSON.stringify(await external(source,{})));
    const files=['assembly.csv','candidate.csv','index.html','input.csv','result.json'];
    assert.deepEqual(readdirSync(out).sort(),files);
    const raw=read(join(out,'result.json'));
    const result=decode(raw),{original:r,separate:s}=result;
    assert.equal(r.manifestSha256,summary.manifestSha256);
    assert.deepEqual(r.changed,['3','4']);
    assert.equal(r.moves,2);
    assert.deepEqual(r.lines,expected.lines);
    assert.deepEqual(r.solution,sample.recheck);
    assert.deepEqual(r.verification.lines,s.lines);
    assert.deepEqual(s.lines,expected.verification.lines);
    assert.deepEqual(s.map,sample.recheck);
    assert.equal(s.agrees,true);
    assert.deepEqual([r.code,r.verification.code,s.code],[1,0,0]);
    const pages=decode(read(rel('live.json'))).sources;
    for(const side of ['a','b','before']){
      const sheet=sample[side].schematic;
      const ref=pages.find(p=>p.schematic===sheet);
      for(const trace of [r.source[side],s.source[side]]){
        assert.equal(trace.mode,'live');assert.equal(trace.reads,2);
        assert.equal(trace.schematic,sheet);
        assert.equal(trace.projectHash,ref.projectHash);
        assert.equal(trace.contentSha256,r.source[side].contentSha256);
        assert.match(trace.sha256,/^[a-f0-9]{64}$/);
        assert.match(trace.contentSha256,/^[a-f0-9]{64}$/);
      }
    }
    assert.equal(digest(read(join(out,'index.html'))),digest(renderReport(result)),'HTML 和原始报告不符');
    for(const [name,lines] of [['input',r.lines],['candidate',r.verification.lines],['assembly',s.lines]])
      assert.equal(digest(read(join(out,name+'.csv'))),digest(wiringCsv(lines)),name+' CSV 与逐线记录不符');
    Object.assign(summary,{original:r.code,moves:r.moves,candidate:r.verification.code,separate:s.code,
      agrees:s.agrees,matching:s.lines.filter(l=>!l.code).length,
      filesSha256:Object.fromEntries(files.map(f=>[f,digest(readFileSync(join(out,f)))]))});
  }
  console.log(JSON.stringify(summary,null,2));
}catch(e){console.error(e.message.slice(0,700));process.exitCode=2}
