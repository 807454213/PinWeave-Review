// Cross-check selected Eagle schematic pads against two PCB layouts. This
// example never imports the checker and never asks it for an assignment.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {project,boardPads} from '../eagle.mjs';

const qt='https://raw.githubusercontent.com/adafruit/Adafruit-QT-Py-RP2040-PCB/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4/Adafruit%20QT%20Py%20RP2040';
const grove='https://files.seeedstudio.com/wiki/Grove-TempAndHumi_Sensor-SHT31/res/Grove-TempAndHumi_Sensor-SHT31-v1.0_Schematics.zip';
const sch=[
 {hash:'85226a2d6b08f1f248f57eb88d787cd565669ec78663fe7864383646ff750ccf',url:qt+'.sch',
  select:{CONN1:['1','2','3','4'],U1:['2','5'],IC2:['34','35']}},
 {hash:'f27cd9c0b1129e8dae33849f6729d21d16477955fbe45501648c42076ed11c99',url:grove,
  select:{J1:['1','2','3','4'],U1:['1','4','5','8'],R3:['1','2'],R4:['1','2']}}
];
const pcb=[
 {hash:'37043a6cc669c9ba29413a4c00e33724d1de67b6b3cc9f2759a8b3d5101437e2',url:qt+'.brd',ref:'CONN1',
  roles:{'GND':'ground','+3V3':'power',SDA1:'data',SCL1:'clock'}},
 {hash:'4b6a878428ddab4c43e75869b51ab2c794fce2e46d19815530a794ac7fe1fc34',url:grove,ref:'J1',
  roles:{GND:'ground',VCC:'power',SDA:'data',SCL:'clock'}}
];
const local=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const asJson=data=>JSON.stringify(data,null,2)+'\n';
function checkBoard(raw,source,diagram){
 const all=boardPads(raw,source.hash),port=[];
 // Check every retained pad, including sensor and resistor endpoints.
 let count=0;
 for(const [ref,c] of Object.entries(diagram.components))for(const [pad,pin] of Object.entries(c.pinInfoMap)){
   const k=ref+'.'+pad;
   assert.equal(all.get(k),pin.net,k);count++;
 }
 // Exclude mechanical tabs (MT1/MT2 or SS1/SS2). Read numbered contacts
 // directly from the board, without consulting the wiring manifest.
 for(const [k,net] of all){
   if(!k.startsWith(source.ref+'.'))continue;
   const pad=k.slice(source.ref.length+1);
   if(!/^\d+$/.test(pad))continue;
   assert.ok(Object.hasOwn(source.roles,net),net);
   port.push({pad,net,function:source.roles[net]});
 }
 port.sort((a,b)=>Number(a.pad)-Number(b.pad));
 assert.equal(port.length,Object.keys(source.roles).length);
 assert.equal(new Set(port.map(p=>p.function)).size,port.length);
 return {url:source.url,sha256:source.hash,ref:source.ref,checkedPads:count,port};
}
try{
 const [aSch,aBrd,bSch,bBrd,out,...extra]=process.argv.slice(2);
 if(!bBrd||extra.length)throw Error('node examples/grove/verify-source.mjs QT.sch QT.brd Grove.sch Grove.brd [new-directory]');
 const diagrams=[aSch,bSch].map((path,i)=>project(readFileSync(path),sch[i]));
 const [a,b]=[aBrd,bBrd].map((path,i)=>checkBoard(readFileSync(path),pcb[i],diagrams[i]));
 assert.equal(asJson(diagrams[0]),local('../qwiic/qt.json'),'QT projection changed');
 assert.equal(diagrams[1].components.R3.props.value,'10k');
 assert.equal(diagrams[1].components.R4.props.value,'10k');
 const pins=a.port.map(left=>{
   const right=b.port.find(p=>p.function===left.function);
   assert.ok(right,left.function);
   return {a:left.pad,b:right.pad};
 });
 const boardMap={a,b,pins};
 const outputs={'sht31.json':diagrams[1],'board-map.json':boardMap};
 if(out)mkdirSync(out);
 for(const [file,data] of Object.entries(outputs)){
   if(out)writeFileSync(join(out,file),asJson(data),{flag:'wx'});
   else assert.equal(asJson(data),local(file),file+' 与上游取证不一致');
 }
 if(!out){
   const manifest=JSON.parse(local('pair.json'));
   assert.deepEqual(manifest.wires.map((line,i)=>({a:line.a,b:manifest.recheck[i]})),pins,'独立表与 PCB 焊盘记录不同');
 }
 console.log(asJson({checkedPads:a.checkedPads+b.checkedPads,pins,mode:out?'extract':'verify'}).trim());
}catch(e){console.error(e.message.slice(0,400));process.exitCode=2}
