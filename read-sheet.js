// lceda-pro invoke --code-file read-sheet.js --args '{"sheet":"Host4"}'
const project=await eda.dmt_Project.getCurrentProjectInfo();
if(!project || project.friendlyName!=="PinWeave-Bench-1221") throw Error("请使用预览用接口工程，当前为 "+(project?.friendlyName||'尚未加载'));
if(!await eda.dmt_Project.waitForReady(project.uuid,20000)) throw Error("工程未就绪");
const sch=(await eda.dmt_Schematic.getAllSchematicsInfo()).filter(s=>s.name===__CLI__.args.sheet);
if(sch.length!==1 || sch[0].page.length!==1) throw Error("图页不唯一");
const page=sch[0].page[0], ed=eda.dmt_EditorControl;
const tab=await ed.openDocument(page.uuid);
if(!tab || !await ed.waitForDocumentReady(tab,20000)) throw Error("图页未就绪");
async function read() {
    const state=await eda.sch_Document.waitForAllDocsConsistent({timeoutMs:25000});
    if(!state.ok) throw Error("网表未同步");
    const file=await eda.sch_ManufactureData.getNetlistFile(undefined,"JLCEDA");
    if(!file) throw Error("没有导出网表");
    return file.text();
}
const a=await read(), b=await read();
return {version:eda.sys_Environment.getEditorCurrentVersion(),page:page.name,a,b};
