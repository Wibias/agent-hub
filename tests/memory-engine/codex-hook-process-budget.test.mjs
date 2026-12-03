import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { runBoundedMemoryHookProcess } from '../../memory-engine/adapters/codex-hook-process-budget.mjs';
import { memoryHookProcessFailure } from '../../memory-engine/adapters/codex-hook-cli.mjs';

const event = {hook_event_name:'UserPromptSubmit', prompt:'fixture ordinary prompt', cwd:tmpdir()};
async function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'memory-hook-budget-'));
  const workerPath = join(root, 'worker.mjs');
  const pidPath = join(root, 'pid');
  writeFileSync(workerPath, `import {writeFileSync} from 'node:fs';
let input='';for await(const chunk of process.stdin) input+=chunk;
const mode=process.env.MEMORY_FIXTURE_MODE;
if(mode==='stall'){
  writeFileSync(process.env.MEMORY_FIXTURE_PID,String(process.pid));
  process.stdout.write('{"decision":"partial"}');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,60000);
}else if(mode==='crash'){
  process.stdout.write('{"decision":"partial"}');
  process.exitCode=2;
}else if(mode==='invalid')process.stdout.write('not json');
else if(mode==='empty'){}
else process.stdout.write(JSON.stringify({fixture:JSON.parse(input).prompt}));
`);
  const invoke = (mode, timeoutMs=5000) => runBoundedMemoryHookProcess({
    event, workerPath, timeoutMs, env:{...process.env,MEMORY_FIXTURE_MODE:mode,MEMORY_FIXTURE_PID:pidPath},
  });
  try{await run(invoke,pidPath);}finally{rmSync(root,{recursive:true,force:true});}
}
test('bounded hook worker preserves successful or empty responses and rejects incomplete output',()=>fixture(async invoke=>{
  assert.deepEqual(await invoke('ok'),{status:'ok',output:{fixture:event.prompt}});
  assert.deepEqual(await invoke('empty'),{status:'ok',output:null});
  for(const mode of ['crash','invalid'])assert.deepEqual(await invoke(mode),{status:'failed',output:null});
}));
test('a synchronous stalled hook is terminated without forwarding partial stdout',()=>fixture(async(invoke,pidPath)=>{
  const before=performance.now();
  assert.deepEqual(await invoke('stall',3000),{status:'timeout',output:null});
  const elapsed=performance.now()-before;
  assert.ok(elapsed>=2900&&elapsed<9000,'elapsed '+elapsed);
  const pid=Number(readFileSync(pidPath,'utf8'));
  let alive=true;
  for(let i=0;i<30&&alive;i++){
    try{process.kill(pid,0);}catch(error){if(error.code==='ESRCH')alive=false;else throw error;}
    if(alive)await sleep(100);
  }
  assert.equal(alive,false,'timed-out direct worker must terminate');
}));
test('ordinary timeout is degraded recall, explicit mutations are blocked with unknown outcome',()=>{
  assert.match(memoryHookProcessFailure(event,{},'timeout').systemMessage,/recall skipped/);
  for(const prompt of ['memory: keep fixture','memory confirm permanent project rule fixture','memory evidence review invalid']){
    const result=memoryHookProcessFailure({...event,prompt},{explicitMemoryRequests:true},'timeout');
    assert.equal(result.decision,'block');
    assert.match(result.reason,/unconfirmed.*Inspect Memory state before retrying/);
  }
  assert.equal(memoryHookProcessFailure(event,{},'failed'),null);
});
