import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseNet} from './judge.mjs';
const json=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'));
export function load(){
 const input=json('catalog.json'), records=json('capture.json');
 const sheets=Object.fromEntries(Object.entries(records).map(([k,meta])=>{
   const raw=readFileSync(new URL('net/'+k+'.json',import.meta.url));
   if(createHash('sha256').update(raw).digest('hex')!==meta.netSha256)throw Error(k+' 网表与采集记录不符');
   return [k,parseNet(JSON.parse(raw))];
 }));
 return {...input,sheets,records,retained:json('retained.json')};
}
