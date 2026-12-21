import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {sample,external,inspect} from './sources.mjs';
import {parseArgs} from 'node:util';
const usage=`node run.mjs check manifest.json [--live] [--wire B1,B2,...] [--out new-dir]
node run.mjs check --a a.json --ref-a J1 --b b.json --ref-b J2
node run.mjs inspect file.json [--ref J1]
node run.mjs inspect board.eprj3 --live --sheet Name [--ref J1] [--out new-dir]
node run.mjs K7 [--live] [--settings params.json] [--wire 2,1,3,4]`;
const options={live:{type:'boolean',default:false},help:{type:'boolean'}};
for(const key of ['eda','wire','settings','out','ref','sheet','a','b','ref-a','ref-b','sheet-a','sheet-b'])options[key]={type:'string'};
function csv(path,rows){
 const cell=v=>{
   const s=String(v);
   return '"'+(/^[\t\r\n ]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
 };
 const values=[['wire','A','netA','B','netB','outcome'],...rows.map(l=>[l.wire,l.a?l.a.ref+'.'+l.a.pin:'-',l.a?.net??'',l.b?l.b.ref+'.'+l.b.pin:'-',l.b?.net??'',l.reason])];
 writeFileSync(path,'\uFEFF'+values.map(row=>row.map(cell).join(',')).join('\r\n'));
}
try{
 const {positionals:[cmd,path,...more],values:o}=parseArgs({options,allowPositionals:true});
 if(o.help){console.log(usage);process.exit(0)}
 const local=cmd!=='check'&&cmd!=='inspect';
 if(!cmd||more.length||(local&&path!==undefined))throw Error(usage);
 const allowed=new Set(['live','out','eda',...(local?['wire','settings']:cmd==='inspect'?['sheet','ref']:['wire','a','b','ref-a','ref-b','sheet-a','sheet-b'])]);
 for(const k of Object.keys(o))if(!allowed.has(k))throw Error('当前命令不适用 --'+k);
 if(!o.live&&(o.eda||o.sheet||o['sheet-a']||o['sheet-b']))throw Error('指定工程或 EDA 选项需要 --live');
 const proof=local?await sample(cmd,o):cmd==='inspect'?await inspect(path,o):await external(path,o);
 const {raw,...result}=proof;
 const body=JSON.stringify(result,null,2)+'\n';
 if(o.out!==undefined){
    mkdirSync(o.out);
    writeFileSync(join(o.out,'result.json'),body);
    if(raw)writeFileSync(join(o.out,'netlist.json'),raw);
    if(proof.lines?.length)csv(join(o.out,'input.csv'),proof.lines);
    if(proof.verification)csv(join(o.out,'candidate.csv'),proof.verification.lines);
 }
 process.stdout.write(body);process.exitCode=result.code??0;
}catch(e){
 const denied=['EPERM','EACCES'].includes(e.code);
 console.error((denied?'PW_PERMISSION_REQUIRED: ':'')+e.message);process.exitCode=2;
}
