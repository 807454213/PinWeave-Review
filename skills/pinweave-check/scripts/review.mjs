// Thin launcher. Only the main CLI binds evidence, matches pins and makes decisions.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const main=fileURLToPath(new URL('../../../run.mjs',import.meta.url));
function run(file,options){
 const proc=spawnSync(process.execPath,[main,'check',file,...options],{encoding:'utf8',windowsHide:true,maxBuffer:64000000});
 if(![0,1,3].includes(proc.status))throw Error(proc.stderr?.trim()||proc.error?.message||'校验器未完成');
 const report=JSON.parse(proc.stdout);
 if(report.code!==proc.status)throw Error('命令退出码与报告不符');
 return report;
}
try{
 const [file,...options]=process.argv.slice(2);
 if(!file)throw Error('请传入接口清单');
 for(let i=0;i<options.length;i++){
   if(options[i]==='--eda'&&options[i+1])i++;
   else if(options[i]!=='--live')throw Error('只支持 --live 与 --eda 参数');
 }
 const bytes=readFileSync(file),spec=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 const original=run(file,options);
 if(original.manifestSha256!==createHash('sha256').update(bytes).digest('hex'))throw Error('清单有变化');
 let separate=null;
 if(original.solution&&spec.recheck){
   if(!Array.isArray(spec.recheck)||spec.recheck.some(x=>x==null||String(x)==='-'||String(x).includes(',')))throw Error('独立表必须为无分隔符的端子编号数组');
   const second=run(file,[...options,'--wire',spec.recheck.join(',')]);
   const sourceKey=r=>Object.entries(r.source).map(([side,x])=>[side,x.mode,x.projectHash,x.contentSha256??x.sha256,x.schematic,x.pages,x.editor]);
   if(second.manifestSha256!==original.manifestSha256||!isDeepStrictEqual(sourceKey(original),sourceKey(second)))throw Error('两次复验的证据来源已变');
   separate={code:second.code,map:second.map,source:second.source,agrees:second.code===0&&isDeepStrictEqual(original.solution,second.map)&&isDeepStrictEqual(original.verification.lines,second.lines)};
 }
 console.log(JSON.stringify({original,separate},null,2));
 process.exitCode=original.code;
}catch(e){console.error(e.message);process.exitCode=2}
