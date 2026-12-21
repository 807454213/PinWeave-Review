// Register this checkout with one existing external project. No global changes.
import {lstatSync,mkdirSync,realpathSync,symlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,parse} from 'node:path';
import {fileURLToPath} from 'node:url';

try{
 const [target,...more]=process.argv.slice(2);
 if(!target||more.length)throw Error('用法：node link-skill.mjs <外部项目目录>');
 const root=realpathSync(target);
 if(root===realpathSync(homedir())||root===parse(root).root||!lstatSync(root).isDirectory())
   throw Error('仅支持项目目录，不支持用户目录、磁盘根目录或文件');
 const skill=realpathSync(fileURLToPath(new URL('.agents/skills/pinweave-check',import.meta.url)));
 let dir=root;
 for(const segment of ['.agents','skills']){
   dir=join(dir,segment);
   const stat=lstatSync(dir,{throwIfNoEntry:false});
   if(!stat)mkdirSync(dir);
   else if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('不穿过已有目录链接或文件：'+dir);
 }
 const dest=join(dir,'pinweave-check');
 const existing=lstatSync(dest,{throwIfNoEntry:false});
 if(existing){
   if(realpathSync(dest)!==skill)throw Error('此项目已存在其它同名技能，未覆盖：'+dest);
 }else symlinkSync(skill,dest,process.platform==='win32'?'junction':'dir');
 if(realpathSync(join(dest,'SKILL.md'))!==join(skill,'SKILL.md'))throw Error('入口校验失败');
 console.log(JSON.stringify({path:dest,target:skill,created:!existing}));
}catch(e){console.error(e.message);process.exitCode=2}
