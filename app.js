const $=id=>document.getElementById(id);
const html=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const volt=r=>r?r.join('–')+' V':'未知';
const colors={0:'#55ddbd',1:'#ff856e',3:'#ffcd68'};
const cls={0:'ok',1:'bad',3:'maybe'};
const names={OK:'相符',POWER_GND:'电源接地',DIRECTION:'方向冲突',NO_RANGE:'缺电压',VOLTAGE:'电压超限',PULL_UNKNOWN:'上拉待核',OPEN:'断线',DUPLICATE:'重复占脚',SIGNAL:'信号冲突',NO_EVIDENCE:'缺证据',NO_PULLUP:'缺上拉',MULTI_PULLUP:'多处上拉',
  SHARED_SHORT:'共网接地',RAIL_CONFLICT:'电源并接',SHARED_DRIVERS:'多驱动待核',SHARED_PULLUPS:'多上拉待核'};
let id='K7',adapted=false,acceptOverride,record,after;
const flags=['noView','noDocs','noPull'];
const on=(key,fn)=>{if($(key))$(key).onclick=fn};
function inputs(){
 const change={};
 if($('noView').checked)change.viewB=null;
 if($('noDocs').checked)change.sourceB=null;
 if($('noPull').checked)change.pullB=null;
 if(acceptOverride!==undefined)change.accept=acceptOverride;
 return change;
}
function choose(key){
 id=key;adapted=false;acceptOverride=undefined;
 for(const flag of flags)$(flag).checked=false;
 render();
}
function chart(r){
 if(r.blocked)return '<div class="blank">未建立针号映射<br>需要确认外设插合面与针 1 标记。</div>';
 const slim=$('drawing').clientWidth<510;
 const w=slim?340:660, mid=w/2, step=slim?39:46;
 const y=n=>(slim?61:73)+(n-1)*step, h=y(r.lines.length)+(slim?28:35);
 const start=slim?84:145,end=w-start, f=slim?13:17;
 let s='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="主板 J2 到外设 J1 接线图" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gold" x2="1" y2="1"><stop stop-color="#fff6bd"/><stop offset="0.52" stop-color="#ebbb60"/><stop offset="1" stop-color="#a8672c"/></linearGradient><linearGradient id="housing" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#344d61"/><stop offset=".4" stop-color="#2c4254"/><stop offset="1" stop-color="#213648"/></linearGradient></defs>';
 function text(x,Y,t,c='#edfbff',size=f,anchor='middle',sans=false){
   s+='<text x="'+x+'" y="'+Y+'" text-anchor="'+anchor+'" fill="'+c+'" font-family="'+(sans?'Microsoft YaHei UI, sans-serif':'Consolas, monospace')+'" font-size="'+size+'" font-weight="600">'+html(t)+'</text>';
 }
 function rect(x,Y,W,H,fill,stroke,rad=5){
   s+='<rect x="'+x+'" y="'+Y+'" width="'+W+'" height="'+H+'" rx="'+rad+'" fill="'+fill+'" stroke="'+stroke+'"/>';
 }
 for(const side of [0,1]){
   const at=side?end:start,sg=side?1:-1;
   text(side?w-3:3,slim?21:27,side?'J1  ·  外设':'主板  ·  J2','#bfd2df',slim?13:15,side?'end':'start',true);
   const X=slim?34:48, d=slim?3:5;
   rect(at+(side?-d:-X+d),y(1)-step/2-1,X,step*r.lines.length+2,'url(#housing)','#678194',7);
   for(let i=1;i<=r.lines.length;i++){
     const pin=(side?r.lines.find(l=>l.b.pin===String(i))?.b:r.lines[i-1].a);
     const x=at+sg*(slim?7:10);
     rect(x-7,y(i)-7,14,14,'#0e1b28','#617686',3);
     rect(x-4,y(i)-4,8,8,'url(#gold)','#fce2a1',1);
     text(at+sg*(slim?22:31),y(i)+5,i,i===1?'#fff0af':'#e2ecf2',slim?12:15);
     text(at+sg*(slim?37:55),y(i)+5,pin?.net||'—','#fff',f,side?'start':'end');
   }
 }
 const order=[...r.lines].sort((a,b)=>a.code-b.code);
 for(const l of order){
   if(!l.b)continue;
   const a=y(l.i),b=y(l.b.pin),c=colors[l.code];
   const dx=(end-start)*.42;
   const path='M'+start+' '+a+' C'+(start+dx)+' '+a+' '+(end-dx)+' '+b+' '+end+' '+b;
   for(const [width,stroke] of [[8,'#112434'],[slim?2.7:3.4,c]])s+='<path d="'+path+'" fill="none" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linecap="round"/>';
   for(const [x,v] of [[start,a],[end,b]])s+='<circle cx="'+x+'" cy="'+v+'" r="3.3" fill="'+c+'"/>';
 }
 for(const l of r.lines){
   const Y=y(l.i),color=colors[l.code];
   const tagX=slim?start+32:start+69;
   rect(tagX-(slim?18:23),Y-11,slim?36:46,22,'#142b3b',color,6);
   text(tagX,Y+4,l.wire,color,slim?11:13);
   if(l.code){
     const markX=l.b.pin===l.i?mid:end-(slim?23:37);
     const markY=Y+(y(l.b.pin)-Y)*(l.b.pin===l.i?0:.965);
     s+='<circle cx="'+markX+'" cy="'+markY+'" r="12" fill="'+color+'" stroke="#112434" stroke-width="2"/>';
     text(markX,markY+5,l.code===1?'×':'?','#1a2630',17);
   }
 }
 return s+'</svg>';
}
function desc(l,v){
 if(l.reason==='POWER_GND')return l.a.net+' 接到 '+l.b.net;
 if(l.reason==='DIRECTION')return l.a.role==='out'?'输出接输出':'两端均无驱动';
 if(power(l.a.role))return volt(v.supply)+' → '+volt(v.accept);
 if(isbus(l.a.role))return v.pullB===null?'模块上拉未知':'主板上拉 '+volt(v.pullA);
 if(l.a.role==='ground')return '公共参考地';
 return l.a.role==='out'?'主板发送 → 外设接收':'主板接收 ← 外设发送';
}
function renderDetail(r,orig){
 const c=db.cases[id], v=r.v;
 const errors=r.lines.filter(l=>l.code===1);
 const issue=errors[0]?.reason,missingSource=!v.sourceB||v.pullB==null;
 const low=v.accept&&v.supply[1]<v.accept[0];
 const changes=orig.solution?.flatMap((t,i)=>orig.map[i]!==t?[orig.map[i]]:[]).sort().join('、');
 const pair=orig.solution?.flatMap((t,i)=>orig.map[i]!==t?[v.refA+'.'+orig.lines[i].a.pin+' → '+v.refB+'.'+t]:[]).join('　');
 let tag='待核实',title='资料不足，先别上电',note='',why='',data='',action='';
 if(r.blocked){
   note='缺少外设观察面或针 1 依据，不能从外观左右推断脚号。';why='已停止配对';data='未执行逐线检查，也没有复验结果。';
 }else if(r.code===0){
   title=adapted?'转接线复验通过':'针序与电压相符';
   tag=r.lines.length+' / '+r.lines.length+' 根相符';
   note=adapted?'原接线的两处冲突已消除。按独立端子表重查，所有线均符合本题约定。':'已知条件下可按原针号直连。主板供电区间完整落在外设接收范围内。';
   why=adapted?'只改外设端，主板端不动':'无需移动端子';
   data=adapted?pair:'主板 '+volt(v.supply)+'　外设 '+volt(v.accept);
   if(adapted)action='<button class="cta" id="back">对照原接线</button>';
 }else if(issue==='VOLTAGE'){
   tag='电压冲突 · 禁止直插';title=low?'供电不足，换线无解':'供电过高，换线无解';
   note=low?'主板最高 '+v.supply[1]+' V，低于外设下限 '+v.accept[0]+' V。更换兼容模块或重新设计供电。':'主板最低 '+v.supply[0]+' V，超过外设上限 '+v.accept[1]+' V。不要直接接入。';
   why='主板 '+volt(v.supply)+' → 外设 '+volt(v.accept);
   data='已检查 '+r.examined+' 组端点组合。无可复验的接法。';
 }else if(errors.length){
   tag=errors.length+' 根冲突 · 禁止直插';
   const powerFault=issue==='POWER_GND';
   title=powerFault?'电源与地接反':'UART 收发脚错位';
   note=errors.map(l=>l.wire+' 把 '+l.a.net+' 接到 '+l.b.net).join('，')+'。'+(powerFault?(orig.map[0]==='1'?'须用转接线，切勿翻转插头。':'请检查转接线的端子顺序。'):'输出对输出，另一根线缺少驱动。');
   if(orig.solution){
     why='外设端对调 '+changes+' 脚';data=pair;
     action='<button id="apply" class="cta">换位并复验 →</button><small>已比较 '+orig.examined+' 组端点组合，最少移动 '+orig.moves+' 个端子。</small>';
   }
 }else if(!v.accept){
   title='VCC 接收范围未知';note='W02 只能确认连到 VCC。缺少额定电压资料，不能据此判定可直连。';why='试填一组假设范围';data='仅用于比较，不能替代模块资料。';
 }else {note='针序相符，但仍缺少关键证据。请先核对资料，暂不建议上电。'}
 if(missingSource&&!r.blocked){
   why='待补证据';data=[!v.sourceB?'准确型号及资料版本':'',v.pullB==null?'外设板载上拉情况':''].filter(Boolean).join('、')+'。未给出转接结论。';
   if(issue==='VOLTAGE'){tag='电压冲突';title=low?'主板供电不足':'主板供电过高'}
   if(issue==='POWER_GND')note='供电与地存在已知错配。资料补齐前，不能确认转接方案。';
 }
 if(!r.blocked && c.settings?.accept===null && !missingSource){
   action='<select aria-label="更换假定受电范围" id="volts">'+['缺少受电范围','假设 3.0–3.6 V','假设 4.75–5.25 V'].map((t,i)=>'<option value="'+i+'" '+(i===(v.accept?(v.accept[0]===3?1:2):0)?'selected':'')+'>'+t+'</option>').join('')+'</select>';
 }
 if(Object.keys(inputs()).length)action+='<button class="subaction" id="undo">恢复题设</button>';
 else if(!action)action='<button class="subaction" id="more">查看输入依据 ↓</button>';
 $('result').innerHTML='<div class="flag '+cls[r.code]+'">'+tag+'</div><h2>'+title+'</h2><p>'+html(note)+'</p><div class="why"><b>'+html(why)+'</b><span>'+html(data)+'</span></div><div class="actions">'+action+'</div>';
 on('apply',()=>{adapted=true;render()});on('back',restore);on('undo',()=>choose(id));
 on('more',()=>{$('conditions').open=true;$('conditions').scrollIntoView({block:'nearest'})});
 if($('volts'))$('volts').onchange=e=>{acceptOverride=[undefined,[3,3.6],[4.75,5.25]][Number(e.target.value)];render()};
}
function restore(){adapted=false;render()}
function render(){
 const c=db.cases[id],four=c.group==='oled';
 for(const [key,active] of [['four',four],['six',!four]])$(key).setAttribute('aria-pressed',active);
 $('title').textContent=four?'四针 OLED 换型':'六针接口改版回归';
 $('switches').innerHTML=Object.entries(db.cases).filter(([,t])=>t.group===c.group).map(([k,t])=>'<button data-id="'+k+'" aria-pressed="'+(id===k)+'"><b>'+k+'</b>'+html(t.title)+'</button>').join('');
 for(const b of $('switches').children)b.onclick=()=>choose(b.dataset.id);
 const orig=scan(db,id,inputs());
 if(!orig.solution)adapted=false;
 let r=orig;
 if(adapted){
   const route=db.retained[id];
   if(String(orig.solution)!==String(route))throw Error('独立接线表与建议不一致');
   r=scan(db,id,inputs(),route);
   if(r.code)throw Error('独立复验未通过');
 }
 record={original:orig,recheck:adapted?r:null,config:c,source:[c.a,c.b,c.before].map(s=>[s,db.records[s].netSha256])};after=r;
 $('state').textContent=(r.blocked?'映射待核':adapted?'转接后 · 独立复验':'原接线')+(acceptOverride?'　/　假设对照':'')+'　'+id;
 $('restore').disabled=!adapted;
 $('drawing').innerHTML=chart(r);
 $('legend').innerHTML=!vetted(r)?'<span>资料未齐 · 不放行</span>':[1,3,0].filter(j=>r.lines.some(l=>l.code===j)).map(j=>'<span><i style="background:'+colors[j]+'"></i>'+['相符','冲突','','待核'][j]+' '+r.lines.filter(l=>l.code===j).length+'</span>').join('');
 $('delta').textContent=r.blocked?'视角未知':r.changed.length?'外设变更针号 '+r.changed.join('、'):'外设针序无变化';
 renderDetail(r,orig);
 $('source').textContent=c.a+' → '+c.b;
 const endpoint=p=>'<div><b>'+p.ref+'.'+p.pin+'　'+html(p.net)+'</b><small>'+html(p.peers.join(' · '))+'</small></div>';
 $('rows').innerHTML=!r.lines.length?'<p class="blank">针号未确认，不生成接线表。</p>':'<div class="row head"><span>线号</span><span>主板 / 同网</span><span>外设 / 同网</span><span class="volt">角色或电压</span><span>判定</span></div>'+r.lines.map(l=>'<div class="row"><code>'+l.wire+'</code>'+endpoint(l.a)+endpoint(l.b)+'<div class="volt">'+html(desc(l,r.v))+'</div><div><em class="'+cls[l.code]+'">'+names[l.reason]+'</em></div></div>').join('');
 $('csv').disabled=!r.lines.length;
 const v=r.v;
 $('facts').innerHTML=[
 '来源　嘉立创 EDA 专业版 4.1.128 的 JLCEDA 网表，原理图 '+c.a+'、'+c.b+'，图页均为 P1。H1、H2 仅用于同网核对。',
 '对照　'+c.before+' → '+c.b+'　'+(r.blocked?'尚未映射':r.changed.map(i=>i+' 脚 '+r.before[i-1].net+' → '+r.lines.find(l=>l.b.pin===i).b.net).join('，')||'针序一致'),
 '基准　'+v.viewA+'。'+(v.viewB||'外设插合面待核')+'。',
 '声明　'+v.sourceA+'，'+(v.sourceB||'外设资料版本缺失')+'。供电 '+volt(v.supply)+'，受电 '+volt(v.accept)+'。',
 '总线　SCL、SDA 两端允许 '+volt(v.busA)+'，R1、R2 上拉至主板 3V3，声明 '+volt(v.pullA)+'。'+(v.pullB===false?'题设声明模块无板载上拉。':'外设上拉未知。'),
 four?'四针换型为审图假设，电压及模块条件仅是练习输入。':'UART 输出域 '+volt(v.logicOut)+'，接收域 '+volt(v.logicIn)+'。逻辑电平和接口供电分别声明。'
 ].map(s=>'<div>'+html(s)+'</div>').join('');
}
function download(ext,type,s){
 const a=document.createElement('a');a.download='PinWeave-'+id+(adapted?'-recheck':'-original')+'.'+ext;
 a.href=URL.createObjectURL(new Blob([s],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
on('four',()=>choose('K7'));on('six',()=>choose('U6'));on('restore',restore);on('clear',()=>choose(id));
on('save',()=>download('json','application/json',JSON.stringify(record,null,2)));
on('csv',()=>download('csv','text/csv','\uFEFF线号,主板,网络A,外设,网络B,逐线判定,整束,待核项,受电范围,题号,接法,假设对照\r\n'+after.lines.map(l=>[l.wire,l.a.ref+'.'+l.i,l.a.net,l.b.ref+'.'+l.b.pin,l.b.net,names[l.reason],['符合题设','冲突','','待核'][after.code],after.pending.join('|'),volt(after.v.accept),id,adapted?'转接复验':'原接',acceptOverride?'是':'否'].join(',')).join('\r\n')));
for(const k of flags)$(k).onchange=()=>{adapted=false;render()};
function vetted(r){return !r.blocked && !!r.v.sourceB}
function showSheet(pos){
 const c=db.cases[id], names=[c.a,c.before,c.b], k=names[pos];
 $('sheetNav').innerHTML=['主板','原外设','候选外设'].map((t,i)=>'<button aria-pressed="'+(i===pos)+'">'+t+' · '+names[i]+'</button>').join('');
 Array.from($('sheetNav').children).forEach((b,i)=>b.onclick=()=>showSheet(i));
 $('peerImg').src=$('sheetImg').src='data:image/png;base64,'+images[k];
 $('sheetImg').alt=k+' 原理图 P1，接口和同网端点';
 const pairs=Object.values(db.sheets[k][pos===0?'J2':'J1']);
 $('sheetInfo').textContent=pairs.map(p=>p.ref+'.'+p.pin+' '+p.net).join('　');
 $('sheetCaption').textContent=k+' / P1　嘉立创 EDA 原图';
 $('digest').textContent='网表 SHA-256　'+db.records[k].netSha256;
 $('pageFrame').className='crop';$('fit').textContent='查看整页';
}
on('viewSheet',()=>{showSheet(2);$('modal').showModal()});
on('closeDoc',()=>$('modal').close());
on('fit',()=>{$('fit').textContent=$('pageFrame').classList.toggle('crop')?'查看整页':'放大针脚'});
new ResizeObserver(()=>{if(after)$('drawing').innerHTML=chart(after)}).observe($('drawing'));
render();
