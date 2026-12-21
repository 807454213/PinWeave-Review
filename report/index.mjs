import {readFileSync,mkdirSync,writeFileSync,lstatSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assembly,wiringCsv} from './rows.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8').replaceAll('\r\n','\n');
const scriptOf=path=>read(path).replace(/^export function /gm,'function ');

// Only product source is executable. Data is embedded as inert JSON so that
// angle brackets, script endings, template text and line breaks stay literal.
export function renderReport(record){
  const data=JSON.stringify(record).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const script=["'use strict';",scriptOf('../judge.mjs'),scriptOf('rows.mjs'),read('diagram.js'),read('view.js')].join('\n');
  const hash=createHash('sha256').update(script).digest('base64');
  return read('template.html')
    .replace('SCRIPT_HASH',()=>hash)
    .replace('/*THEME*/',()=>read('theme.css'))
    .replace('/*VIEW*/',()=>script)
    .replace('/*RECORD*/',()=>data);
}

function reportFiles(record,raw){
  const r=record.original??record;
  const files=[['result.json',JSON.stringify(record,null,2)+'\n']];
  if(raw!==undefined)files.push(['netlist.json',raw]);
  if(Array.isArray(r.lines)){
    const table=assembly(record);
    if(r.lines.length)files.push(['input.csv',wiringCsv(r.lines)]);
    if(r.verification)files.push(['candidate.csv',wiringCsv(r.verification.lines)]);
    // Reserve the archived assembly CSV for an actual second process.
    if(table?.independentProcess&&table.lines.length)files.push(['assembly.csv',wiringCsv(table.lines)]);
    files.push(['index.html',renderReport(record)]);
  }
  return files;
}
const hashes=files=>Object.fromEntries(files.map(([name,data])=>[name,createHash('sha256').update(data).digest('hex')]));

export function saveReport(directory,record,raw){
  const files=reportFiles(record,raw);
  // Build everything before claiming the output directory. Never merge with
  // older exports or publish a viewer for failed acquisition/replay.
  mkdirSync(directory);
  for(const [name,content] of files)writeFileSync(join(directory,name),content,{flag:'wx'});
  return hashes(files);
}

// Rebuild derivatives only in memory. This checks consistency against the
// supplied JSON and this program version, not provenance or hardware safety.
export function verifyReport(directory){
  if(!directory||!lstatSync(directory).isDirectory())throw Error('请指定实际报告目录');
  const json=join(directory,'result.json');
  if(!lstatSync(json,{throwIfNoEntry:false})?.isFile())throw Error('缺少有效的 result.json');
  const snapshot=readFileSync(json),record=JSON.parse(snapshot.toString('utf8'));
  const r=record?.original??record;
  if(!Array.isArray(r?.lines)||![0,1,3].includes(r.code)||!r.source||!r.repair||!Array.isArray(r.pending))
    throw Error('result.json 不是线序镜验线报告');
  const files=reportFiles(record),actual=new Set(readdirSync(directory)),errors=[];
  for(const [name,data] of files){
    const file=join(directory,name);
    if(!actual.delete(name)){errors.push('缺少 '+name);continue}
    if(!lstatSync(file).isFile()){errors.push('非普通文件 '+name);continue}
    const bytes=readFileSync(file);
    if(!bytes.equals(Buffer.from(data))||(name==='result.json'&&!snapshot.equals(bytes)))errors.push('内容不一致 '+name);
  }
  for(const name of actual)errors.push('额外文件 '+name);
  if(errors.length)throw Error('报告与本版重建结果不一致。'+errors.join('。'));
  return {consistent:true,filesSha256:hashes(files)};
}
