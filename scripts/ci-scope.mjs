import { readFileSync, appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const domains = ['skills','dwa','memory','reference','formal'];
const cleanupOnlyPaths = new Set([
  'scripts/cleanup-agenthub-workflows.mjs',
  'tests/ci/cleanup-agenthub-workflows.test.mjs',
]);
const full = () => Object.fromEntries(domains.map(k => [k,true]));
export function classifyPaths(paths) {
  if (!Array.isArray(paths) || !paths.length) return full();
  const result = Object.fromEntries(domains.map(k => [k,false]));
  const add = (...keys) => keys.forEach(k => {result[k]=true;});
  for (const p of paths) {
    if (typeof p!=='string' || !p || p.startsWith('/') || p.includes('\\') || p.split('/').some(x=>!x||x==='.'||x==='..')) return full();
    if (cleanupOnlyPaths.has(p)) continue;
    if (p === 'knowledge/index.json' || p === 'knowledge/INDEX.md') {add('skills','reference');continue;}
    if (p === 'skills/design-with-ai/references/reference-library.md') {add('skills','dwa','reference');continue;}
    if (p.startsWith('knowledge/design-references/')) {add('skills','dwa','reference');continue;}
    if (p.startsWith('skills/design-with-ai/') || p.startsWith('knowledge/design-guidance/')) {add('skills','dwa');continue;}
    if (p.startsWith('skills/formal-verification/')) {add('skills','formal');continue;}
    if (/^(memory-engine|memory-ui|tests\/memory-engine)\//.test(p)) {add('memory');continue;}
    if (/^(reference-graph|tests\/reference-graph)\//.test(p)) {add('reference','dwa');continue;}
    if (p.startsWith('tests/memory-ratchet/')) {add('memory');continue;}
    return full();
  }
  return result;
}
const isSha = s=>typeof s==='string' && /^[a-f0-9]{40,64}$/.test(s) && !/^0+$/.test(s);
export function eventScope({event, payload, head, cwd=process.cwd(), git=spawnSync}) {
  if (!['pull_request','push'].includes(event) || !isSha(head)) return full();
  const base = event==='pull_request'?payload?.pull_request?.base?.sha:payload?.before;
  if (!isSha(base)) return full();
  const run = (...args)=>git('git',args,{cwd,encoding:'buffer',maxBuffer:16*1024*1024,windowsHide:true});
  try {
    const actual=run('rev-parse','HEAD');
    if(actual.status!==0 || actual.stdout.toString('utf8').trim()!==head)return full();
    if(run('merge-base','--is-ancestor',base,head).status!==0)return full();
    const diff=run('diff','--name-only','-z','--no-renames',base,head,'--');
    if(diff.status!==0||diff.error)return full();
    const text=new TextDecoder('utf-8',{fatal:true}).decode(diff.stdout);
    if(text && !text.endsWith('\0'))return full();
    return classifyPaths(text.split('\0').filter(Boolean));
  } catch {return full();}
}
export function verifyRequired(scope, needs) {
  if (needs?.scope?.result!=='success'||needs?.core?.result!=='success')throw Error('Required core or scope did not succeed');
  const expected = {skills:['skills'],dwa:['dwa','dwa-unit'],memory:['memory-foundation','memory-graph','memory-capture','memory-evidence','memory-mcp'],reference:['reference-graph','reference-boundaries'],formal:['formal']};
  const jobNames=new Set(['scope','core','memory-console',...Object.values(expected).flat()]);
  if(Object.keys(needs??{}).some(k=>!jobNames.has(k)))throw Error('Unclassified required job');
  if(Object.keys(scope??{}).some(k=>!domains.includes(k)))throw Error('Unclassified scope output');
  for(const [domain,jobs] of Object.entries(expected)){
    if(!['true','false'].includes(scope?.[domain]))throw Error('Unknown scope: '+domain);
    for(const job of jobs){
      const want=scope[domain]==='true'?'success':'skipped';
      if(needs?.[job]?.result!==want)throw Error(job+' expected '+want+'; got '+needs?.[job]?.result);
    }
  }
  const consoleExpected=scope.memory==='true'||scope.dwa==='true'?'success':'skipped';
  if(needs?.['memory-console']?.result!==consoleExpected)throw Error('memory-console expected '+consoleExpected);
  return true;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  if(process.argv[2]==='verify'){
    verifyRequired(JSON.parse(process.env.CI_SCOPE??'null'),JSON.parse(process.env.CI_NEEDS??'null'));
    console.log('Every selected verification job passed.');
  }else if(process.argv[2]==='scope'){
    let payload;
    try{payload=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));}catch{}
    const scope=eventScope({event:process.env.GITHUB_EVENT_NAME,payload,head:process.env.GITHUB_SHA});
    if(!process.env.GITHUB_OUTPUT)throw Error('Missing GitHub output path');
    appendFileSync(process.env.GITHUB_OUTPUT,Object.entries(scope).map(([k,v])=>k+'='+v+'\n').join(''));
    console.log(JSON.stringify(scope));
  }else throw Error('Expected scope or verify');
}
