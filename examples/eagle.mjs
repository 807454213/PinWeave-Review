// Narrow readers for the pinned Eagle example files only. Never parse an
// unrecognized XML input. These projections are not native JLCEDA exports.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

function xmlOf(raw,hash){
 assert.equal(createHash('sha256').update(raw).digest('hex'),hash,'Unrecognized source');
 return raw.toString('utf8');
}
const attrs=t=>Object.fromEntries([...t.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
const items=(text,tag)=>[...text.matchAll(new RegExp('<'+tag+'\\s+([^>]+)>','g'))].map(m=>attrs(m[1]));
function block(text,tag,name){
 const start=[...text.matchAll(new RegExp('<'+tag+'\\s+([^>]+)>','g'))].find(m=>attrs(m[1]).name===name);
 assert.ok(start,tag+' '+name);
 const end=text.indexOf('</'+tag+'>',start.index);
 assert.ok(end>start.index);
 return text.slice(start.index,end);
}
export function project(raw,{select,url,hash}){
 const xml=xmlOf(raw,hash),components={},parts=items(xml,'part');
 const nets=[...xml.matchAll(/<net\s+([^>]+)>([\s\S]*?)<\/net>/g)];
 for(const [ref,pads] of Object.entries(select)){
   const part=parts.find(p=>p.name===ref);
   const device=block(block(block(xml,'library',part.library),'deviceset',part.deviceset),'device',part.device);
   const connects=items(device,'connect'),pinInfoMap={};
   for(const [,desc,body] of nets)for(const pin of items(body,'pinref')){
     if(pin.part!==ref)continue;
     const edge=connects.find(c=>c.gate===pin.gate&&c.pin===pin.pin);
     assert.ok(edge,ref+' '+pin.pin);
     if(!pads.includes(edge.pad))continue;
     assert.ok(!pinInfoMap[edge.pad]);
     pinInfoMap[edge.pad]={number:edge.pad,name:pin.pin,net:attrs(desc).name};
   }
   assert.deepEqual(Object.keys(pinInfoMap).sort(),[...pads].sort());
   components[ref]={props:{Designator:ref,device:part.deviceset,value:part.value??''},pinInfoMap};
 }
 return {origin:{format:'EAGLE XML / selected pad projection',url,sha256:hash},components};
}

// PCB signal/contactref records are a different path from the schematic
// pinref -> logical gate -> package pad lookup in project().
export function boardPads(raw,hash){
 const xml=xmlOf(raw,hash),pads=new Map();
 for(const [,description,body] of xml.matchAll(/<signal\s+([^>]+)>([\s\S]*?)<\/signal>/g)){
   const signal=attrs(description).name;
   for(const c of items(body,'contactref')){
     const pad=c.element+'.'+c.pad;
     assert.ok(!pads.has(pad),pad+' belongs to multiple PCB nets');
     pads.set(pad,signal);
   }
 }
 return pads;
}
