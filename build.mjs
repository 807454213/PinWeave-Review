import {readFileSync,writeFileSync} from 'node:fs';
import {load} from './load.mjs';
import {scan} from './samples.mjs';
import {deepStrictEqual as eq} from 'node:assert/strict';
const root=f=>new URL(f,import.meta.url);
const get=f=>readFileSync(root(f),'utf8');
const db=load();
const sheets=Object.fromEntries(Object.keys(db.records).map(k=>[k,readFileSync(root('sheets/'+k+'.png')).toString('base64')]));
for(const [id,map] of Object.entries(db.retained)){
 const r=scan(db,id);
 eq(r.solution,map);eq(scan(db,id,{},map).code,0);
}
const bundle=JSON.stringify(db).replaceAll('<','\\u003c');
const app=get('index.tpl').replace('/*STYLE*/',()=>get('style.css')).replace('/*APP*/',()=>[
  '/* Original program only. Third-party library data and media excluded.\n'+get('LICENSE')+'*/',
  'const db='+bundle+';', 'const images='+JSON.stringify(sheets)+';',get('judge.mjs').replaceAll('export function','function'),get('samples.mjs').replace(/^import .*\n/,'').replaceAll('export function','function'),get('app.js')
].join('\n'));
writeFileSync(root('index.html'),app);
