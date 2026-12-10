import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyPaths,eventScope,verifyRequired,domains} from '../../scripts/ci-scope.mjs';
const selected=paths=>Object.entries(classifyPaths(paths)).filter(([,v])=>v).map(([k])=>k);
test('domain changes select only their intended lanes; mixed changes are a union',()=>{
 assert.deepEqual(selected(['skills/design-with-ai/scripts/a.mjs','knowledge/index.json']),['skills','dwa','reference']);
 assert.deepEqual(selected(['memory-engine/x.mjs','tests/reference-graph/a.test.mjs']),['dwa','memory','reference']);
 assert.deepEqual(selected(['knowledge/design-references/scripts/query.mjs']),['skills','dwa','reference']);
 assert.deepEqual(selected(['skills/formal-verification/statechart/a.mjs']),['skills','formal']);
});
test('shared, unknown, empty and malformed paths fail broad',()=>{
 for(const paths of [[],['scripts/shared.mjs'],['.github/workflows/verify-skill-routing.yml'],['AGENTS.md'],['reference-graph/../other'],['new-component/x'],['skills/design-with-ai/x','policy/research.md']])assert.deepEqual(selected(paths),domains);
});
test('event scope binds actual checked-out commit and both sides of renames',()=>{
 const head='a'.repeat(40),base='b'.repeat(40),payload={pull_request:{base:{sha:base}}};
 const git=(_exe,args)=>{if(args[0]==='rev-parse')return {status:0,stdout:Buffer.from(head+'\n')};if(args[0]==='merge-base')return {status:0};assert.ok(args.includes('--no-renames'));return {status:0,stdout:Buffer.from('memory-engine/a.mjs\0reference-graph/b.mjs\0')};};
 assert.deepEqual(eventScope({event:'pull_request',payload,head,git}),classifyPaths(['memory-engine/a.mjs','reference-graph/b.mjs']));
 assert.deepEqual(eventScope({event:'pull_request',payload,head:'c'.repeat(40),git}),classifyPaths([]));
 assert.deepEqual(eventScope({event:'workflow_dispatch',head,git}),classifyPaths([]));
 assert.deepEqual(eventScope({event:'push',payload:{before:base},head,git:()=>({status:1})}),classifyPaths([]));
});
test('required result never accepts missing, failed, cancelled or skipped selected jobs',()=>{
 const scope=Object.fromEntries(domains.map(k=>[k,String(k==='memory')]));
 const needs=Object.fromEntries(['scope','core','skills','dwa','dwa-unit','memory-foundation','memory-graph','memory-console','memory-capture','memory-evidence','memory-mcp','reference-graph','reference-boundaries','formal'].map(k=>[k,{result:k==='scope'||k==='core'||k.startsWith('memory-')?'success':'skipped'}]));
 assert.equal(verifyRequired(scope,needs),true);
 for(const r of ['failure','cancelled','skipped',undefined])assert.throws(()=>verifyRequired(scope,{...needs,'memory-evidence':{result:r}}),/memory-evidence/);
 assert.throws(()=>verifyRequired(scope,{...needs,scope:{result:'failure'}}));
 assert.throws(()=>verifyRequired({...scope,memory:undefined},needs));
 assert.throws(()=>verifyRequired(scope,{...needs,dwa:{result:'success'}}),/dwa/);
});

test('all 32 scope combinations require the matching job set and reject unknown jobs',()=>{
 const groups={skills:['skills'],dwa:['dwa','dwa-unit'],memory:['memory-foundation','memory-graph','memory-capture','memory-evidence','memory-mcp'],reference:['reference-graph','reference-boundaries'],formal:['formal']};
 for(let mask=0;mask<2**domains.length;mask++){
  const scope=Object.fromEntries(domains.map((k,i)=>[k,String(Boolean(mask & 2**i))]));
  const needs={scope:{result:'success'},core:{result:'success'}};
  for(const [k,jobs] of Object.entries(groups))for(const j of jobs)needs[j]={result:scope[k]==='true'?'success':'skipped'};
  needs['memory-console']={result:scope.memory==='true'||scope.dwa==='true'?'success':'skipped'};
  assert.equal(verifyRequired(scope,needs),true);
  for(const j of Object.keys(needs))assert.throws(()=>verifyRequired(scope,{...needs,[j]:{result:'failure'}}));
  assert.throws(()=>verifyRequired(scope,{...needs,unclassified:{result:'failure'}}),/Unclassified required job/);
  assert.throws(()=>verifyRequired({...scope,newScope:'true'},needs),/Unclassified scope output/);
 }
});

test('all documented P17 projection inputs select reference governance',()=>{
 for(const path of ['skills/design-with-ai/references/reference-library.md','knowledge/build-index.mjs','knowledge/index.json','knowledge/INDEX.md']){
  assert.ok(classifyPaths([path]).reference,path+' must select reference');
 }
});

test('decision lineage retains both OSes and both supported Node runtimes',()=>{
 const yaml=readFileSync('.github/workflows/verify-dwa-decision-lineage.yml','utf8').replace(/\r\n/g,'\n');
 assert.match(yaml,/matrix:\n\s+node: \[22\.18\.0, 24\]\n\s+os:\n\s+- ubuntu-latest\n\s+- windows-latest/);
 assert.match(yaml,/node-version: \$\{\{ matrix\.node \}\}/);
 assert.match(yaml,/needs\.verify\.result/);
});

test('cleanup-only changes use Release core without unrelated lanes', () => {
 const cleanup=['scripts/cleanup-agenthub-workflows.mjs','tests/ci/cleanup-agenthub-workflows.test.mjs'];
 assert.deepEqual(selected(cleanup),[]);
 assert.deepEqual(selected([...cleanup,'memory-engine/a.mjs']),['memory']);
 for(const path of ['.github/workflows/cleanup-orphaned-workflows.yml','.github/workflows/verify-skill-routing.yml','scripts/ci-scope.mjs','scripts/run-ci-suite.mjs','skills/github-delivery/scripts/cleanup-orphaned-workflows.mjs','scripts/cleanup-something-else.mjs']){
  assert.deepEqual(selected([...cleanup,path]),domains);
 }
 const scope=Object.fromEntries(domains.map(k=>[k,'false']));
 const needs=Object.fromEntries(['scope','core','skills','dwa','dwa-unit','memory-foundation','memory-graph','memory-console','memory-capture','memory-evidence','memory-mcp','reference-graph','reference-boundaries','formal'].map(k=>[k,{result:k==='scope'||k==='core'?'success':'skipped'}]));
 assert.equal(verifyRequired(scope,needs),true);
 assert.throws(()=>verifyRequired(scope,{...needs,core:{result:'failure'}}));
});
