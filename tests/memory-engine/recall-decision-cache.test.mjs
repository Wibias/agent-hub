import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCodexHookCliOptions } from '../../memory-engine/adapters/codex-hook-cli-core.mjs';
import { selectRelevantRecallItems } from '../../memory-engine/recall-relevance-selector.mjs';

test('cache requires explicit selection and expires across context, candidate or time changes', async t => {
  assert.equal(parseCodexHookCliOptions(['--recall-decision-cache']).decisionCache, true);
  const { cachedRecallJudge } = await import('../../memory-engine/recall-decision-cache.mjs');
  const root = mkdtempSync(join(tmpdir(), 'recall-cache-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  let calls = 0, now = 100;
  const path = join(root,'cache');
  const items = [{ claim: { id: 'one', state: 'active', value: 'private value' } }];
  function select(scope, query='private query') {
    const judge = cachedRecallJudge({ path, scope, now:()=>now, judge: async () => {
      calls++;
      return { selected_ids:['one'], reason:'ok' };
    } });
    return selectRelevantRecallItems({ query, items, judge });
  }
  assert.equal((await select('a')).telemetry.judge_called, true);
  assert.deepEqual((await select('a')).selected_ids, ['one']);
  assert.equal((await select('a')).telemetry.judge_called, false);
  assert.equal(calls, 1);
  assert.ok(!readFileSync(path).includes('private'));
  await select('b');
  await select('a','new query');
  items[0].claim.value = 'changed';
  await select('a');
  now += 600000;
  await select('a');
  assert.equal(calls, 5);
});

test('malformed model output is never reused, unreadable storage still calls the judge', async t => {
  const { cachedRecallJudge } = await import('../../memory-engine/recall-decision-cache.mjs');
  const root = mkdtempSync(join(tmpdir(), 'recall-invalid-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  let calls = 0;
  const judge = async () => ({ selected_ids:[++calls === 1 ? 'other' : 'one'], reason:'ok' });
  const select = path => selectRelevantRecallItems({
    query:'test', items:[{ claim:{ id:'one' } }], judge:cachedRecallJudge({ path, scope:'test', judge }),
  });
  assert.equal((await select(join(root,'cache'))).failed, true);
  assert.deepEqual((await select(join(root,'cache'))).selected_ids,['one']);
  assert.deepEqual((await select(root)).selected_ids,['one']);
  assert.equal(calls,3);
});
