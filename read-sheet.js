// JLCEDA Pro invoke, scoped to a private folder copy owned by this run.
const pr=await eda.dmt_Project.getCurrentProjectInfo();
if(!pr || !(await eda.dmt_Project.waitForReady(pr.uuid,20000)))throw Error('工程未就绪');
const docs=eda.dmt_Schematic, ed=eda.dmt_EditorControl;
const list=await docs.getAllSchematicsInfo();
const {sheet,expected}=__CLI__.args;
const matches=list.filter(d=>!sheet||d.name===sheet);
if(matches.length!==1)throw Error('指定的原理图不唯一或不存在。可用名称 '+list.map(x=>x.name).join(' / '));
const doc=matches[0];
if(!doc.page?.length || (expected&&doc.uuid!==expected))throw Error('原理图与工程索引不符');
const page=doc.page[0];
const tab=await ed.openDocument(page.uuid);
if(!tab || !await ed.waitForDocumentReady(tab,20000))throw Error('图页未就绪');
async function read(){
  const state=await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:25000});
  if(!state.ok)throw Error('网表未同步');
  if((await docs.getCurrentSchematicInfo())?.uuid!==doc.uuid)throw Error('活动原理图不符');
  const file=await eda.sch_ManufactureData.getNetlistFile(undefined,'JLCEDA');
  if(!file)throw Error('未取得网表');
  return file.text();
}
const a=await read(),b=await read();
return {version:eda.sys_Environment.getEditorCurrentVersion(),sheet:doc.name,page:page.name,pages:doc.page.map(p=>p.name),a,b};
