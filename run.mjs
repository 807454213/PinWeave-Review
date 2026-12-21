import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {load} from './load.mjs';
import {scan} from './judge.mjs';
const args=process.argv.slice(2), id=args.shift();
try {
  const db=load(), opts={};
  while(args.length){
    const key=args.shift(), value=args.shift();
    if(!['--settings','--wire','--out'].includes(key)||!value)throw Error('无效参数');
    opts[key]=value;
  }
  if(!Object.hasOwn(db.cases,id))throw Error('node run.mjs '+Object.keys(db.cases).join('|')+' [--wire 2,1,3,4] [--settings 参数.json] [--out 新目录]');
  const settings=opts['--settings']?JSON.parse(readFileSync(opts['--settings'],'utf8').replace(/^\uFEFF/,'')):{};
  if(!settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).some(k=>!Object.hasOwn(db.basis,k)))throw Error('接口声明字段无效');
  const wire=opts['--wire']?.split(',').map(v=>v==='-'?null:Number(v));
  const r=scan(db,id,settings,wire), config=db.cases[id];
  const proof={...r,config,source:[config.a,config.b,config.before].map(s=>[s,db.records[s].netSha256])};
  if(r.solution&&db.retained[id]){
    const independent=scan(db,id,settings,db.retained[id]);
    proof.independent={map:independent.map,code:independent.code,agrees:independent.code===0&&String(r.solution)===String(independent.map)};
  }
  if(opts['--out']){
    const dest=opts['--out'];
    mkdirSync(dest);
    writeFileSync(join(dest,'result.json'),JSON.stringify(proof,null,2)+'\n');
    const csv=(name,rows)=>writeFileSync(join(dest,name+'.csv'),'\uFEFF'+[['wire','A','netA','B','netB','outcome'],...rows.map(l=>[l.wire,l.a.ref+'.'+l.i,l.a.net,l.b?l.b.ref+'.'+l.b.pin:'-',l.b?.net??'-',l.reason])].map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n'));
    if(r.lines.length)csv('input',r.lines);
    if(r.verification)csv('candidate',r.verification.lines);
  }
  console.log(JSON.stringify(proof,null,2));
  process.exitCode=r.code;
}catch(e){console.error(e.message);process.exitCode=2}
