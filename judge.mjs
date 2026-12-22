// Core functions are shared by the CLI and the browser. No fixture lookup here.
function requireFact(condition,message){if(!condition)throw Error(message)}
const nonempty=t=>typeof t==='string'&&t.trim().length>0;
const dict=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const pinKey=p=>{
  requireFact((nonempty(p)&&p===p.trim()) || (typeof p==='number'&&Number.isSafeInteger(p)),'针号必须是非空文本或整数');
  return String(p);
};
const own=(o,k)=>o!=null&&Object.hasOwn(o,k)?o[k]:undefined;
// One sorted index per net. Keep the on-demand closure outside parseNet so
// returning one connector cannot retain the entire original components object.
function terminal(ref,pin,net,group){
  let peers;
  return {ref,pin,net,get peers(){
    if(!peers){
      const id=ref+'.'+pin;
      peers=group?group.filter(other=>other!==id):[];
    }
    return peers;
  }};
}
export function parseNet(data){
  const refs=Object.create(null),points=new Map();
  requireFact(data?.components&&typeof data.components==='object','需要 JLCEDA components');
  for(const comp of Object.values(data.components)){
    const ref=comp?.props?.Designator;
    requireFact(nonempty(ref)&&!own(refs,ref),'重复或空位号 '+ref);
    const pins=refs[ref]=Object.create(null);
    if(comp.pinInfoMap==null)continue;
    requireFact(typeof comp.pinInfoMap==='object','无效 pinInfoMap');
    for(const [key,p] of Object.entries(comp.pinInfoMap)){
      const n=pinKey(p.number??(Array.isArray(comp.pinInfoMap)?null:key));
      requireFact(!own(pins,n),'重复针号 '+ref+'.'+n);
      const net=p.net??'';
      requireFact(typeof net==='string','无效网络名');
      if(nonempty(net)){
        if(!points.has(net))points.set(net,[]);
        points.get(net).push(ref+'.'+n);
      }
      pins[n]=terminal(ref,n,net,points.get(net));
    }
  }
  for(const group of points.values())group.sort();
  return refs;
}

// Dense shortest augmenting paths (Hungarian), O(n^3) time, O(n^2) space.
// Infinity is a forbidden edge. The equality graph detects another optimum
// by an alternating cycle without enumerating assignments.
export function minimumChange(cost){
  const n=cost.length;
  requireFact(cost.every(row=>row.length===n && row.every(x=>x===0||x===1||x===Infinity)),'非方阵或成本非法');
  const u=Array(n+1).fill(0),v=u.slice(),owner=u.slice(),prev=u.slice();
  for(let i=1;i<=n;i++){
    owner[0]=i;
    const seen=Array(n+1).fill(false),slack=Array(n+1).fill(Infinity);
    let j=0;
    do{
      seen[j]=true;
      const a=owner[j];
      let delta=Infinity,next=0;
      for(let k=1;k<=n;k++)if(!seen[k]){
        const reduced=cost[a-1][k-1]-u[a]-v[k];
        if(reduced<slack[k]){slack[k]=reduced;prev[k]=j}
        if(slack[k]<delta){delta=slack[k];next=k}
      }
      if(!Number.isFinite(delta))return null;
      for(let k=0;k<=n;k++){
        if(seen[k]){u[owner[k]]+=delta;v[k]-=delta}
        else slack[k]-=delta;
      }
      j=next;
    }while(owner[j]!==0);
    do{const back=prev[j];owner[j]=owner[back];j=back}while(j);
  }
  const assignment=new Array(n),edges=Array.from({length:n},()=>[]),degree=Array(n).fill(0);
  for(let j=1;j<=n;j++)assignment[owner[j]-1]=j-1;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    if(assignment[i]!==j&&cost[i][j]===u[i+1]+v[j+1]){
      const to=owner[j+1]-1;edges[i].push(to);degree[to]++;
    }
  }
  const queue=degree.flatMap((d,i)=>d===0?[i]:[]);
  for(let h=0;h<queue.length;h++)for(const dest of edges[queue[h]])if(--degree[dest]===0)queue.push(dest);
  return {cost:assignment.reduce((total,j,i)=>total+cost[i][j],0),assignment,tied:queue.length<n};
}

const isbus=x=>x==='bus';
const power=x=>x==='load'||x==='supply';
const within=(a,b)=>a[0]>=b[0]&&a[1]<=b[1];
const fatal=new Set(['POWER_GND','DIRECTION','SIGNAL','VOLTAGE','OPEN','DUPLICATE','LOCK_VIOLATION','SHARED_SHORT','RAIL_CONFLICT']);
const codeOf=reason=>reason==='OK'?0:fatal.has(reason)?1:3;
function range(value){
  if(value==null)return;
  requireFact(Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&value[0]>=0&&value[0]<=value[1],'电压范围无效');
}
function bind(port,missing){
  const sheet=port.sheet,rows=own(sheet,port.ref);
  requireFact(rows&&Object.keys(rows).length,'网表找不到带针脚的位号 '+port.ref);
  requireFact(dict(port.contracts??{}),'contracts 必须按网络名索引');
  const pins=Object.values(rows).map(pin=>{
    const rule=own(port.contracts,pin.net)??{};
    requireFact(dict(rule),'声明必须是对象');
    const {role,signal,drive,accept,pull,via=[],proof=[]}=rule;
    const tag=pin.ref+'.'+pin.pin;
    if(role!=null)requireFact(['ground','supply','load','out','in','bus'].includes(role),'无效角色 '+role);
    range(drive);range(accept);if(pull!==false)range(pull);
    if(!role || !nonempty(signal) || !pin.peers.length || !nonempty(pin.net))missing.add('NO_EVIDENCE:'+tag);
    if((['out','supply'].includes(role)&&!drive)||(['in','load','bus'].includes(role)&&!accept))missing.add('NO_RANGE:'+tag);
    if(isbus(role)&&pull==null)missing.add('PULL_UNKNOWN:'+tag);
    requireFact(Array.isArray(via)&&via.every(nonempty)&&Array.isArray(proof),'端点证据格式无效');
    const absent=via.filter(s=>!pin.peers.includes(s));
    for(const fact of proof){
      requireFact(nonempty(fact?.ref)&&nonempty(fact.net),'额外证据需提供位号、针号和网络');
      const key=pinKey(fact.pin);
      if(own(own(sheet,fact.ref),key)?.net!==fact.net)absent.push(fact.ref+'.'+key);
    }
    if(absent.length)missing.add('NO_EVIDENCE:'+absent.join(','));
    return {...pin,role,signal,drive,accept,pull,via,proof,absent};
  });
  return pins;
}
function compare(a,b){
  const x=a.role,y=b.role;
  if(!x||!y)return 'NO_EVIDENCE';
  if((x==='ground'&&power(y))||(y==='ground'&&power(x)))return 'POWER_GND';
  if(!nonempty(a.signal)||!nonempty(b.signal))return 'NO_EVIDENCE';
  if(a.signal!==b.signal)return 'SIGNAL';
  if(a.absent.length||b.absent.length||!a.peers.length||!b.peers.length)return 'NO_EVIDENCE';
  if(x==='ground'&&y==='ground')return 'OK';
  let source,limits;
  if(isbus(x)&&isbus(y)){
    if(a.pull==null||b.pull==null)return 'PULL_UNKNOWN';
    if(!a.pull&&!b.pull)return 'NO_PULLUP';
    if(a.pull&&b.pull)return 'MULTI_PULLUP';
    source=a.pull||b.pull;limits=[a.accept,b.accept];
  }else if((x==='supply'&&y==='load')||(x==='out'&&y==='in')){
    source=a.drive;limits=[b.accept];
  }else if((y==='supply'&&x==='load')||(y==='out'&&x==='in')){
    source=b.drive;limits=[a.accept];
  }else return x===y?'DIRECTION':'SIGNAL';
  if(!source||!limits.every(Boolean))return 'NO_RANGE';
  return limits.every(r=>within(source,r))?'OK':'VOLTAGE';
}
function indexOfPins(ps){return new Map(ps.map((p,i)=>[pinKey(p.pin),i]))}
// Same terminal count does not imply electrically separate wires. Merge only
// networks on the same board, then walk across the actual harness. Each distinct
// source net counts once even if it is routed through several pins.
function inspectJoinedNets(lines){
  const boards={A:new Map(),B:new Map()},edges=[];
  function vertex(side,p){
    const nets=boards[side];
    if(!nets.has(p.net))nets.set(p.net,{side,p,pins:new Set(),near:[],group:null});
    const v=nets.get(p.net);
    v.pins.add(p.ref+'.'+p.pin);
    return v;
  }
  for(const line of lines){
    if(!nonempty(line.a?.net)||!nonempty(line.b?.net))continue;
    const a=vertex('A',line.a),b=vertex('B',line.b);
    a.near.push(b);b.near.push(a);edges.push({a,b,line});
  }
  const groups=[];
  // Build components first, then preserve input order in their evidence.
  for(const {a} of edges)if(!a.group){
    const g={nodes:[],lines:[]},queue=[a];
    groups.push(g);a.group=g;
    for(let i=0;i<queue.length;i++)for(const other of queue[i].near){
      if(!other.group){other.group=g;queue.push(other)}
    }
  }
  for(const {a,b,line} of edges){
    for(const v of [a,b])if(!v.listed){v.group.nodes.push(v);v.listed=true}
    a.group.lines.push(line);
  }
  const issues=[];
  for(const g of groups){
    // One A net connected to one B net is fully covered by compare().
    if(g.nodes.length<3)continue;
    const ps=g.nodes.map(n=>n.p);
    const sources=ps.filter(p=>p.role==='supply'||p.role==='out');
    const rails=sources.filter(p=>p.role==='supply'&&p.drive);
    let lo=-Infinity,hi=Infinity;
    for(const p of rails){lo=Math.max(lo,p.drive[0]);hi=Math.min(hi,p.drive[1])}
    let reason;
    if(ps.some(p=>p.role==='supply')&&ps.some(p=>p.role==='ground'))reason='SHARED_SHORT';
    else if(lo>hi)reason='RAIL_CONFLICT';
    else if(sources.length>1)reason='SHARED_DRIVERS';
    else if(ps.filter(p=>isbus(p.role)&&p.pull).length>1)reason='SHARED_PULLUPS';
    else continue;
    const code=codeOf(reason);
    const nets=g.nodes.map(({side,p,pins})=>{
      const fact={side,net:p.net,pins:[...pins],role:p.role??null};
      if(p.drive)fact.drive=p.drive;
      if(p.pull!==undefined)fact.pull=p.pull;
      return fact;
    });
    issues.push({reason,code,nets,wires:g.lines.map(l=>l.wire)});
    for(const l of g.lines){
      if(l.code===0||(code===1&&l.code===3)){
        l.pairReason=l.reason;l.reason=reason;l.code=code;
      }
    }
  }
  return issues;
}
function recordJoinedNets(report,lines,pending){
  const issues=inspectJoinedNets(lines);
  if(issues.length)report.sharedNets=issues;
  for(const issue of issues)if(issue.code===3)pending.add(issue.reason);
}
// An offline trial can only permute the complete, already bound B endpoints.
// Never fabricate declarations from the wire labels, or turn a trial into proof.
export function replayTerminals(record,map){
  const {lines,repair}=record;
  requireFact(['ALIGNED','VERIFIED','TIED'].includes(repair.reason)&&lines.length>0&&
    lines.every(l=>l.a&&l.b)&&record.pending.every(p=>p==='TIED'),'当前证据或线束状态不支持试接');
  const terminals=new Map(lines.map(l=>[l.b.pin,l.b]));
  requireFact(Array.isArray(map)&&map.length===lines.length&&new Set(map).size===lines.length&&
    map.every(pin=>terminals.has(pin)),'试接端子必须一一对应');
  const tested=lines.map((line,i)=>{
    const b=terminals.get(map[i]);
    requireFact(!line.locked||line.b.pin===b.pin,'不能移动锁定端子');
    const reason=compare(line.a,b);
    return {...line,b,reason,code:codeOf(reason)};
  });
  const pending=new Set(tested.filter(l=>l.code===3).map(l=>l.reason));
  const trial={lines:tested,map:map.slice()};
  recordJoinedNets(trial,tested,pending);
  return {...trial,pending:[...pending],code:tested.some(l=>l.code===1)?1:pending.size?3:0};
}
const noRepair={
  SHARED_NET:'多根线在板内相连，需先复核整组网络。已暂停自动换位。',
  UNSAFE_CANDIDATE:'逐线匹配得到的候选在整束复核时发现共网风险。已撤回候选，尚不能判定有无其他可行接法。',
  OPEN:'存在缺线或未连接端，先补齐并核对通断。换位无法补出导线。',
  DUPLICATE:'端子重复占用，线束不是一一对应关系。请先纠正线表或压接。',
  UNKNOWN:'证据不足，不能确认换位方案。请先核对待核项。',
  TIED:'存在等价最少改动方案，需人工选择，不自动换线。',
  LOCKED:'锁定端子阻止可行换位。未解除锁定。',
  LOCK_VIOLATION:'所给接法移动了清单中锁定的 B 端。请核对线号与固定脚位，未执行自动换位。',
  INCOMPATIBLE:'声明的接口没有完整兼容匹配，仅调整端子无解。',
  ALIGNED:'原接已符合已知声明，无需移动端子。',
  VERIFIED:'唯一最小候选已逐线复验。'
};
export function evaluatePair(input){
  const {a,b,id='external'}=input,pending=new Set();
  const r={id,code:3,pending:[],lines:[],solution:null,verification:null,impossible:false,
    moves:null,changed:[],examined:0,method:'hungarian',map:[]};
  const finish=reason=>{
    r.pending=[...pending];r.repair={reason,message:noRepair[reason]};return r;
  };
  for(const [side,port] of Object.entries({a,b})){
    if(!nonempty(port.view))pending.add('view'+side.toUpperCase());
    if(!nonempty(port.source))pending.add('source'+side.toUpperCase());
  }
  const A=bind(a,pending),B=bind(b,pending),ai=indexOfPins(A),bi=indexOfPins(B);
  if(input.draft){
    pending.add('UNCONFIRMED_WIRES');r.blocked=true;
    const draft=finish('UNKNOWN');
    draft.repair.message='同号配对未经确认，请提供实际 wires 和两端声明。';
    return draft;
  }
  if(pending.has('viewA')||pending.has('viewB')){r.blocked=true;return finish('UNKNOWN')}
  if(input.before){
    const old=own(input.before.sheet,input.before.ref);
    requireFact(old,'基线位号不存在');
    r.before=Object.values(old);
    r.changed=B.filter(p=>own(old,p.pin)?.net!==p.net).map(p=>p.pin);
    r.removed=r.before.filter(p=>!bi.has(pinKey(p.pin))).map(p=>p.pin);
  }
  const {wires,override}=input;
  requireFact(Array.isArray(wires),'需要明确提供 wires');
  requireFact(override===undefined||(Array.isArray(override)&&override.length===wires.length),'端子数不符');
  const seen=new Set(),countsA=new Map(),countsB=new Map();
  const find=(pin,index)=>{
    if(pin===null)return null;
    const key=pinKey(pin);requireFact(index.has(key),'找不到针号 '+key);
    return key;
  };
  // A manual or independent table describes the observed B pins. A lock
  // always refers to the original manifest, including an explicitly open end.
  const joins=wires.map((w,i)=>{
    requireFact(nonempty(w.id)&&!seen.has(w.id),'线号缺失或重复');
    seen.add(w.id);
    requireFact(w.locked===undefined||typeof w.locked==='boolean','locked 应为布尔值');
    const a=find(w.a,ai),anchor=find(w.b,bi);
    const b=override===undefined?anchor:find(override[i],bi);
    if(a!==null)countsA.set(a,(countsA.get(a)||0)+1);
    if(b!==null)countsB.set(b,(countsB.get(b)||0)+1);
    return {id:w.id,a,b,locked:!!w.locked,anchor};
  });
  const duplicates=joins.some(w=>countsA.get(w.a)>1||countsB.get(w.b)>1);
  const open=joins.some(w=>w.a===null||w.b===null)||countsA.size!==A.length||countsB.size!==B.length;
  r.unconnected={a:[...ai.keys()].filter(k=>!countsA.has(k)),b:[...bi.keys()].filter(k=>!countsB.has(k))};
  const line=(w,q,first)=>{
    const p=A[ai.get(w.a)]??null;
    const reason=!p||!q?'OPEN':first&&(countsA.get(w.a)>1||countsB.get(w.b)>1)?'DUPLICATE':compare(p,q);
    return {wire:w.id,i:p?.pin??null,a:p,b:q,locked:w.locked,reason,code:codeOf(reason)};
  };
  r.map=joins.map(w=>B[bi.get(w.b)]?.pin??null);
  r.lines=joins.map(w=>line(w,B[bi.get(w.b)]??null,true));
  for(const l of r.lines)if(l.code===3)pending.add(l.reason);
  recordJoinedNets(r,r.lines,pending);
  for(const [i,w] of joins.entries())if(w.locked&&w.anchor!==w.b){
    (r.lockViolations??=[]).push({wire:w.id,expected:w.anchor,actual:w.b});
    const l=r.lines[i];
    l.lockedAt=w.anchor;
    if(l.code!==1){
      l.pairReason??=l.reason;l.reason='LOCK_VIOLATION';l.code=codeOf(l.reason);
    }
  }
  r.code=duplicates||open||r.lines.some(l=>l.code===1)?1:pending.size?3:0;
  if(duplicates||open)return finish(duplicates?'DUPLICATE':'OPEN');
  if(r.lockViolations)return finish('LOCK_VIOLATION');
  if(r.sharedNets)return finish('SHARED_NET');
  if(pending.size)return finish('UNKNOWN');
  if(r.code===0){r.moves=0;return finish('ALIGNED')}
  const matrix=joins.map(w=>B.map(q=>compare(A[ai.get(w.a)],q)));
  r.examined=joins.length*B.length;
  const solve=(unknown=false,unlock=false)=>minimumChange(matrix.map((row,i)=>row.map((reason,j)=>{
    const move=Number(joins[i].b!==pinKey(B[j].pin));
    if(move&&joins[i].locked&&!unlock)return Infinity;
    return reason==='OK'||(unknown&&codeOf(reason)===3)?move:Infinity;
  })));
  const result=solve();
  if(!result){
    if(solve(true)){pending.add('UNKNOWN_ROUTE');return finish('UNKNOWN')}
    r.impossible=true;
    return finish(joins.some(w=>w.locked)&&solve(false,true)?'LOCKED':'INCOMPATIBLE');
  }
  r.moves=result.cost;
  if(result.tied){pending.add('TIED');return finish('TIED')}
  const maybe=solve(true);
  if(maybe.cost<result.cost||(maybe.cost===result.cost&&maybe.tied)){
    pending.add('UNKNOWN_ROUTE');r.moves=null;return finish('UNKNOWN');
  }
  const lines=joins.map((w,i)=>line(w,B[result.assignment[i]],false));
  // Global net constraints are not costs on independent assignment edges.
  // Reject a risky optimum without claiming all other routings are impossible.
  const issues=inspectJoinedNets(lines);
  if(issues.length){
    r.moves=null;r.candidateIssues=issues;
    for(const issue of issues)if(issue.code===3)pending.add(issue.reason);
    return finish('UNSAFE_CANDIDATE');
  }
  r.solution=result.assignment.map(j=>B[j].pin);
  requireFact(new Set(r.solution).size===A.length&&lines.every(l=>l.code===0),'候选复验失败');
  r.verification={lines,code:0};
  return finish('VERIFIED');
}
