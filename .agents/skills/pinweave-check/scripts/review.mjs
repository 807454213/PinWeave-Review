// The first check uses the CLI's external interface directly. An independent
// terminal table must still be checked in another process against fresh sources.
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
import {readFileSync,writeFileSync,lstatSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {parseArgs} from 'node:util';

function runAgain(root,file,options,pins){
 const args=[join(root,'run.mjs'),'check',file,'--wire='+pins.join(',')];
 if(options.live)args.push('--live');
 if(options.eda)args.push('--eda',options.eda);
 const proc=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true,maxBuffer:64000000});
 if(proc.error)throw proc.error;
 if(![0,1,3].includes(proc.status)){
   const message=proc.stderr?.trim()||'复验子进程未完成';
   const error=Error(message);
   if(proc.status===2&&message.startsWith('PW_PERMISSION_REQUIRED: '))error.code='EACCES';
   throw error;
 }
 const report=JSON.parse(proc.stdout);
 if(report.code!==proc.status)throw Error('命令退出码与报告不符');
 return report;
}
const sourceKey=r=>Object.entries(r.source).map(([side,x])=>[side,x.mode,x.projectHash,x.contentSha256??x.sha256,x.schematic,x.pages,x.editor]);
try{
 const {positionals:[file,...extra],values:{live,eda,report,out}}=parseArgs({allowPositionals:true,
   options:{live:{type:'boolean',default:false},eda:{type:'string'},report:{type:'string'},out:{type:'string'}}});
 if(!file||extra.length)throw Error('需要一份接口清单');
 if(eda&&!live)throw Error('--eda 仅用于 --live');
 if(out!==undefined&&report!==undefined)throw Error('--out 与 --report 只能选一项');
 if(out!==undefined&&(!out||lstatSync(out,{throwIfNoEntry:false})))throw Error('需指定新的报告目录，不覆盖已有文件');
 if(report!==undefined&&(!report||lstatSync(report,{throwIfNoEntry:false})))throw Error('需指定新的报告文件，不覆盖原文件');
 const root=join(dirname(realpathSync(import.meta.filename)),'../../../..');
 const {external}=await import(pathToFileURL(join(root,'sources.mjs')).href);
 const bytes=readFileSync(file),spec=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 // Compare the same JSON representation used by the second CLI process.
 const original=JSON.parse(JSON.stringify(await external(file,{live,eda})));
 if(original.manifestSha256!==createHash('sha256').update(bytes).digest('hex'))throw Error('清单有变化');
 let separate=null;
 if(original.independent){
   const expected=original.solution??original.map;
   const expectedLines=original.verification?.lines??original.lines;
   const second=runAgain(root,file,{live,eda},spec.recheck);
   if(second.manifestSha256!==original.manifestSha256||!isDeepStrictEqual(sourceKey(original),sourceKey(second)))throw Error('两次复验的证据来源已变');
   separate={code:second.code,map:second.map,source:second.source,lines:second.lines,pending:second.pending,unconnected:second.unconnected,
     sharedNets:second.sharedNets,lockViolations:second.lockViolations,
     agrees:second.code===0&&isDeepStrictEqual(expected,second.map)&&isDeepStrictEqual(expectedLines,second.lines)};
 }
 const record={original,separate};
 let filesSha256;
 if(out){
   const {saveReport}=await import(pathToFileURL(join(root,'report/index.mjs')).href);
   filesSha256=saveReport(out,record);
 }else if(report)writeFileSync(report,JSON.stringify(record,null,2)+'\n',{flag:'wx'});
 if(report||out){
  const {code,repair,lines,solution,pending,moves,source}=original;
  console.log(JSON.stringify({report:report??join(out,'result.json'),html:out?join(out,'index.html'):undefined,
    code,repair,pending,moves,source,scope:original.scope,filesSha256,candidate:original.verification?.code,
    sharedNets:original.sharedNets,candidateIssues:original.candidateIssues,lockViolations:original.lockViolations,
    tableProvided:spec.recheck!==undefined,recheckSkipped:original.recheckSkipped,
    separate:separate&&{code:separate.code,agrees:separate.agrees,map:separate.map,sharedNets:separate.sharedNets,lockViolations:separate.lockViolations,
      differences:separate.lines.flatMap((l,i)=>l.code||l.b?.pin!==(solution??original.map)[i]
        ?[{wire:l.wire,expected:(solution??original.map)[i],actual:l.b?.pin,reason:l.reason}]:[])},
    lines:lines.map((l,i)=>({wire:l.wire,from:l.a&&[l.a.ref,l.a.pin,l.a.net,l.a.peers],to:l.b&&[l.b.ref,l.b.pin,l.b.net,l.b.peers],reason:l.reason,target:solution?.[i]}))}));
 }else process.stdout.write(JSON.stringify(record,null,2)+'\n');
 process.exitCode=original.code;
}catch(e){
 const denied=['EPERM','EACCES'].includes(e.code);
 console.error((denied?'PW_PERMISSION_REQUIRED：本次权限不足，未放行。仅在宿主允许时申请本次操作权限并重试原命令。 ':'')+e.message);
 process.exitCode=2;
}
