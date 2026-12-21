import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {load} from './load.mjs';
import {deepStrictEqual as same} from 'node:assert/strict';
const d=load(),summary=[];
function run(id,map){
 const args=[fileURLToPath(new URL('run.mjs',import.meta.url)),id];
 if(map)args.push('--wire',map.join(','));
 const p=spawnSync(process.execPath,args,{encoding:'utf8'});
 if(!p.stdout)throw Error(p.stderr);
 const data=JSON.parse(p.stdout);
 same(data.code,p.status);
 return data;
}
for(const [id,expected] of Object.entries({K7:1,M8:0,R2:3,V4:1,D6:0,U6:1,P6:1,V6:1})){
 const r=run(id),w=d.retained[id];
 same(r.code,expected);
 const row={id,initial:r.code,findings:r.lines.filter(l=>l.code).map(l=>l.wire+' '+l.reason),examined:r.examined,impossible:r.impossible};
 if(w){
   same(r.solution,w);
   const fresh=run(id,w);
   same(fresh.code,0);
   same(fresh.lines,r.verification.lines);
   row.separateRun={map:w,code:fresh.code,matched:fresh.lines.length};
 }
 summary.push(row);
}
process.stdout.write(JSON.stringify(summary,null,2)+'\n');
