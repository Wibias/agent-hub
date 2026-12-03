import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyPaths,eventScope,verifyRequired,domains} from '../../scripts/ci-scope.mjs';
const selected=paths=>Object.entries(classifyPaths(paths)).filter(([,v])=>v).map(([k])=>k);
test('domain changes select only their intended lanes; mixed changes are a union',()=>{
 assert.deepEqual(selected(['skills/design-with-ai/scripts/a.mjs','knowledge/index.json']),['skills','dwa']);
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
