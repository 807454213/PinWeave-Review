import {readFileSync} from 'node:fs';
import {digest} from '../capture.mjs';

// Tie an archived run to the exact program used even when its evidence, code
// and tests ship together. Input/record hashes remain byte-for-byte checks.
export function runtimeDigests(){
 const paths=[
   'run.mjs','judge.mjs','sources.mjs','capture.mjs','read-sheet.js','samples.mjs','load.mjs','link-skill.mjs',
   ...['SKILL.md','agents/openai.yaml','scripts/review.mjs','scripts/intake.mjs'].map(f=>'.agents/skills/pinweave-check/'+f),
   ...['diagram.js','index.mjs','rows.mjs','template.html','theme.css','view.js'].map(f=>'report/'+f)
 ];
 return Object.fromEntries(paths.map(name=>[name,digest(readFileSync(new URL('../'+name,import.meta.url),'utf8').replaceAll('\r\n','\n'))]));
}
