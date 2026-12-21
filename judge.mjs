// Offline countercheck for the two small fixture sizes. No case IDs in decision logic.
function requireFact(b,msg){if(!b)throw Error(msg)}
function nonempty(t){return typeof t==='string' && t.trim().length>0}
export function parseNet(data){
 const refs=Object.create(null),points=new Map();
 for(const c of Object.values(data.components)){
   const ref=c.props.Designator;
   requireFact(nonempty(ref)&&!refs[ref],'重复或空位号');
   const pins=refs[ref]=Object.create(null);
   for(const p of Object.values(c.pinInfoMap)){
     const n=String(p.number);
     requireFact(/^[1-9][0-9]*$/.test(n)&&!pins[n],'重复或无效针号');
     pins[n]={ref,pin:Number(n),net:p.net,peers:[]};
     if(nonempty(p.net)){
        if(!points.has(p.net))points.set(p.net,[]);
        points.get(p.net).push(ref+'.'+n);
     }
   }
 }
 for(const pins of Object.values(refs))for(const p of Object.values(pins))
    p.peers=(points.get(p.net)||[]).filter(x=>x!==p.ref+'.'+p.pin).sort();
 return refs;
}
const isbus=x=>x==='clock'||x==='data';
const power=x=>x==='load'||x==='supply';
const within=(a,b)=>a[0]>=b[0]&&a[1]<=b[1];
const codeOf=rows=>rows.some(l=>l.code===1)?1:rows.some(l=>l.code===3)?3:0;
function compare(a,b,v){
 const x=a.role,y=b.role;
 if(!x || !y)return 'NO_EVIDENCE';
 if((x==='ground'&&power(y))||(y==='ground'&&power(x)))return 'POWER_GND';
 if(!a.peers.length || !b.peers.length)return 'NO_EVIDENCE';
 if(x==='ground'&&y==='ground')return 'OK';
 let source,limits;
 if(x==='supply'&&y==='load'){source=v.supply;limits=[v.accept]}
 else if(isbus(x)&&x===y){
   if(v.pullA==null||v.pullB==null)return 'PULL_UNKNOWN';
   if(!v.pullA&&!v.pullB)return 'NO_PULLUP';
   if(v.pullA&&v.pullB)return 'MULTI_PULLUP';
   source=v.pullA||v.pullB;limits=[v.busA,v.busB];
 }else if(['in','out'].includes(x)&&['in','out'].includes(y)){
   if(x===y)return 'DIRECTION';
   source=v.logicOut;limits=[v.logicIn];
 }else return 'SIGNAL';
 if(!source||!limits.every(Boolean))return 'NO_RANGE';
 return limits.every(r=>within(source,r))?'OK':'VOLTAGE';
}
const fatal=new Set(['POWER_GND','DIRECTION','SIGNAL','VOLTAGE','OPEN','DUPLICATE']);
export function check(ctx,map){
 const {a,b,v}=ctx;
 requireFact(Array.isArray(map)&&map.length===a.length,'端子表长度错误，断线请用 null 标记');
 const lines=a.map((p,k)=>{
    const j=map[k];
    requireFact(j===null || Number.isInteger(j)&&j>0&&j<=b.length,'端子号越界');
    const q=b[j-1]||null;
    const reason=!q?'OPEN':map.indexOf(j)!==map.lastIndexOf(j)?'DUPLICATE':compare(p,q,v);
    return {wire:'W0'+(k+1),i:k+1,a:p,b:q,reason,code:reason==='OK'?0:fatal.has(reason)?1:3};
 });
 return {lines,code:codeOf(lines)};
}
function* permutations(rest,prefix=[]){
 if(!rest.length){yield prefix;return}
 for(const n of rest)yield* permutations(rest.filter(x=>x!==n),[...prefix,n]);
}
export function scan(db,id,changes={},wiring){
 const c=db.cases[id];requireFact(c,'无此样例');
 const v={...db.basis,...c.settings,...changes};
 const map=wiring??c.map;
 const pending=[];
 const r={id,v,map,pending,code:3,lines:[],solution:null,verification:null,impossible:false,examined:0,moves:null,changed:[]};
 for(const name of ['viewA','viewB'])if(!nonempty(v[name]))pending.push(name);
 if(pending.length){r.blocked=true;return r}
 for(const name of ['sourceA','sourceB'])if(!nonempty(v[name]))pending.push(name);
 for(const name of ['supply','accept','busA','busB','pullA','pullB','logicIn','logicOut']){
   const range=v[name];
   if(range==null){if(!name.startsWith('logic')||c.map.length===6)pending.push(name);continue}
   if(name.startsWith('pull')&&range===false)continue;
   requireFact(Array.isArray(range)&&range.length===2&&range.every(Number.isFinite)&&range[0]>=0&&range[0]<=range[1],'电压范围无效 '+name);
 }
 const get=(sheet,side)=>{
   const ref=v['ref'+side],ports=db.sheets[sheet]?.[ref];
   requireFact(ports,'网表找不到 '+sheet+' / '+ref);
   const ar=Object.values(ports).sort((a,b)=>a.pin-b.pin);
   requireFact([4,6].includes(ar.length)&&ar.every((p,i)=>p.pin===i+1),'本预览要求连续编号的四针或六针端口');
   return ar.map(p=>({...p,role:db.roles[side][p.net]||null}));
 };
 const a=get(c.a,'A'),b=get(c.b,'B'),old=get(c.before,'B');
 requireFact(a.length===b.length&&b.length===old.length,'针数不同');
 // For these fixtures, verify both resistor endpoints in the actual exported circuit.
 if(v.pullA)for(const [ref,role] of [['R1','clock'],['R2','data']]){
   const resistor=db.sheets[c.a][ref], p=a.find(pin=>pin.role===role);
   if(!resistor||resistor[1]?.net!=='3V3'||!p||resistor[2]?.net!==p.net||
       !p.peers.includes(ref+'.2'))pending.push('PULL_EVIDENCE_'+ref);
 }
 r.before=old;
 r.changed=b.filter((p,i)=>p.net!==old[i].net).map(p=>p.pin);
 const ctx={a,b,v},first=check(ctx,map);
 Object.assign(r,first);
 for(const l of first.lines)if(l.code===3)pending.push(l.reason);
 if([...a,...b].some(p=>!p.role||!p.peers.length))pending.push('NO_EVIDENCE');
 if(pending.length&&r.code===0)r.code=3;
 if(pending.length)return {...r,pending:[...new Set(pending)]};
 if(r.code===0){r.moves=0;return r}
 if(first.lines.some(l=>['OPEN','DUPLICATE'].includes(l.reason)))return r;
 let min=Infinity, options=[],unknown=false;
 for(const route of permutations(b.map(p=>p.pin))){
    r.examined++;
    const candidate=check(ctx,route);
    if(candidate.code===3)unknown=true;
    if(candidate.code)continue;
    const count=route.filter((j,i)=>map[i]!==j).length;
    if(count<min){min=count;options=[]}
    if(count===min)options.push(route);
 }
 if(!options.length){
    if(unknown)pending.push('UNKNOWN_ROUTE');
    else r.impossible=true;
 }else if(options.length===1){
    r.solution=options[0];r.moves=min;
    r.verification=check(ctx,r.solution);
    requireFact(r.verification.code===0,'复验失败');
 }else pending.push('TIED');
 return r;
}
