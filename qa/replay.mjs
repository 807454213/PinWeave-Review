// Offline replay of a saved run. Never launch EDA or attribute this to a new model call.
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {decode,digest} from '../capture.mjs';
import {saveReport} from '../report/index.mjs';
import {external} from '../sources.mjs';
import {runtimeDigests} from './runtime.mjs';

const url=path=>new URL('../'+path,import.meta.url);
try{
  const [out,...extra]=process.argv.slice(2);
  if(!out||extra.length)throw Error('用法：node qa/replay.mjs <新目录>');
  const {expected,observed,runtimeSha256LF}=decode(readFileSync(url('evidence/codex-model.json')));
  assert.deepEqual(runtimeDigests(),runtimeSha256LF,'验线程序与模型实跑版本不同');
  const raw=readFileSync(url('evidence/uart-live.json'));
  assert.equal(digest(raw),observed.filesSha256['result.json'],'归档内容与实测记录不一致');
  const record=decode(raw),{original:r,separate:s}=record;
  const reference=JSON.parse(JSON.stringify(await external(fileURLToPath(url('examples/uart.json')),{})));
  assert.deepEqual(r.lines,reference.lines);
  assert.deepEqual(r.verification.lines,s.lines);
  assert.deepEqual(s.lines,reference.verification.lines);
  assert.equal(r.manifestSha256,observed.manifestSha256);
  for(const side of ['a','b','before']){
    const a=r.source[side],b=s.source[side];
    assert.equal(a.mode,'live');assert.equal(b.mode,'live');
    assert.equal(a.reads,2);assert.equal(b.reads,2);
    assert.equal(a.schematic,b.schematic);
    assert.equal(a.projectHash,b.projectHash);
    assert.equal(a.contentSha256,b.contentSha256);
  }
  const actual={changed:r.changed,original:r.code,originalMatches:r.lines.filter(l=>!l.code).length,
    issues:r.lines.filter(l=>l.code).map(l=>l.wire),moves:r.moves,candidate:r.verification.code,
    separate:s.code,agrees:s.agrees,matching:s.lines.filter(l=>!l.code).length,map:s.map};
  assert.deepEqual(actual,expected);
  for(const [field,value] of Object.entries(actual))assert.deepEqual(observed[field],value,field);
  saveReport(out,record);
  assert.deepEqual(readdirSync(out).sort(),Object.keys(observed.filesSha256).sort());
  for(const [file,sha] of Object.entries(observed.filesSha256))
    assert.equal(digest(readFileSync(join(out,file))),sha,'重放文件与该版归档不同 '+file);
  console.log(JSON.stringify({replay:true,liveRun:false,matchedFiles:5,...actual}));
}catch(e){console.error(e.message.slice(0,700));process.exitCode=2}
