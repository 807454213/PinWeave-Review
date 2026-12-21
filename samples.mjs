import {evaluatePair} from './judge.mjs';

// The catalog binds a small set of editable fields to named example nets.
// External files bypass this adapter entirely.
export function scan(db,id,changes={},wiring){
 const c=db.cases[id];
 if(!c)throw Error('无此样例');
 const v={...db.basis,...c.settings,...changes};
 const order=db.harnesses[c.group];
 const route=wiring??c.map;
 if(!Array.isArray(route)||route.length!==order.length)throw Error('输入端子数不符');
 const port=(side,key)=>{
   const contracts={};
   for(const [name,rule] of Object.entries(db.roles[side])){
     const {fields,...fixed}=rule;
     for(const [k,x] of Object.entries(fields??{}))fixed[k]=v[x];
     contracts[name]=fixed;
   }
   return {sheet:db.sheets[key],contracts,ref:v['ref'+side],view:v['view'+side],source:v['source'+side]};
 };
 const wires=order.map(({id,pin},i)=>({id,a:pin,b:route[i]}));
 const r=evaluatePair({id,wires,a:port('A',c.a),b:port('B',c.b),before:port('B',c.before)});
 return {...r,v};
}
