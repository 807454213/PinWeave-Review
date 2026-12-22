const $=id=>document.getElementById(id);
const node=(tag,style='',value='')=>{
  const el=document.createElement(tag);
  el.className=style;
  el.textContent=String(value);
  return el;
};
function button(label,action,style=''){
  const el=node('button',style,label);
  el.type='button';el.onclick=action;return el;
}
const record=JSON.parse($('record').textContent);
const orig=record.original??record;
const table=assembly(record);
const expected=orig.solution??orig.map;
const manual=orig.wireSource==='--wire';
const checkedLabel=manual?'指定线序':'原接';
const stages={original:manual?checkedLabel:'原接线',candidate:'换位方案',assembly:'装配表',trial:'手动试接'};
const sources=Object.entries(orig.source);
const inputMode=sources.every(([,s])=>s.mode==='live')?'工程实时采集':'离线网表';
const tone=c=>({0:'ok',1:'bad',3:'maybe'})[c]??'maybe';
const roleName={ground:'地',supply:'供电',load:'受电',out:'输出',in:'输入',bus:'总线'};
const reasonNames={OK:'相符',OPEN:'缺线',DUPLICATE:'重复占脚',DIRECTION:'方向冲突',SIGNAL:'信号冲突',
  LOCK_VIOLATION:'锁定冲突',
  POWER_GND:'电源接地',VOLTAGE:'电压超限',NO_RANGE:'缺少电压',NO_EVIDENCE:'证据缺失',
  SHARED_SHORT:'共网接地',RAIL_CONFLICT:'电源并接',SHARED_DRIVERS:'多驱动待核',SHARED_PULLUPS:'多上拉待核',
  PULL_UNKNOWN:'上拉待核',NO_PULLUP:'缺少上拉',MULTI_PULLUP:'多处上拉'};
const netTitles={SHARED_SHORT:'供电经线束接地',RAIL_CONFLICT:'并接电源的电压区间无交集',
  SHARED_DRIVERS:'多个驱动端接入同一网络',SHARED_PULLUPS:'多处上拉接入同一网络'};
const netNotes={SHARED_SHORT:'板内连通使供电与地相连，不能按此接线。',
  RAIL_CONFLICT:'两路或更多电源经板内网络相连，输出范围没有共同区间。请先隔离电源并核对供电路径。',
  SHARED_DRIVERS:'请核对各输出端能否并联，电压范围有交集也不代表可并联。',
  SHARED_PULLUPS:'请核对各处上拉的电源、电阻和总线负载。'};
const reasonName=l=>reasonNames[l.reason]??l.reason;
const endpoint=p=>p?p.ref+'.'+p.pin:'未连接';
const lockedPin=pin=>pin===null?'未连接':(rightPort.ref??'B')+'.'+pin;
const lockNote=(anchor,pin)=>'B 端锁定在 '+lockedPin(anchor)+'，本次为 '+lockedPin(pin)+'。';
const volts=v=>v?(v[0]===v[1]?String(v[0]):v.join('–'))+' V':'待核';
const factsFor=side=>{
  const part=side.toUpperCase();
  return orig.evidence?.[side]??{ref:orig.v?.['ref'+part],view:orig.v?.['view'+part],source:orig.v?.['source'+part]};
};
const leftPort=factsFor('a'),rightPort=factsFor('b');
const formatPending=item=>{
  const [k,...tail]=item.split(':');
  const missing={viewA:'A 端针 1 与观察面',viewB:'B 端针 1 与观察面',sourceA:'A 端资料版本',sourceB:'B 端资料版本',
    UNCONFIRMED_WIRES:'实际线序未确认',UNKNOWN_ROUTE:'存在证据不足的替代接法',TIED:'最少改动方案不唯一'};
  return (missing[k]??reasonNames[k]??k)+(tail.length?'（'+tail.join(':')+'）':'');
};
function domain(p){
  if(!p)return '端子未接';
  const type=roleName[p.role]??'角色待核';
  if(p.role==='ground')return '公共参考地';
  if(p.role==='bus')return '总线 '+volts(p.accept)+' · '+(p.pull===false?'无板载上拉':'上拉 '+volts(p.pull));
  return type+' '+volts(p.drive??p.accept);
}
function explain(l){
  const {a,b}=l;
  if(Object.hasOwn(netNotes,l.reason))return (l.pairReason==='OK'?'单线相符，但整束复核发现风险。':'')+netNotes[l.reason];
  switch(l.reason){
    case 'OPEN':return '有端子未连接，先复核通断和线表。';
    case 'DUPLICATE':return '多根线占用同一端子，须核实压接位置。';
    case 'LOCK_VIOLATION':return (l.pairReason==='OK'?'单线电气相符。':'')+'这根线的固定脚位与清单不符，请先核对装配约束。';
    case 'POWER_GND':return '供电与地直接相连，不能按此接线。';
    case 'DIRECTION':return a.role==='out'?'两端均为输出，存在驱动冲突。':a.role==='in'?'两端均为输入，缺少驱动。':'两端角色相同，驱动与接收方向不匹配。';
    case 'SIGNAL':return '功能或方向不匹配。'+(a.signal||'未知')+' 与 '+(b.signal||'未知')+'。';
    case 'VOLTAGE':return '驱动或上拉区间未完全落在允许范围内。';
    case 'NO_RANGE':return '缺少驱动或受电范围，不能仅凭网名判断。';
    case 'NO_EVIDENCE':return '缺少功能声明、同网端点或附加证据。';
    case 'NO_PULLUP':return '两端均未声明有效上拉，需检查外部上拉。';
    case 'PULL_UNKNOWN':return '请确认两端上拉是否存在及其电压范围。';
    case 'MULTI_PULLUP':return '两端均有上拉，请复核上拉电源与等效阻值。';
    case 'OK':return '本线符合当前声明。整束判断还取决于其余端子和证据。';
    default:return '请核对本线的原始判定记录。';
  }
}
const diffs=table?table.map.flatMap((pin,i)=>pin===expected[i]?[]:[i]):[];
const movable=orig.lines.flatMap((l,i)=>l.locked?[]:[i]);
const allowTrial=['ALIGNED','VERIFIED','TIED'].includes(orig.repair.reason)&&movable.length>=2;
const views={original:orig};
if(orig.verification)views.candidate={...orig.verification,pending:[],map:orig.solution};
if(table)views.assembly=table;
if(allowTrial)views.trial=replayTerminals(orig,orig.map);
let mode='original',selected=-1,expanded=-1;
const stage=()=>views[mode];
const showFlag=(label,code)=>node('span','flag '+tone(code),label);
const mismatch=()=>mode==='assembly'&&!table.agrees;
const abnormal=(l,i)=>l.code!==0||(mode==='assembly'&&diffs.includes(i));
const firstIssue=()=>stage().lines.findIndex(abnormal);
function renderHeader(){
  const id=orig.config?orig.id+' · '+orig.config.title:orig.id;
  const pair=(leftPort.ref??'A')+' → '+(rightPort.ref??'B');
  $('title').textContent=id&&id!=='external'?id:pair+' 线束核对';
  document.title='线序镜 · '+$('title').textContent;
  $('context').replaceChildren(node('span','',inputMode),node('span','',pair),node('span','',checkedLabel+'退出码 '+orig.code));
  if(manual)$('warnings').append(node('div','alert maybe','本次按 --wire 指定的 B 端线序核对，原始输入未改动。'));
  $('left').textContent='A 端 · '+(leftPort.ref||'待核');
  $('right').textContent='B 端 · '+(rightPort.ref||'待核');
  if(table&&!table.agrees){
    const names=diffs.slice(0,5).map(i=>orig.lines[i].wire+' 应接 '+expected[i]+'，表列 '+table.map[i]);
    const warn=node('div','alert bad','装配表不一致，暂不按表装配。'+names.join('。')+(diffs.length>5?' 等 '+diffs.length+' 处':''));
    $('warnings').append(warn);
  }
  if(orig.pending.length){
    $('warnings').append(node('div','alert maybe','待核 · '+orig.pending.map(formatPending).join('、')));
  }
  for(const [name,view] of Object.entries(views)){
    const btn=button(stages[name],()=>switchStage(name));btn.dataset.mode=name;
    if(name!=='trial'){
      const badge=name==='assembly'&&!table.agrees?'不一致':view.code===0?'相符':view.code===1?'冲突':'待核';
      btn.append(node('span','shade '+tone(name==='assembly'&&!table.agrees?1:view.code),badge));
    }
    $('stages').append(btn);
  }
}

function renderNetIssues(box,groups,rejected=false){
  for(const g of groups??[]){
    const panel=node('section','joined '+tone(g.code));
    const label=(rejected?'已拦截的候选':'整束连通')+' · '+reasonNames[g.reason];
    panel.setAttribute('aria-label',label);
    panel.append(node('strong','',label),node('div','',g.wires.join(' + ')));
    for(const n of g.nets){
      const voltage=n.drive?volts(n.drive):n.pull?'上拉 '+volts(n.pull):'';
      const row=node('div','netRow');
      row.append(node('code','',n.side+' · '+n.net),node('span','',[n.pins.join('、'),voltage].filter(Boolean).join('  ')));
      panel.append(row);
    }
    box.append(panel);
  }
}
function renderDecision(){
  const r=stage(), original=mode==='original';
  const faults=r.lines.filter(l=>l.code===1).length,ok=r.lines.filter(l=>(l.pairReason??l.reason)==='OK').length;
  const issue=r.sharedNets?.find(g=>g.code===1)??r.sharedNets?.[0];
  const titleFault={OPEN:'存在未接端子',DUPLICATE:'端子重复占用',LOCKED:'锁定端子阻止换位',INCOMPATIBLE:'仅换端子无解',TIED:'存在同优解',
    SHARED_NET:netTitles[issue?.reason],UNSAFE_CANDIDATE:'换位候选未通过整束复核',LOCK_VIOLATION:'锁定脚位与清单不符'};
  const label=node('div','stageLabel');
  const kind={original:stages.original,candidate:'计算候选',assembly:table?.independentProcess?'另进程复验':'同进程核表',trial:'试接模拟'}[mode];
  label.append(showFlag(kind+' · '+(mode==='trial'?'仅本页':'码 '+r.code),mismatch()?1:r.code));
  if(r.lines.length)label.append(node('small','',(issue||r.lockViolations?'仅看单线相符 ':'逐线相符 ')+ok+' / '+r.lines.length));
  let title=r.code===3?'证据不足，暂缓接线':r.code===0?checkedLabel+'符合声明':faults+' 根线冲突';
  let note=orig.repair.message;
  const moves=[];
  if(original){
    title=titleFault[orig.repair.reason]??title;
    if(orig.solution){
      note='固定 A 端，B 端最少移动 '+orig.moves+' 个端子。候选已逐线重算。';
      orig.lines.forEach((l,i)=>{if(orig.solution[i]!==orig.map[i])moves.push([i,orig.map[i]+' → '+orig.solution[i]])});
    }else if(orig.blocked){
      title=orig.draft?'尚未确认实际线序':'针号基准不足';
      note=orig.draft?'请提供 wires 线表和两端声明。同号草案未参与检查。':'请核实插合面与针 1 标记，本次未建立配对。';
    }else if(orig.repair.reason==='INCOMPATIBLE'&&r.lines.some(l=>l.reason==='VOLTAGE')){
      note='存在电压冲突。请核对供电或接口规格，当前约束下没有兼容的端子排列。';
    }
  }else if(mode==='candidate'){
    title='候选接法符合声明';
    note='移动 B 端 '+orig.moves+' 个端子后逐线重算。'+checkedLabel+'退出码仍为 '+orig.code+'，没有改写工程。';
  }else if(mode==='assembly'){
    title=table.agrees?(table.independentProcess?'独立复验通过':'装配表逐线相符'):'装配表未通过';
    note=table.independentProcess?'另起进程重读相同来源，按提供的装配表核对。':'使用同一次读取的数据核对装配表，未另起进程。';
    if(!table.agrees){
      note+='请先核对表中接法与预期的差异。';
      for(const i of diffs)moves.push([i,'表列 '+table.map[i]+' · 预期 '+expected[i]]);
    }
  }else{
    title=r.code===0?'试接符合声明':r.code===3?'试接仍有待核项':faults+' 根线冲突';
    note='本页试接移动了 '+r.map.filter((p,i)=>p!==orig.map[i]).length+' 个端子。仅按原有证据重算，未执行独立采集。';
  }
  const box=$('decision');
  box.replaceChildren(label,node('h2','',title),node('p','',note));
  for(const {wire,expected,actual} of r.lockViolations??[]){
    const row=node('section','joined bad');
    row.append(node('strong','','锁定冲突 · '+wire),node('div','',lockNote(expected,actual)));
    box.append(row);
  }
  renderNetIssues(box,r.sharedNets);
  if(original)renderNetIssues(box,orig.candidateIssues,true);
  if(moves.length){
    const list=node('ul','moves');
    for(const [i,change] of moves){
      const item=node('li');
      item.append(button(orig.lines[i].wire,()=>chooseWire(i,true)),node('code','',change));
      list.append(item);
    }
    box.append(list);
  }
  const gaps=['a','b'].flatMap(k=>r.unconnected?.[k]?.length?[k.toUpperCase()+' 端空脚 '+r.unconnected[k].join('、')]:[]);
  if(gaps.length)box.append(node('p','',gaps.join(' · ')));
  if(orig.changed?.length||orig.removed?.length){
    box.append(node('small','',[orig.changed.length?'B 端变更 '+orig.changed.join('、')+' 脚':'',orig.removed.length?'移除 '+orig.removed.join('、')+' 脚':''].filter(Boolean).join(' · ')));
  }
  if(original||mode==='candidate'){
    const status=!table?(orig.recheckSkipped?.message??'未执行装配表复验'):!table.agrees?'装配表有差异':table.independentProcess?'装配表 · 另进程复验通过':'装配表 · 同进程核对相符';
    box.append(node('small',table&&!table.agrees?'bad shade':'',status));
  }
  const actions=node('div','actions');
  function show(next){
    switchStage(next);
    if($('stages').getBoundingClientRect().top<0)$('stages').scrollIntoView({block:'start'});
    $('stages').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  if(original&&orig.solution)actions.append(button('查看换位方案 →',()=>show('candidate'),'action'));
  else if(mode==='candidate'&&table)actions.append(button('对照装配表 →',()=>show('assembly'),'action'));
  else if(!original)actions.append(button('返回'+stages.original,()=>show('original'),'quiet'));
  else actions.append(button('核对输入依据 ↓',openSources,'link'));
  box.append(actions);
}

function portEvidence(p,side,full){
  const part=node('div','port');
  part.append(node('b','',side+' · '+endpoint(p)));
  if(!p)return part;
  part.append(node('code','',p.net||'网络未命名'),node('small','',domain(p)));
  part.append(node('small','','同网 '+(p.peers?.join('、')||'未找到')));
  if(full){
    if(p.signal)part.append(node('small','','功能 '+p.signal));
    if(p.via?.length)part.append(node('small','','要求端点 '+p.via.join('、')));
    for(const proof of p.proof??[])part.append(node('small','','核对 '+endpoint(proof)+' → '+proof.net));
    if(p.absent?.length)part.append(node('small','bad shade','欠缺 '+p.absent.join('、')));
  }
  return part;
}
function lineEvidence(l,full=false){
  const ports=node('div','endpoints');
  ports.append(portEvidence(l.a,'A',full),portEvidence(l.b,'B',full));
  return ports;
}
function renderFocus(){
  const l=stage().lines[selected],panel=$('focus');
  panel.hidden=!l;
  if(!l)return;
  const label=node('div','focusHead');
  label.append(node('strong','',l.wire),showFlag(reasonName(l),l.code));
  panel.replaceChildren(label,lineEvidence(l),node('p','explain',explain(l)));
  if(Object.hasOwn(l,'lockedAt')){
    panel.append(node('small','shade bad',lockNote(l.lockedAt,l.b?.pin??null)));
    return;
  }
  if(l.locked)panel.append(node('small','','该线的 B 端已锁定。'));
  if(mode!=='original'&&l.b?.pin!==orig.map[selected]){
    panel.append(node('small','','B 端从 '+orig.map[selected]+' 脚移至 '+l.b.pin+' 脚。'));
  }
  if(mode==='assembly'&&diffs.includes(selected)){
    panel.append(node('small','shade bad','表中 '+table.map[selected]+' 脚，预期 '+expected[selected]+' 脚。'));
  }
}
function draw(scrollToWire=false){
  const r=stage();
  $('chartType').textContent=stages[mode];
  const chart=$('diagram');
  if(!r.lines.length){
    const msg=node('div','blank');
    msg.append(node('b','','未绘制线序图'),node('div','',orig.repair.message));
    chart.replaceChildren(msg);
  }else{
    const oldTop=chart.scrollTop;
    drawHarness(chart,r.lines,r.unconnected,selected,i=>chooseWire(i,false));
    chart.scrollTop=oldTop;
    if(scrollToWire){
      const pad=chart.querySelector('.a[aria-pressed=true]')??chart.querySelector('[aria-pressed=true]');
      if(pad)chart.scrollTop=pad.offsetTop-chart.clientHeight/2+pad.clientHeight/2;
    }
  }
  const legend=$('legend');legend.replaceChildren();
  for(const code of [1,3,0]){
    const count=r.lines.filter(l=>l.code===code).length;
    if(count)legend.append(node('span',tone(code),({1:'× 冲突 ',3:'? 待核 ',0:'✓ 相符 '})[code]+count));
  }
  const active=r.lines[selected];
  $('counter').textContent=active?active.wire+' · '+(active.a?.pin??'空')+' → '+(active.b?.pin??'空'):'未建立映射';
  // A long cable can span more than the full scroll area. Keep both ends
  // available without moving other wires or guessing from a clipped net name.
  const jump=$('jump');jump.replaceChildren();
  jump.hidden=!active||!(r.lines.length>8||[active.a,active.b].some(p=>p?.net.length>8||p?.pin.length>4));
  if(!jump.hidden)for(const side of ['a','b']){
    const p=active[side],label=side.toUpperCase()+' · '+endpoint(p);
    const locate=button(label,()=>{
      const pad=chart.querySelector('.'+side+'[aria-pressed=true]');
      if(pad){
        chart.scrollTop=pad.offsetTop-chart.clientHeight/2+pad.clientHeight/2;
        pad.focus({preventScroll:true});
      }
    });
    locate.disabled=!p;
    if(p)locate.append(node('span','',p.net||'网络未命名'));
    jump.append(locate);
  }
  renderFocus();
}
function chooseWire(i,reveal){
  selected=i;draw(reveal);
  const selectedPad=$('diagram').querySelector('.a[aria-pressed=true]')??$('diagram').querySelector('[aria-pressed=true]');
  if(reveal)selectedPad?.scrollIntoView({block:'nearest'});
  if(!reveal)selectedPad?.focus({preventScroll:true});
}
function renderGrid(printing=false){
  const r=stage(),grid=$('grid'),term=printing?'':$('search').value.toLowerCase().trim();
  const issues=!printing&&$('issues').checked;
  $('evidence').hidden=!r.lines.length;
  $('csv').disabled=!r.lines.length;
  grid.replaceChildren();
  const head=node('div','head');
  for(const t of ['线号','A 端 / 同网','B 端 / 同网','接口声明','判定'])head.append(node('span','',t));
  grid.append(head);
  let count=0;
  for(const [i,l] of r.lines.entries()){
    if(issues&&!abnormal(l,i))continue;
    const tags=[l.wire,l.reason,reasonName(l),...[l.a,l.b].flatMap(p=>p?[endpoint(p),p.net,p.signal,...p.peers]:[])];
    if(term&&!tags.join(' ').toLowerCase().includes(term))continue;
    count++;
    const row=button('',()=>{
      expanded=expanded===i?-1:i;
      selected=i;draw(true);renderGrid();
      $('grid').querySelector('[data-line="'+i+'"]')?.focus({preventScroll:true});
    },'lineRow');
    row.dataset.line=String(i);row.setAttribute('aria-expanded',String(i===expanded));
    const display=p=>{
      const cell=node('span');
      cell.append(node('code','',endpoint(p)+(p?'  '+p.net:'')),node('small','',p?.peers.join(' · ')||'—'));
      return cell;
    };
    const id=node('span','wireId',l.wire);
    if(Object.hasOwn(l,'lockedAt'))id.append(node('small','shade bad','锁定冲突'));
    else if(l.locked)id.append(node('small','','已锁定'));
    const hint=node('span','hint',domain(l.a));hint.append(node('small','',domain(l.b)));
    row.append(id,display(l.a),display(l.b),hint,showFlag(reasonName(l),l.code));
    grid.append(row);
    if(i===expanded&&!printing){
      const more=node('div','expand');
      more.append(lineEvidence(l,true),node('p','',explain(l)));
      if(Object.hasOwn(l,'lockedAt'))more.append(node('p','shade bad',lockNote(l.lockedAt,l.b?.pin??null)));
      if(orig.solution&&orig.solution[i]!==orig.map[i])more.append(node('p','','B 端换位建议 · '+orig.map[i]+' → '+orig.solution[i]));
      if(table&&diffs.includes(i)&&!Object.hasOwn(l,'lockedAt'))more.append(node('p','shade bad','装配表 '+table.map[i]+' 脚 · 预期 '+expected[i]+' 脚'));
      more.append(button('在线序图中定位 ↑',()=>chooseWire(i,true),'link'));
      grid.append(more);
    }
  }
  $('total').textContent=count+' / '+r.lines.length;
  if(!count)grid.append(node('div','noRows','没有匹配项，请调整搜索或筛选条件。'));
}
function openSources(){
  $('sourcebox').open=true;
  $('sourcebox').scrollIntoView({block:'start'});
}
function renderSources(){
  const box=$('sourcesBody');
  if(orig.scope)box.append(node('p','',orig.scope));
  if(orig.manifestSha256)box.append(node('code','','清单 SHA-256  '+orig.manifestSha256));
  for(const [key,s] of sources){
    const side=orig.config?(key===orig.config.a?'a':key===orig.config.b?'b':'before'):key;
    const f=factsFor(side),part=node('section');
    const label={a:'A 端',b:'B 端',before:'改版前 B 端'}[side]??side;
    part.append(node('h3','',[label,f.ref,s.schematic??s.name].filter(Boolean).join(' · ')));
    if(f.source||f.view)part.append(node('p','',[f.source,f.view].filter(Boolean).join(' · ')));
    if(s.mode==='live')part.append(node('p','','实时采集 · '+s.editor+' · '+s.pages.join(' / ')+' · 同会话读取 '+s.reads+' 次'));
    for(const [tag,hash] of [['工程',s.projectHash],['网表',s.sha256],['网表内容',s.contentSha256],['复验网表',record.separate?.source[key]?.sha256]]){
      if(hash)part.append(node('code','',tag+' SHA-256  '+hash));
    }
    box.append(part);
  }
  if(orig.before){
    const part=node('section');
    part.append(node('h3','','B 端改版对照'));
    if(!orig.changed.length&&!orig.removed.length)part.append(node('p','','针号与网名无变化。'));
    const prev=new Map(orig.before.map(p=>[p.pin,p.net]));
    const curr=new Map(orig.lines.filter(l=>l.b).map(l=>[l.b.pin,l.b.net]));
    for(const pin of orig.changed)part.append(node('code','',pin+' 脚 · '+(prev.get(pin)??'新增')+' → '+(curr.get(pin)??'未接入线束')));
    for(const pin of orig.removed)part.append(node('code','',pin+' 脚 · 已移除 '+prev.get(pin)));
    box.append(part);
  }
}

function refreshTrial(reset){
  for(const [j,id] of ['first','second'].entries()){
    const sel=$(id),prior=sel.value;
    sel.replaceChildren();
    for(const i of movable){
      const op=node('option','',orig.lines[i].wire+' · '+views.trial.map[i]+' 脚');
      op.value=String(i);sel.append(op);
    }
    const initial=movable.filter(i=>orig.lines[i].code).concat(movable.filter(i=>!orig.lines[i].code));
    sel.value=reset?String(initial[j]):prior;
  }
  $('swap').disabled=$('first').value===$('second').value;
}
function switchStage(next,keepSelection=false){
  mode=next;
  const start=firstIssue();
  if(!keepSelection){
    const moved=stage().map.findIndex((pin,i)=>orig.map[i]!==pin);
    selected=start>=0?start:moved>=0?moved:0;
  }
  expanded=-1;
  $('search').value='';$('issues').checked=false;
  for(const b of $('stages').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  $('trial').hidden=mode!=='trial';
  renderDecision();draw(true);renderGrid();
}
function download(name,text,type){
  const a=node('a');
  const link=URL.createObjectURL(new Blob([text],{type}));
  a.href=link;a.download='PinWeave-'+name;a.click();
  setTimeout(()=>URL.revokeObjectURL(link),1500);
}
$('json').onclick=()=>download('result.json',JSON.stringify(record,null,2)+'\n','application/json');
$('csv').onclick=()=>download(mode+'.csv',wiringCsv(stage().lines),'text/csv;charset=utf-8');
$('print').onclick=()=>window.print();
let sourceWasOpen;
window.addEventListener('beforeprint',()=>{
  sourceWasOpen=$('sourcebox').open;
  $('sourcebox').open=true;
  renderGrid(true);
});
window.addEventListener('afterprint',()=>{
  $('sourcebox').open=sourceWasOpen;
  renderGrid();
});
$('sources').onclick=openSources;
$('search').oninput=$('issues').onchange=()=>{expanded=-1;renderGrid()};
if(allowTrial){
  refreshTrial(true);
  $('first').onchange=$('second').onchange=()=>{$('swap').disabled=$('first').value===$('second').value};
  $('swap').onclick=()=>{
    const map=views.trial.map.slice(),a=Number($('first').value),b=Number($('second').value);
    [map[a],map[b]]=[map[b],map[a]];
    views.trial=replayTerminals(orig,map);
    refreshTrial(false);selected=a;switchStage('trial',true);
  };
  $('reset').onclick=()=>{views.trial=replayTerminals(orig,orig.map);refreshTrial(true);switchStage('trial')};
}
renderHeader();renderSources();switchStage('original');
