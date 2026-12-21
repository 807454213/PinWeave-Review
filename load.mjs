import {readFileSync} from 'node:fs';
import {parseNet} from './judge.mjs';
const json=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'));
export function load(){
 const input=json('catalog.json'), records=json('capture.json');
 const sheets=Object.fromEntries(Object.keys(records).map(k=>[k,parseNet(json('net/'+k+'.json'))]));
 return {...input,sheets,records,retained:json('retained.json')};
}
