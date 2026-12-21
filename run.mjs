import {sample,external,inspect} from './sources.mjs';
import {saveReport,verifyReport} from './report/index.mjs';
import {parseArgs} from 'node:util';
const usage=`node run.mjs check manifest.json [--live] [--wire B1,B2,...] [--out new-dir]
node run.mjs check --a a.json --ref-a J1 --b b.json --ref-b J2 [--template new.json]
node run.mjs check --live --a a.eprj3 --sheet-a Host --ref-a J1 --b b.eprj3 --sheet-b Node --ref-b J2 --template new.json
node run.mjs inspect file.json [--ref J1]
node run.mjs inspect board.eprj3 --live --sheet Name [--ref J1] [--out new-dir]
node run.mjs verify-report report-dir
node run.mjs K7 [--live] [--settings params.json] [--wire 2,1,3,4] [--out new-dir]
--out 仅写新目录。验线生成离线 index.html、result.json 及可用的 CSV。
--template 仅从两端输入生成新的待填 JSON，退出 3。按实际证据填写后把 wireDraft 改为 wires。
inspect 只列出端点，有实时网表时另存 netlist.json。`;
const options={live:{type:'boolean',default:false},help:{type:'boolean'}};
for(const key of ['eda','wire','settings','out','ref','sheet','a','b','ref-a','ref-b','sheet-a','sheet-b','template'])options[key]={type:'string'};
try{
 const {positionals:[cmd,path,...more],values:o}=parseArgs({options,allowPositionals:true});
 if(o.help){console.log(usage);process.exit(0)}
 if(cmd==='verify-report'){
   if(!path||more.length||o.live||Object.keys(o).some(k=>k!=='live'))throw Error('verify-report 只接受一个报告目录');
   console.log(JSON.stringify(verifyReport(path),null,2));
 }else{
   const local=cmd!=='check'&&cmd!=='inspect';
   if(!cmd||more.length||(local&&path!==undefined))throw Error(usage);
   const allowed=new Set(['live','out','eda',...(local?['wire','settings']:cmd==='inspect'?['sheet','ref']:['wire','a','b','ref-a','ref-b','sheet-a','sheet-b','template'])]);
   for(const k of Object.keys(o))if(!allowed.has(k))throw Error('当前命令不适用 --'+k);
   if(!o.live&&(o.eda||o.sheet||o['sheet-a']||o['sheet-b']))throw Error('指定工程或 EDA 选项需要 --live');
   const proof=local?await sample(cmd,o):cmd==='inspect'?await inspect(path,o):await external(path,o);
   const {raw,...result}=proof;
   const body=JSON.stringify(result,null,2)+'\n';
   if(o.out!==undefined)saveReport(o.out,result,raw);
   process.stdout.write(body);process.exitCode=result.code??0;
 }
}catch(e){
 const denied=['EPERM','EACCES'].includes(e.code);
 console.error((denied?'PW_PERMISSION_REQUIRED: ':'')+e.message);process.exitCode=2;
}
