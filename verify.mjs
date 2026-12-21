// Re-open a disposable copy of the local fixture only. Never edit a user session.
import {readFileSync,cpSync,mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {deepStrictEqual as same,ok} from 'node:assert/strict';
const dir=dirname(fileURLToPath(import.meta.url));
const load=f=>JSON.parse(readFileSync(join(dir,f),'utf8'));
const files=load('capture.json');
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
function cli(...args){
  let output;
  try{output=execFileSync('lceda-pro',args,{encoding:'utf8',windowsHide:true,timeout:100000,maxBuffer:16000000})}
  catch(e){throw Error(e.stdout?.trim() || e.message)}
  const r=JSON.parse(output.trim());
  if(!r.ok) throw Error(JSON.stringify(r.error));
  return r.value;
}
function pins(j){
  return Object.values(j.components).flatMap(c=>Object.values(c.pinInfoMap).map(p=>[c.props.Designator,p.number,p.net].join('|'))).sort();
}
const live=process.argv.includes('--live');
let id, scratch;
const report={live,when:new Date().toISOString(),pages:{},pins:0};
try{
  if(live){
    scratch=mkdtempSync(join(tmpdir(),'pw-sheets-'));
    scratch=join(scratch,'PinWeave-Bench-1221');
    cpSync(join(dir,'eda'),scratch,{recursive:true});
    const project=join(scratch,'PinWeave-Bench-1221.eprj3').replaceAll('\\','/');
    const session=cli('open','--headless','--path',project);
    ok(session.headless && session.sessionId);id=session.sessionId;
    const d=cli('doctor');
    ok(d.connected && d.versionMatch);
    report.editor=d.bridgeVersion;
    report.mode=cli('mode','query').mode;
    const check='const p=await eda.dmt_Project.getCurrentProjectInfo();return p ? await eda.dmt_Project.waitForReady(p.uuid,15000) : false';
    const until=Date.now()+45000;
    while(!cli('invoke','--session',id,'--code',check)){
      if(Date.now()>until)throw Error('工程未就绪，已停止采集');
      await new Promise(done=>setTimeout(done,450));
    }
  }
  for(const [k,fact] of Object.entries(files)){
    const page=join(dir,'eda','sch',k,'P1.esch2');
    const archive=join(dir,'net',k+'.json');
    same(hash(page),fact.pageSha256);same(hash(archive),fact.netSha256);
    const expected=pins(load('net/'+k+'.json'));
    if(live){
      const pair=cli('invoke','--session',id,'--code-file',join(dir,'read-sheet.js').replaceAll('\\','/'),'--args',JSON.stringify({sheet:k}),'--timeout','85000');
      same(pair.page,'P1');same(pair.a,pair.b);
      same(pins(JSON.parse(pair.a)),expected);
      same(hash(join(scratch,'sch',k,'P1.esch2')),fact.pageSha256);
    }
    report.pages[k]=expected.length;report.pins+=expected.length;
    console.log(k,expected.length,live?'two exports + archive OK':'archive hashes OK');
  }
} finally{
  if(id){report.session=cli('session','close','--session',id,'--destroy').status;ok(report.session==='closed')}
}
console.log(JSON.stringify(report));
if(live && process.argv.includes('--record'))writeFileSync(join(dir,'live.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
