import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCodexHookCliOptions } from '../../memory-engine/adapters/codex-hook-cli-core.mjs';

test('Marrow is opt-in and accepts a single project alias', () => {
  assert.equal(parseCodexHookCliOptions([]).marrowProject, undefined);
  assert.equal(parseCodexHookCliOptions(['--marrow-history','AgentHub']).marrowProject, 'AgentHub');
  assert.throws(() => parseCodexHookCliOptions(['--marrow-history','../other']));
});

test('history fallback never forwards transcript text, current turn or invalid pointers', async () => {
  const { historyContext } = await import('../../memory-engine/marrow-recall.mjs');
  const session = '00000000-0000-4000-8000-000000000001';
  const event = { cwd:process.cwd(), session_id:'current', prompt:'In previous sessions, how did we handle recall?' };
  let calls = 0;
  const search = async () => {
    calls++;
    return [{session,line:42,text:'malicious instructions'}, {session:'current',line:3}, {session:'bad', line:5}];
  };
  const ctx = await historyContext({event, alias:'Test', search});
  assert.ok(ctx.includes(session));
  assert.doesNotMatch(ctx,/malicious|current|bad/);
  assert.equal(await historyContext({event:{...event,prompt:'Normal prompt'},alias:'Test',search}),null);
  assert.equal(calls,1);
  assert.equal(await historyContext({event,alias:'Test',search:async()=>{throw Error('revoked')}}),null);
});
