import {readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {resolve,dirname,extname,relative,sep} from 'node:path';
import {capture,decode,digest,netSource} from './capture.mjs';
import {evaluatePair} from './judge.mjs';
import {load} from './load.mjs';
import {scan} from './samples.mjs';
import {fileURLToPath} from 'node:url';

const local=name=>fileURLToPath(new URL(name,import.meta.url));
export const json=f=>decode(readFileSync(f));
function route(text){
  if(text===undefined)return;
  if(!text.trim())throw Error('端子表为空');
  return text.split(',').map(s=>s.trim()==='-'?null:s.trim());
}
async function collect(items,opts){
  const result={},groups=new Map();
  for(const [key,port] of Object.entries(items)){
    if(opts.live){
      if(!port.project)throw Error('--live 缺少工程 '+key+'，不会使用归档网表');
      if(!groups.has(port.project))groups.set(port.project,[]);
      groups.get(port.project).push([key,port.schematic]);
    } else {
      if(!port.netlist)throw Error('缺少网表 '+key+'。读取工程需显式 --live');
      result[key]=netSource(port.netlist);
    }
  }
  for(const [path,group] of groups){
    const results=await capture(path,group.map(([,s])=>s),opts.eda);
    group.forEach(([k],i)=>{result[k]=results[i]});
  }
  return result;
}
function verifyTable(result,independent,evaluate,manual){
  if(manual){
    result.wireSource='--wire';
    if(result.repair.reason==='ALIGNED')result.repair.message='指定线序符合已知声明，无需移动端子。';
  }
  const expected=result.solution??(result.code===0?result.map:null);
  if(independent===undefined)return result;
  if(!expected){
    result.recheckSkipped={reason:result.repair.reason,
      message:'已提供装配表，但'+(manual?'指定线序':'原接')+'未通过且没有可确认的唯一候选，未执行复验。请先解决接线问题。'};
    return result;
  }
  if(!Array.isArray(independent)||independent.some(p=>!Number.isSafeInteger(p)&&
    (typeof p!=='string'||!p.trim()||p!==p.trim()||p==='-'||p.includes(','))))
    throw Error('独立复验表必须为无分隔符的端子编号数组');
  if(independent.length!==result.lines.length)throw Error('独立复验表长度不符');
  const checked=evaluate(independent);
  result.independent={map:checked.map,code:checked.code,agrees:checked.code===0&&expected.every((p,i)=>p===checked.map[i])};
  // Preserve the conflicting table's own evidence. A matching table already
  // has identical rows in verification.lines (or the aligned original).
  if(!result.independent.agrees){
    const {lines,pending,unconnected,sharedNets,lockViolations}=checked;
    result.tableDetail={lines,pending,unconnected,sharedNets,lockViolations};
  }
  return result;
}
export async function sample(id,opts){
  const settings=opts.settings?json(opts.settings):{};
  const db=opts.live?{...json(local('catalog.json')),retained:json(local('retained.json'))}:load();
  if(!Object.hasOwn(db.cases,id))throw Error('无此样例。外部输入请用 check');
  if(!settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).some(k=>!Object.hasOwn(db.basis,k)))throw Error('无效的练习参数');
  const c=db.cases[id],keys=[...new Set([c.a,c.b,c.before])];
  let source={};
  if(opts.live){
    const project=local('eda/PinWeave-Bench-1221.eprj3');
    const captured=await collect(Object.fromEntries(keys.map(k=>[k,{project,schematic:k}])),opts);
    db.sheets={};
    for(const k of keys){db.sheets[k]=captured[k].sheet;source[k]=captured[k].evidence}
  }else for(const k of keys)source[k]={mode:'json',name:k,sha256:db.records[k].netSha256};
  const evaluate=w=>scan(db,id,settings,w);
  return {...verifyTable(evaluate(route(opts.wire)),db.retained[id],evaluate,opts.wire!==undefined),config:c,source};
}
// Leave facts that cannot be obtained from the selected nets explicitly blank.
// Keep the observed pins in stdout, not as a second source of truth in the file.
function writeTemplate(filename,items,source){
  const spec={},pins={};
  for(const [k,t] of Object.entries(items)){
    const ref=t.ref,key=source[k].mode==='live'?'project':'netlist';
    const path=relative(dirname(resolve(filename)),t[key]).split(sep).join('/');
    pins[k]=Object.values(t.sheet[ref]);
    const nets=new Set(pins[k].map(p=>p.net).filter(n=>n.trim()));
    const contracts=Object.fromEntries([...nets].map(n=>[n,{role:null,signal:null}]));
    spec[k]={[key]:path,schematic:source[k].schematic,ref,view:null,source:null,contracts};
  }
  spec.wireDraft=pins.a.map(p=>({id:null,a:p.pin,b:null}));
  writeFileSync(filename,JSON.stringify(spec,null,2)+'\n',{flag:'wx'});
  return {pins,next:'核实两端声明、观察面和实际线表后，填写 wireDraft 并改名为 wires。装配表仅按独立依据另填。'};
}
export async function external(filename,opts){
  if(opts.template!==undefined){
    if(filename!==undefined||opts.out!==undefined||opts.wire!==undefined||!opts.a||!opts.b)
      throw Error('--template 只接受两端输入，不能同时提供清单、--out 或 --wire');
    if(extname(opts.template).toLowerCase()!=='.json')throw Error('--template 需要新的 .json 文件名');
    if(lstatSync(opts.template,{throwIfNoEntry:false}))throw Error('请指定新的清单文件，不覆盖已有文件');
  }
  const bytes=filename?readFileSync(filename):null;
  const spec=bytes?decode(bytes):{},base=filename?dirname(resolve(filename)):process.cwd();
  if(!spec||typeof spec!=='object'||Array.isArray(spec))throw Error('无效接口清单');
  const items={};
  for(const side of (spec.before?['a','b','before']:['a','b'])){
    const p=spec[side]||{},override=opts[side];
    const path=k=>p[k]?resolve(base,p[k]):undefined;
    const record={ref:opts['ref-'+side]??p.ref,view:p.view,contracts:p.contracts,source:p.source,
      netlist:path('netlist'),project:path('project'),schematic:opts['sheet-'+side]??p.schematic};
    if(override){
      const isProject=extname(override).toLowerCase()==='.eprj3';
      if(isProject!==!!opts.live)throw Error('输入类型不符，.eprj3 仅可配合 --live');
      record[isProject?'project':'netlist']=resolve(override);
    }
    if(!record.ref)throw Error('需要提供位号 ref-'+side);
    items[side]=record;
  }
  const data=await collect(items,opts),source={};
  for(const [k,d] of Object.entries(data)){
    items[k].sheet=d.sheet;source[k]=d.evidence;
    if(!Object.hasOwn(d.sheet,items[k].ref))throw Error('网表找不到位号 '+items[k].ref);
  }
  const order=Object.keys(items.a.sheet[items.a.ref]);
  const suggested=order.map(a=>({id:a,a,b:Object.hasOwn(items.b.sheet[items.b.ref],a)?a:null}));
  const draft=spec.wires===undefined;
  if(draft&&opts.wire!==undefined)throw Error('请先用 wires 确认线号与 A 端顺序，再用 --wire 指定 B 端');
  const wires=draft?[]:spec.wires;
  if(!Array.isArray(wires))throw Error('wires 必须是数组');
  const evaluate=override=>evaluatePair({...items,id:spec.id,wires,draft,override});
  const r=verifyTable(evaluate(route(opts.wire)),spec.recheck,evaluate,opts.wire!==undefined);
  if(opts.template!==undefined)r.template=writeTemplate(opts.template,items,source);
  const evidence=Object.fromEntries(Object.entries(items).map(([k,p])=>[k,{ref:p.ref,source:p.source,view:p.view}]));
  return {...r,source,evidence,scope:spec.scope,manifestSha256:bytes?digest(bytes):null,draft:draft?suggested:undefined};
}
export async function inspect(file,opts){
  const key=opts.live?'project':'netlist';
  if(!file||opts.live!==(extname(file).toLowerCase()==='.eprj3'))throw Error('inspect 需要 JSON，或 --live 加 .eprj3');
  const {port}=await collect({port:{[key]:resolve(file),schematic:opts.sheet}},opts);
  if(opts.ref&&!Object.hasOwn(port.sheet,opts.ref))throw Error('未找到位号 '+opts.ref);
  return {source:port.evidence,pins:opts.ref?port.sheet[opts.ref]:port.sheet,raw:port.raw};
}
