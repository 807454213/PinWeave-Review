// Lay out actual pin strings, never a 1..N assumption. A duplicated terminal
// shares a pad; any unattached end gets its own dashed stub.
function drawHarness(host,lines,unconnected,active,select){
  const field=node('div','field');
  const order=(a,b)=>a.localeCompare(b,'en',{numeric:true})||(a<b?-1:a>b?1:0);
  const ports=side=>{
    const pins=new Map();
    lines.forEach((l,i)=>{
      const point=l[side];
      if(!point)return;
      if(!pins.has(point.pin))pins.set(point.pin,{point,wires:[]});
      pins.get(point.pin).wires.push(i);
    });
    for(const pin of unconnected?.[side]??[])if(!pins.has(pin))pins.set(pin,{point:{pin},wires:[]});
    const keys=[...pins.keys()].sort(order),slots=keys.map(pin=>pins.get(pin));
    const positions=new Map(keys.map((pin,i)=>[pin,i]));
    const position=lines.map(l=>l[side]?positions.get(l[side].pin):slots.push(null)-1);
    return {slots,position};
  };
  const a=ports('a'),b=ports('b');
  const size=Math.max(a.slots.length,b.slots.length,1);
  field.style.height='calc(var(--row) * '+size+')';
  const svg=(tag,attrs)=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))e.setAttribute(key,value);
    return e;
  };
  const cables=svg('svg',{class:'links',viewBox:'0 0 300 '+size*50,preserveAspectRatio:'none','aria-hidden':'true'});
  field.append(cables);
  const pathOrder=lines.map((_,i)=>i).sort((x,y)=>Number(x===active)-Number(y===active)||lines[x].code-lines[y].code);
  for(const i of pathOrder){
    const l=lines[i];
    if(!l.a&&!l.b)continue;
    const y1=25+a.position[i]*50,y2=25+b.position[i]*50;
    const d=!l.b?'M0 '+y1+'h110':!l.a?'M300 '+y2+'h-110':'M0 '+y1+' C138 '+y1+' 162 '+y2+' 300 '+y2;
    const group=svg('g',{class:tone(l.code)+(i===active?' active':'')});
    for(const c of ['halo','visible','touch']){
      const p=svg('path',{d,class:c});
      if(!l.a||!l.b)p.setAttribute('stroke-dasharray','6 6');
      group.append(p);
    }
    group.onclick=()=>select(i);
    cables.append(group);
  }
  for(const [side,col] of [['a',a],['b',b]])col.slots.forEach((slot,row)=>{
    if(!slot)return;
    const {wires,point}=slot,chosen=wires.includes(active);
    const i=chosen?active:wires[0],l=lines[i];
    const pad=button('',()=>select(wires.length>1?wires[(wires.indexOf(i)+1)%wires.length]:i),'lane '+side+' '+tone(l?.code??1));
    pad.disabled=!l;
    if(row===0)pad.classList.add('firstPad');
    if(row===col.slots.length-1)pad.classList.add('lastPad');
    pad.style.top='calc(var(--row) * '+row+')';
    pad.setAttribute('aria-pressed',String(chosen));
    const pin=node('span','pin');pin.append(node('b','',point.pin));
    if(point.pin.length>=3)pin.classList.add('widePin');
    const info=node('span','info');
    const label=!l?'未连接':wires.length>1?'× 重占 '+wires.length:side==='a'?l.wire:reasonName(l);
    const indicator=side==='b'&&l&&wires.length===1?({0:'✓ ',1:'× ',3:'? '})[l.code]:'';
    info.append(node('span','net',point.net||'—'),node('span','name',indicator+label));
    pad.append(pin,info);
    pad.title=side.toUpperCase()+' · '+point.pin+' '+(point.net||'')+' · '+wires.map(j=>lines[j].wire).join(' / ')+' · '+(l?reasonName(l):'未连接');
    pad.setAttribute('aria-label',pad.title);
    pad.dataset.pin=point.pin;
    field.append(pad);
  });
  host.replaceChildren(field);
  host.parentElement.classList.toggle('long',size>11);
}
