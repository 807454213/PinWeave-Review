import {readFileSync,readdirSync,mkdtempSync,lstatSync,copyFileSync,mkdirSync,existsSync,rmSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {parseNet} from './judge.mjs';

export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function decode(raw){return JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''))}
// Fresh folder copies get a per-copy projectId. Retain every other field
// and the exact raw hash. Never normalize either read within the same session.
export function contentDigest(raw){
 const doc=decode(raw);
 delete doc.projectId;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'
   ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 return digest(JSON.stringify(canonical(doc)));
}
export function netSource(file){
 const raw=readFileSync(file);
 return {sheet:parseNet(decode(raw)),evidence:{mode:'json',name:basename(file),sha256:digest(raw)}};
}
function command(exe,...args){
 let out;
 try{out=execFileSync(exe,args,{encoding:'utf8',windowsHide:true,timeout:130000,maxBuffer:128*1024*1024})}
 catch(e){
   if(['EACCES','EPERM'].includes(e.code))throw e;
   throw Error('EDA '+(e.stdout?.trim()||e.message).slice(0,700));
 }
 const res=decode(out);
 if(!res.ok)throw Error(JSON.stringify(res.error));
 return res.value;
}
function inventory(project,target){
 const dir=dirname(project),items=[];
 function visit(rel){
   const src=join(dir,rel),stat=lstatSync(src);
   if(stat.isSymbolicLink())throw Error('不跟随工程内的链接 '+rel);
   if(stat.isDirectory()){
     if(target)mkdirSync(join(target,rel));
     for(const child of readdirSync(src).sort())visit(join(rel,child));
   }else{
     if(!stat.isFile())throw Error('不支持的工程文件 '+rel);
     items.push([rel.replaceAll('\\','/'),digest(readFileSync(src))]);
     if(target)copyFileSync(src,join(target,rel));
   }
 }
 visit(basename(project));
 if(!existsSync(join(dir,'sch')))throw Error('缺少工程 sch 目录');
 for(const part of ['sch','pcb','panel','lib','blobs','resources']){
   if(existsSync(join(dir,part)))visit(part);
 }
 return digest(JSON.stringify(items));
}
export function dimensions(sheet){
 return Object.values(sheet).flatMap(rows=>Object.values(rows).map(p=>JSON.stringify([p.ref,p.pin,p.net]))).sort();
}
export async function capture(filename,names,exe='lceda-pro'){
 const file=resolve(filename);
 if(!file.toLowerCase().endsWith('.eprj3')||lstatSync(file).isSymbolicLink())throw Error('需指定本地 .eprj3 工程索引');
 const cli=(...args)=>command(exe,...args);
 const mode=cli('mode','query').mode;
 if(!['HALF_OFFLINE','OFFLINE'].includes(mode))throw Error('仅采集本地模式工程，不切换用户设置');
 const stem=basename(file).slice(0,-6);
 if(!stem||/^\.+$/.test(stem))throw Error('工程文件名无效');
 const root=mkdtempSync(join(tmpdir(),'pinweave-')),scratch=join(root,stem);
 let id,opened=false,closed=false;
 const data=[];
 try{
   mkdirSync(scratch);
   const projectHash=inventory(file,scratch);
   const copy=join(scratch,basename(file));
   if(inventory(copy)!==projectHash||inventory(file)!==projectHash)throw Error('复制时源文件发生变化');
   const meta=decode(readFileSync(copy));
   const sheets=Object.values(meta.profile?.schematics??{});
   const chosen=names.map(name=>{
     const candidates=sheets.filter(s=>!name||s.name===name);
     if(candidates.length!==1||!candidates[0].uuid)throw Error('请选择唯一原理图。可选 '+sheets.map(s=>s.name).join(' / '));
     return candidates[0];
   });
   const old=cli('session','list').map(s=>s.sessionId);
   opened=true;
   const session=cli('open','--headless','--path',copy.replaceAll('\\','/'));
   if(!session.headless||!session.sessionId||!session.path||old.includes(session.sessionId)||resolve(session.path)!==copy)
     throw Error('未能确认新建的独立副本会话');
   id=session.sessionId;
   const doctor=cli('doctor');
   if(!doctor.connected||!doctor.versionMatch)throw Error('CLI 与编辑器未连接或版本不符');
   const ping='const p=await eda.dmt_Project.getCurrentProjectInfo();return p ? await eda.dmt_Project.waitForReady(p.uuid,15000) : false';
   const until=Date.now()+45000;
   while(!cli('invoke','--session',id,'--code',ping)){
     if(Date.now()>until)throw Error('工程未就绪');
     await new Promise(done=>setTimeout(done,450));
   }
   for(const doc of chosen){
     const pair=cli('invoke','--session',id,'--code-file',fileURLToPath(new URL('read-sheet.js',import.meta.url)).replaceAll('\\','/'),
       '--args',JSON.stringify({sheet:doc.name,expected:doc.uuid}),'--timeout','110000');
     if(pair.sheet!==doc.name||!pair.a||pair.a!==pair.b)throw Error('原理图不符或两次采集不一致');
     const sheet=parseNet(decode(pair.a));
     if(!dimensions(sheet).length)throw Error('导出没有有效端点');
     data.push({sheet,raw:pair.a,evidence:{mode:'live',editor:doctor.bridgeVersion,runMode:mode,
       name:basename(file),schematic:doc.name,pages:pair.pages,projectHash,sha256:digest(pair.a),contentSha256:contentDigest(pair.a),reads:2}});
   }
   if(inventory(file)!==projectHash||inventory(copy)!==projectHash)throw Error('采集期间工程内容发生变化');
 }finally{
   if(id){
     const end=cli('session','close','--session',id,'--destroy');
     closed=end.status==='closed'&&end.sessionId===id;
     if(!closed)throw Error('无法确认副本已关闭');
   }
   if((closed||!opened)&&dirname(scratch)===root&&dirname(root)===resolve(tmpdir())&&basename(root).startsWith('pinweave-')){
     rmSync(root,{recursive:true,maxRetries:3,retryDelay:200});
   }
 }
 return data;
}
