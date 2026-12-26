// Inject B-end assembly errors into a confirmed offline snapshot. Every trial
// uses the production judge, including its lock anchors and joined-net checks.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {decode,digest,netSource} from './capture.mjs';
import {external} from './sources.mjs';
import {evaluatePair} from './judge.mjs';

const kinds=['open','duplicate','swap'];
const titles={open:'断开一根',duplicate:'一根改占另一脚',swap:'对调两根'};
const same=(a,b)=>a?.length===b.length&&b.every((pin,i)=>a[i]===pin);
const counts=()=>({conflict:0,pending:0,indistinguishable:0,restored:0});
const usage='node simulate.mjs <清单.json> [--recheck | --wire B1,B2,...] [--limit 每类上限] [--out 新目录]';

// Select the middle of equal-width rank intervals. No per-scenario array
// before sampling, no materialization of all permutations.
function* faults(kind,n,total,take){
  let i=0,start=0;
  for(let k=0;k<take;k++){
    const rank=Math.floor((k+0.5)*total/take);
    if(kind==='open'){yield [rank];continue}
    if(kind==='duplicate'){
      const from=Math.floor(rank/(n-1)),to=rank%(n-1);
      yield [from,to+(to>=from?1:0)];continue;
    }
    while(rank>=start+n-1-i){start+=n-1-i;i++}
    yield [i,i+1+rank-start];
  }
}

function trial(pair,base,kind,[i,j]){
  const map=base.slice();
  if(kind==='open')map[i]=null;
  if(kind==='duplicate')map[i]=map[j];
  if(kind==='swap')[map[i],map[j]]=[map[j],map[i]];
  const r=evaluatePair({...pair,override:map});
  const reason=r.repair.reason;
  if(!same(r.map,map))throw Error('注入线序与判定器读取不一致');
  if(kind!=='swap'&&(r.code!==1||reason!==kind.toUpperCase()||r.solution))
    throw Error('断线或重占未被正确拒绝');
  let restored=false;
  if(r.solution){
    // The reference permutation already works. A conflicting swap differs
    // by two pins, the smallest non-zero distance between permutations.
    // A *unique* verified optimum must be exactly that reference.
    const check=evaluatePair({...pair,override:r.solution});
    restored=check.code===0&&r.verification?.code===0&&same(r.solution,base)&&r.moves===2;
    if(!restored)throw Error('换位候选没有恢复到已验证基准');
  }
  const changes=map.flatMap((to,k)=>to===base[k]?[]:[{wire:r.lines[k].wire,from:base[k],to}]);
  const findings=r.lines.filter(l=>l.code!==0).map(l=>({wire:l.wire,reason:l.reason}));
  return {kind,changes,code:r.code,reason,findings,pending:r.pending,restored,
    locked:r.lockViolations?.map(l=>l.wire),joined:r.sharedNets?.map(g=>g.reason)};
}

export async function sweep(file,{recheck=false,wire,limit}={}){
  if(recheck&&wire!==undefined)throw Error('--recheck 与 --wire 不能并用');
  if(limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1||limit>100000))
    throw Error('--limit 需要 1 至 100000 的整数');
  const opts={live:false,wire};
  const original=await external(file,opts);
  const report={mode:'offline-fault-injection',id:original.id,manifestSha256:original.manifestSha256,
    source:original.source,baseline:recheck?'recheck':wire===undefined?'wires':'--wire',
    inputCode:original.code,inputReason:original.repair.reason,independent:original.independent};
  const stop=(code,message,pending=[])=>({...report,code,message,pending,executed:0});
  if(recheck&&!original.independent?.agrees)
    return stop(original.independent?.code||original.code||3,'缺少已复核且与方案一致的装配表，未注入故障。',original.pending);
  if(!recheck&&original.code!==0)
    return stop(original.code,'基准未通过，未注入故障。请核实清单，或显式选择已确认的装配表。',original.pending);

  // Bind the same immutable bytes for every override. The original B pins
  // remain the lock anchors even when using a different confirmed baseline.
  const bytes=readFileSync(file);
  if(digest(bytes)!==original.manifestSha256)throw Error('读取期间清单变化');
  const spec=decode(bytes);
  const port=key=>{
    const p=spec[key],data=netSource(resolve(dirname(file),p.netlist));
    if(data.evidence.sha256!==original.source[key].sha256)throw Error('读取期间网表变化 '+key);
    return {...p,sheet:data.sheet};
  };
  const pair={a:port('a'),b:port('b'),wires:spec.wires};
  const base=recheck?original.independent.map:original.map;
  const baseline=evaluatePair({...pair,override:base});
  if(baseline.code!==0||!same(baseline.map,base))throw Error('未能复现基准接法');
  const n=base.length,possible={open:n,duplicate:n*(n-1),swap:n*(n-1)/2};
  const cases=[],groups={},summary=counts(),reasons={};
  for(const kind of kinds){
    const total=possible[kind],cap=limit??(kind==='swap'&&n>32?Math.max(8,Math.floor(8192/n)):1024);
    const take=Math.min(total,cap);
    const group=groups[kind]={possible:total,executed:take,...counts()};
    for(const indexes of faults(kind,n,total,take)){
      const item=trial(pair,base,kind,indexes);
      cases.push(item);
      reasons[item.reason]=(reasons[item.reason]??0)+1;
      const label=item.code===1?'conflict':item.code===3?'pending':'indistinguishable';
      group[label]++;summary[label]++;
      if(item.restored){group.restored++;summary.restored++}
    }
  }
  const pins=baseline.lines.map(({wire,a,b,locked})=>({wire,a:a.pin,aNet:a.net,b:b.pin,bNet:b.net,locked}));
  const total=Object.values(possible).reduce((sum,n)=>sum+n,0);
  const attention=cases.filter(x=>x.code!==1);
  return {...report,code:0,baselineCode:0,baselineMap:base,pins,possible:total,executed:cases.length,
    exhaustive:cases.length===total,groups,summary,reasons,attention:attention.slice(0,20),cases};
}

// Keep externally supplied labels as literal text even in Markdown tables.
const literal=s=>String(s).replace(/[\r\n\t]/g,' ').replace(/[^\p{L}\p{N} .·:+/-]/gu,(c,i,t)=>{
  if(c==='_'&&/[\p{L}\p{N}]/u.test(t[i-1]??'')&&/[\p{L}\p{N}]/u.test(t[i+1]??''))return c;
  return '&#'+c.codePointAt(0)+';';
});
export function markdown(r){
  const rows=k=>{
    const g=r.groups[k];
    return '| '+[titles[k],g.executed+' / '+g.possible,g.conflict,g.pending,g.indistinguishable,g.restored].join(' | ')+' |';
  };
  const notes=r.cases.filter(x=>x.code!==1);
  const brief=x=>titles[x.kind]+' '+x.changes.map(c=>literal(c.wire)+' ('+literal(c.from)+' → '+literal(c.to??'断开')+')').join('、');
  return ['# 线序镜 · 离线故障仿真','',literal(r.id)+' · '+r.pins.length+' 针 · 基准 '+r.baseline+' · '+
    (r.exhaustive?'三类单故障全量枚举':'分层抽样，未覆盖全部组合')+'。','',
    '共试算 '+r.executed+' / '+r.possible+' 种接法。冲突中的 '+r.summary.restored+' 种已通过唯一候选回算到基准。','',
    ...(r.independent?.agrees===false?['**另附装配表与所选基准不符。** 本页仅以指定基准试算。','']:[]),
    '| 注入动作 | 已跑 / 可能 | 冲突 | 待核 | 声明无法区分 | 回算恢复 |','|---|---:|---:|---:|---:|---:|',...kinds.map(rows),'',
    '## 优先核对','',...(notes.length?notes.slice(0,20).map(x=>'- '+brief(x)+' · '+(x.code===0?'接法变了，声明仍相符。对照压接图核实线号。':'待核 '+literal(x.pending.join(', ')))):['本次已试的每个变更都触发了冲突。']),
    ...(notes.length>20?['','仅列前 20 项，详见同目录 simulation.json。']:[]),
    '','## 基准接线','','| 线号 | A 针 | A 网络 | B 针 | B 网络 | B 锁定 |','|---|---|---|---|---|---|',
    ...r.pins.map(p=>'| '+[p.wire,p.a,p.aNet,p.b,p.bNet,p.locked?'是':'否'].map(literal).join(' | ')+' |'),
    '','每个试验只改 B 端一次。完整记录见 simulation.json。仿真仅检查给定网表与接口声明，不包含波形、导通或上电实测。',''].join('\n');
}

async function main(){
  const {values,positionals}=parseArgs({options:{recheck:{type:'boolean'},wire:{type:'string'},
    limit:{type:'string'},out:{type:'string'},help:{type:'boolean'}},allowPositionals:true});
  if(values.help){console.log(usage);return}
  if(positionals.length!==1)throw Error(usage);
  if(values.limit!==undefined&&!/^[1-9]\d*$/.test(values.limit))throw Error('--limit 需要正整数');
  const r=await sweep(positionals[0],{...values,limit:values.limit===undefined?undefined:Number(values.limit)});
  if(values.out!==undefined&&r.code===0){
    mkdirSync(values.out);
    writeFileSync(join(values.out,'simulation.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});
    writeFileSync(join(values.out,'summary.md'),markdown(r),{flag:'wx'});
  }
  const {cases,pins,...summary}=r;
  console.log(JSON.stringify(summary,null,2));
  process.exitCode=r.code;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=2});
