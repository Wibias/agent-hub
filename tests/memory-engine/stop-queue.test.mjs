import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCodexPassiveMemoryHookEntries } from '../../memory-engine/codex-passive-memory-hook-config.mjs';
import { planCodexPassiveMemoryHooks } from '../../scripts/install-codex-passive-memory-hooks.mjs';

test('adding a synchronous receipt preserves all existing trust slots and is idempotent', () => {
  const args = {hubRoot:process.cwd(),nodePath:process.execPath};
  const base = buildCodexPassiveMemoryHookEntries(args);
  const existing = {hooks:{Stop:[base.Stop,{hooks:[{command:'other'}]}]}};
  const plan = planCodexPassiveMemoryHooks({existing,...args,queueReceipt:true});
  assert.deepEqual(plan.config.hooks.Stop.slice(0,2),existing.hooks.Stop);
  const receipt = plan.config.hooks.Stop[2].hooks[0];
  assert.equal(receipt.async,undefined);
  const command = receipt.commandWindows;
  const effective = command.startsWith('powershell.exe ')
    ? Buffer.from(command.split(' ').at(-1), 'base64').toString('utf16le')
    : command;
  assert.match(effective, /--queue-receipt/);
  assert.match(receipt.command, /--queue-receipt/);
  assert.equal(planCodexPassiveMemoryHooks({existing:plan.config,...args,queueReceipt:true}).changed,false);
});

test('durable Stop waits for the enqueue receipt, never for model execution', () => {
  const hooks = buildCodexPassiveMemoryHookEntries({ hubRoot: process.cwd(), nodePath: process.execPath, durableStop: true });
  assert.match(hooks.Stop.hooks[0].command, /--durable-stop/);
  assert.ok(!hooks.Stop.hooks[0].async);
});

test('queue recovers an interrupted job, excludes a concurrent worker and deduplicates completion', async t => {
  const { openStopQueue } = await import('../../memory-engine/stop-queue.mjs');
  const root = mkdtempSync(join(tmpdir(), 'stop-fixture-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const db = join(root, 'test.sqlite');
  const job = { projectId:'p', branch:'main', revisionSha:'a', sessionId:'s', turnId:'t', cwd:root };
  const first = openStopQueue(db);
  first.enqueue(job);
  first.enqueue(job);
  const a = first.take();
  const second = openStopQueue(db);
  assert.equal(second.take(), null);
  first.close();
  try {
    const b = second.take();
    assert.equal(b.id, a.id);
    assert.equal(b.attempts, 2);
    assert.throws(() => second.finish({ ...b, id:'other' }, 'done'), /receipt/);
    assert.equal(second.finish(b, 'done'), 'done');
    second.enqueue(job);
    assert.equal(second.take(), null);
    second.enqueue({ ...job, branch:'other' });
    assert.equal(second.take().branch, 'other');
  } finally { second.close(); }
});
