// Optional browser regression. The product and the built-in tests do not depend on Playwright.
const {chromium}=require('playwright');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=resolve(__dirname,'..');
if(!process.argv[2])throw Error('请指定一个新的浏览器验收目录');
const work=resolve(process.argv[2]);
fs.mkdirSync(work);
const skill='.agents/skills/pinweave-check/scripts/review.mjs';
const read=file=>fs.readFileSync(file,'utf8');
const load=file=>JSON.parse(read(file));
function run(label,args,expected,entry='run.mjs'){
  const out=join(work,label);
  const p=spawnSync(process.execPath,[entry,...args,'--out',out],{cwd:root,encoding:'utf8',windowsHide:true});
  assert.equal(p.status,expected,label+' '+p.stderr);
  const source=join(out,'index.html'),copy=join(work,label+'.html');
  fs.copyFileSync(source,copy,fs.constants.COPYFILE_EXCL);
  return {label,out,url:pathToFileURL(copy).href};
}
function modified(label,edit,code=1){
  const spec=load(join(root,'examples/uart.json'));
  for(const k of ['a','b','before']){
    spec[k].netlist=resolve(root,'examples',spec[k].netlist);
    delete spec[k].project;
  }
  edit(spec);
  const f=join(work,label+'.json');
  fs.writeFileSync(f,JSON.stringify(spec),{flag:'wx'});
  return run(label,[f],code,skill);
}
const uart=run('uart',['examples/uart.json'],1,skill);
const atlas=run('atlas',['examples/atlas16/接线记录.json'],1,skill);
const grove=run('grove',['examples/grove/pair.json'],1,skill);
function dualCase(label,change,code){
  const base=join(root,'examples/dual-feed');
  const spec=load(join(base,'pair.json'));
  const a=load(join(base,spec.a.netlist)),b=load(join(base,spec.b.netlist));
  change(spec,a.components,b.components);
  for(const [k,n] of [['a',a],['b',b]]){
    spec[k].netlist=join(work,label+'-'+k+'.json');
    fs.writeFileSync(spec[k].netlist,JSON.stringify(n),{flag:'wx'});
  }
  const file=join(work,label+'.json');
  fs.writeFileSync(file,JSON.stringify(spec),{flag:'wx'});
  return run(label,[file],code,skill);
}
const sharedTable=dualCase('shared-table',(s,a,b)=>{
  a.P9.pinInfoMap[4]={number:'4',net:'LDO_OUT'};
  b.CN4.pinInfoMap[4]={number:'4',net:'VIN'};
  b.CN4.pinInfoMap[3].net='VB';
  b.U2.pinInfoMap[3]={number:'3',net:'VB'};
  s.b.contracts.VB={...s.b.contracts.VIN,via:['U2.3']};
  s.wires.push({id:'brown',a:'4',b:'4'});
  s.recheck=['1','2','4','3'];
},0);
const rejected=dualCase('rejected',s=>{
  s.a.contracts.RTN={role:'in',signal:'sync',accept:[3,3.6]};
  s.b.contracts.GND={role:'out',signal:'sync',drive:[3.2,3.4]};
  s.wires[0].b='3';s.wires[2].b='1';
},1);
const overlap=dualCase('overlap',s=>{s.a.contracts.USB_OUT.drive=[3.3,3.5]},3);
const lockedTable=dualCase('locked-table',(s,a)=>{
  // Two pads on one rail. Swapping them is electrically equivalent but
  // violates the specified fixed terminal on the orange wire.
  s.id='固定脚位校核';s.scope='同一电源重复引出，橙线固定在 2 脚。';
  a.P9.pinInfoMap[3].net='LDO_OUT';
  s.wires[1].locked=true;s.recheck=['1','3','2'];
},0);
const wrong=modified('wrong',s=>{
  s.wires.forEach((w,i)=>{w.b=s.recheck[i]});
  s.recheck=['1','2','3','4','5','6'];
},0);
const labels=modified('labels',s=>{
  s.id='外部件 </script><img src=nonexistent> & $&';
  s.wires[0].locked=true;
  s.wires[1].id='=检查,"连接"\n';
  for(const k of ['a','b','before']){
    const data=load(s[k].netlist);
    const endpoint=Object.values(data.components).find(c=>c.props.Designator===s[k].ref);
    const pins=['01','1','P10','P11','X04','X05'];
    for(const p of Object.values(endpoint.pinInfoMap))p.number=pins[Number(p.number)-1];
    fs.writeFileSync(s[k].netlist=join(work,'labels-'+k+'.json'),JSON.stringify(data),{flag:'wx'});
    if(k==='before')continue;
    for(const w of s.wires)w[k]=pins[Number(w[k])-1];
    if(k==='b')s.recheck=s.recheck.map(i=>pins[Number(i)-1]);
  }
});
const controls=[
  [run('dual',['examples/dual-feed/pair.json'],1,skill),'并接电源的电压区间无交集','单线相符，但整束复核发现风险'],
  [rejected,'换位候选未通过整束复核','已拦截的候选'],
  [overlap,'多个驱动端接入同一网络','并联'],
  [run('voltage',['V6'],1),'仅换端子无解','电压冲突'],
  [run('range',['R2'],3),'证据不足','缺少电压'],
  [run('open',['D6','--wire','1,2,-,4,5,6'],1),'存在未接端子','空脚 3'],
  [run('duplicate',['D6','--wire','1,2,3,4,5,5'],1),'端子重复占用','重占 2'],
  [modified('view',s=>{delete s.b.view},3),'针号基准不足','未绘制线序图'],
  [modified('draft',s=>{delete s.wires},3),'尚未确认实际线序','未绘制线序图'],
  [modified('locked',s=>{s.wires[2].locked=true}),'锁定端子阻止换位','已锁定'],
  [run('lock-move',['check',join(work,'locked.json'),'--wire','1,2,4,3,5,6'],1),'锁定脚位与清单不符','锁定在 J1.3，本次为 J1.4']
];
const qt=run('qt',['check','examples/qwiic/pair.json'],0);
const errors=[];
async function inspect(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},offline:true});
 page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push(r.url())});
 const el=s=>page.locator(s),click=s=>el(s).click(),text=s=>el(s).innerText();
 const has=async(s,str)=>assert.ok((await text(s)).includes(str),s+' 缺少 '+str+' @'+width);
 const open=async c=>{await page.goto(c.url);await el('#stages button').first().waitFor()};
 const shot=async(name,full=false)=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'横向溢出 '+width+' '+name);
   assert.deepEqual(errors,[]);
   if([1440,390].includes(width)||['uart','labels','atlas','grove','grove-assembly','lock-move','locked-table-top'].includes(name))await page.screenshot({path:join(work,width+'-'+name+'.png'),fullPage:full});
 };
 async function download(selector,file){
   const wait=page.waitForEvent('download');
   await click(selector);
   const got=read(await (await wait).path());
   if(file)assert.equal(got,read(join(uart.out,file)));
   return got;
 }
 await open(uart);
 await has('#decision','2 根线冲突');await has('#focus','W03');await has('#decision','另进程复验通过');
 await shot('uart');
 await click('#decision .action');
 await has('#counter','W03 · 3 → 4');await has('#decision','候选接法符合声明');
 assert.ok(await page.evaluate(()=>document.querySelector('#stages').getBoundingClientRect().bottom>0));
 await shot('candidate');
 await click('#decision .action');await has('#decision','独立复验通过');await has('#focus','3 脚移至 4 脚');
 await download('#csv','assembly.csv');
 await click('[data-mode=trial]');await click('#swap');await has('#decision','试接符合声明');
 await shot('trial',true);
 await download('#csv','candidate.csv');await download('#json','result.json');
 await click('#reset');await has('#decision','2 根线冲突');
 await el('#second').selectOption(await el('#first').inputValue());
 assert.equal(await el('#swap').isDisabled(),true);
 await click('[data-mode=original]');await click('#issues');await has('#total','2 / 6');
 await el('#search').fill('J2.4');await has('#total','1 / 6');
 await click('.lineRow');await has('.expand','4 → 3');
 await click('.expand button');await has('#counter','W04 · 4 → 4');
 await download('#csv','input.csv');
 await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
 assert.equal(await el('.lineRow').count(),6);
 await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 assert.equal(await el('.lineRow').count(),1);
 await click('#sources');await has('#sourcesBody','3 脚 · RX → TX');await has('#sourcesBody','清单 SHA-256');
 await open(wrong);await has('#warnings','装配表不一致');await has('#decision','原接符合声明');
 await click('[data-mode=assembly]');await has('#decision','装配表未通过');await shot('wrong');
 await open(lockedTable);await has('#warnings','装配表不一致');await has('#decision','原接符合声明');
 await click('[data-mode=assembly]');await has('#decision','装配表未通过');await has('#decision','仅看单线相符 3 / 3');
 await has('.joined','锁定冲突 · orange');await has('#focus','锁定在 CN4.2，本次为 CN4.3');
 await shot('locked-table-top');
 await click('#issues');await has('#total','2 / 3');await click('[data-line="1"]');await has('.expand','锁定在 CN4.2');
 assert.ok((await download('#csv')).includes('LOCK_VIOLATION'));
 await shot('locked-table');
 await open(grove);await has('#decision','4 根线冲突');await has('#decision','最少移动 4 个端子');
 await has('#focus','CONN1.1');await has('#focus','J1.1');await shot('grove');
 await click('#decision .action');await has('#decision','候选接法符合声明');await has('#decision','4 / 4');
 await has('#focus','J1.4');await shot('grove-candidate');
 await click('#decision .action');await has('#decision','独立复验通过');await has('#decision','4 / 4');
 await shot('grove-assembly');
 assert.equal(await download('#csv'),read(join(grove.out,'assembly.csv')));
 await open(sharedTable);await has('#decision','原接符合声明');await has('#warnings','装配表不一致');
 await click('[data-mode=assembly]');await has('#decision','装配表未通过');await has('.joined','电源并接');
 await has('.joined','orange + red + brown');await has('.joined','CN4.2、CN4.4');
 await click('[data-mode=trial]');await el('#first').selectOption('2');await el('#second').selectOption('3');
 await click('#swap');await has('.joined','电源并接');await has('#decision','3 根线冲突');
 assert.ok((await download('#csv')).includes('RAIL_CONFLICT'));
 await shot('shared-trial');await click('#reset');assert.equal(await el('.joined').count(),0);
 await has('#decision','试接符合声明');
 await open(labels);await has('#title','</script><img');assert.equal(await el('img').count(),0);
 assert.equal(await el('.a[data-pin="01"],.a[data-pin="1"]').count(),2);
 assert.deepEqual(await el('.a .pin b').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent)),[]);
 await has('#counter','P10 → P10');await shot('labels');await click('[data-mode=trial]');
 assert.equal(await el('#first option').count(),5);
 await click('#swap');await has('#decision','试接符合声明');
 await open(atlas);await has('#decision','5 根线冲突');await shot('atlas');
 await click('#decision li:last-child button');await has('#counter','银灰-48 · 16 → 6');
 await has('#jump','P27.6');
 for(const side of ['b','a']){
   await click('#jump button:'+(side==='a'?'first':'last')+'-child');
   assert.ok(await el('.'+side+'[aria-pressed=true]').evaluate(p=>{
     const bounds=p.closest('#diagram').getBoundingClientRect(),pos=p.getBoundingClientRect();
     return pos.top>=bounds.top-1&&pos.bottom<=bounds.bottom+1;
   }));
 }
 await click('[data-mode=assembly]');await has('#decision','16 / 16');await has('#decision','独立复验通过');
 if(width===1440){
   await click('#issues');assert.equal(await el('.lineRow').count(),0);
   await page.pdf({path:join(work,'assembly.pdf'),format:'A4',printBackground:true});
   assert.equal(await el('.lineRow').count(),0);
   assert.equal(await el('#sourcebox').evaluate(e=>e.open),false);
 }
 for(const [c,hint,detail] of controls){
   await open(c);await has('#decision',hint);await has('main',detail);
   assert.equal(await el('[data-mode=candidate],[data-mode=trial],[data-mode=assembly]').count(),0);
   if(c.label==='lock-move'){
     await has('#warnings','--wire');await has('#context','指定线序退出码 1');
     await has('.b.bad .info','锁定冲突');
     assert.ok(await el('.b.bad .info .name').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   }
   if(c.label==='dual'){
     await has('#decision','仅看单线相符 3 / 3');
     await has('#decision','已提供装配表');await has('#decision','未执行复验');
     for(const field of ['orange + red','P9.2','P9.3','CN4.2、CN4.3','LDO_OUT','USB_OUT','VIN','3.2–3.4 V','4.75–5.25 V'])await has('.joined',field);
     assert.deepEqual(fs.readdirSync(c.out).sort(),['index.html','input.csv','result.json']);
     await shot('dual-top');
     assert.ok((await download('#csv')).includes('RAIL_CONFLICT'));
   }
   await shot(c.label);
 }
 await open(qt);await has('#decision','同进程核对相符');await click('[data-mode=assembly]');
 await has('#decision','未另起进程');await shot('qwiic');
 assert.deepEqual(errors,[]);
 console.log(width+' × '+height+' 通过，'+(controls.length+8)+' 份离线报告');
 await page.close();
}
(async()=>{
 const browser=await chromium.launch(process.env.PINWEAVE_BROWSER==='chromium'?{}:{channel:'msedge'});
 try{
   for(const [w,h] of [[1440,980],[390,844],[360,800],[768,1024],[1024,800]])await inspect(browser,w,h);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
