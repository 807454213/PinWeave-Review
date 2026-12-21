// Reproduce projections from two SHA-pinned ASCII-tag Eagle sources only.
// These are not JLCEDA exports. Never use this narrow extractor on arbitrary XML.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const parts=[
 {file:'qt.json',hash:'85226a2d6b08f1f248f57eb88d787cd565669ec78663fe7864383646ff750ccf',
 url:'https://raw.githubusercontent.com/adafruit/Adafruit-QT-Py-RP2040-PCB/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4/Adafruit%20QT%20Py%20RP2040.sch',
 select:{CONN1:['1','2','3','4'],U1:['2','5'],IC2:['34','35']}},
 {file:'oled.json',hash:'c88909cd17a131c820f016075bf8ef047f0723c099f6d52c1805d9abb9f99edb',
 url:'https://raw.githubusercontent.com/sparkfun/Qwiic_Micro_OLED/c3ee0d437bd69ed8c1e5bce32e425c81365d2e21/Hardware/Qwiic_OLED_Breakout.sch',
 select:{J1:['1','2','3','4'],J2:['1','2','3','4'],OLED1:['7','8','16','17','18'],R13:['1','2'],R14:['1','2'],I2C:['1','2','3']}}
];
const attrs=t=>Object.fromEntries([...t.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
const items=(text,tag)=>[...text.matchAll(new RegExp('<'+tag+'\\s+([^>]+)>','g'))].map(m=>attrs(m[1]));
function block(text,tag,name){
 const start=[...text.matchAll(new RegExp('<'+tag+'\\s+([^>]+)>','g'))].find(m=>attrs(m[1]).name===name);
 assert.ok(start,tag+' '+name);
 const end=text.indexOf('</'+tag+'>',start.index);
 assert.ok(end>start.index);
 return text.slice(start.index,end);
}
function project(raw,{select,url,hash}){
 assert.equal(createHash('sha256').update(raw).digest('hex'),hash,'Unrecognized source');
 const xml=raw.toString('utf8'),components={},parts=items(xml,'part');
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
const [host,display,out]=process.argv.slice(2);
if(!host||!display)throw Error('node extract.mjs HOST.sch OLED.sch [new-directory]');
const outputs=[host,display].map((path,i)=>JSON.stringify(project(readFileSync(path),parts[i]),null,2)+'\n');
if(out)mkdirSync(out);
for(const [i,{file}] of parts.entries()){
 if(out)writeFileSync(join(out,file),outputs[i],{flag:'wx'});
 else assert.equal(readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n'),outputs[i]);
 console.log(file,'OK',parts[i].hash);
}
