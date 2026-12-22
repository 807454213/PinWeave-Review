// Optional local measurement. The added test-point net is unrelated to J2.
// Time only inspect(), JSON serialization of its pins and their digest.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {inspect,json} from '../sources.mjs';
import {digest} from '../capture.mjs';

const [first,file,...extra]=process.argv.slice(2);
const pinDigest=async file=>digest(JSON.stringify((await inspect(file,{live:false,ref:'J2'})).pins));
if(first==='--measure'&&file&&!extra.length){
 const t=performance.now(),pinsSha256=await pinDigest(file);
 console.log(JSON.stringify({ms:Math.round(100*(performance.now()-t))/100,peakRSSKiB:process.resourceUsage().maxRSS,pinsSha256}));
}else{
 const n=Number(first??2400);
 assert.ok(!file&&!extra.length&&Number.isSafeInteger(n)&&n>=1&&n<=50000,'请指定 1 至 50000 个测试点');
 const original=fileURLToPath(new URL('../net/Host4.json',import.meta.url));
 const expected=await pinDigest(original),board=json(original);
 for(let i=0;i<n;i++)board.components['extra_'+i]={props:{Designator:'TP'+(i+100000)},pinInfoMap:{one:{number:'1',net:'SYNTHETIC_RTN_LARGE'}}};
 const dir=mkdtempSync(join(tmpdir(),'pw-fanout-'));
 try{
   const doc=JSON.stringify(board,null,2)+'\n',input=join(dir,'board.json'),runs=[];
   writeFileSync(input,doc,{flag:'wx'});
   for(let i=0;i<3;i++){
     const p=spawnSync(process.execPath,[import.meta.filename,'--measure',input],{encoding:'utf8',windowsHide:true});
     assert.equal(p.status,0,p.stderr||p.error?.message);
     const run=JSON.parse(p.stdout);
     assert.equal(run.pinsSha256,expected);
     runs.push(run);
   }
   const median=k=>runs.map(r=>r[k]).sort((a,b)=>a-b)[1];
   console.log(JSON.stringify({version:process.version,platform:process.platform,pinsOnSyntheticNet:n,boardSha256:digest(doc),
     runs,medianPeakRSSKiB:median('peakRSSKiB'),medianMs:median('ms')},null,2));
 }finally{rmSync(dir,{recursive:true,force:true})}
}
