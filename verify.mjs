import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {deepStrictEqual as same} from 'node:assert/strict';
import {capture,decode,digest,dimensions,netSource} from './capture.mjs';
const path=p=>fileURLToPath(new URL(p,import.meta.url));
const files=decode(readFileSync(path('capture.json'))),names=Object.keys(files);
const live=process.argv.includes('--live');
const report={live,when:new Date().toISOString(),pages:{},pins:0};
try{
  const actual=live?await capture(path('eda/PinWeave-Bench-1221.eprj3'),names):null;
  for(const [i,k] of names.entries()){
    const fact=files[k];
    same(digest(readFileSync(path('eda/sch/'+k+'/P1.esch2'))),fact.pageSha256);
    const src=netSource(path('net/'+k+'.json'));
    same(src.evidence.sha256,fact.netSha256);
    const expected=dimensions(src.sheet);
    if(live){
      same(dimensions(actual[i].sheet),expected);
      same(actual[i].evidence.reads,2);
    }
    report.pages[k]=expected.length;report.pins+=expected.length;
  }
  if(live)Object.assign(report,{session:'closed',sources:actual.map(item=>item.evidence)});
  if(process.argv.includes('--record'))writeFileSync(path(live?'live.json':'offline.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(report,null,2));
}catch(error){console.error(error.message);process.exitCode=2}
