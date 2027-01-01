import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { compare, fingerprint } from '../scripts/replay-comparison.mjs';

test('direct execution with missing inputs must not silently exit successfully', () => {
  const cli = fileURLToPath(new URL('../scripts/replay-comparison.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [cli], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stderr).status, 'blocked');
});

const plan = { owner: 'demo', tasks: [
  { id: 'keep', kind: 'historical', input: '1'.repeat(64), expected: 'accept' },
  { id: 'reject', kind: 'reproduction', input: '2'.repeat(64), expected: 'reject' },
] };
const capture = (revision, outcomes) => ({
  revision: revision.repeat(40), conditions: '3'.repeat(64), plan: fingerprint(plan),
  results: outcomes.map((observed, i) => ({ id: plan.tasks[i].id, observed, evidence: '4'.repeat(64),
    duration_ms: i + 1, cost_usd: null })),
});
const old = capture('a', ['accept', 'accept']);
const fixed = capture('b', ['accept', 'reject']);

test('paired observations keep historical cases distinct from reproductions and never infer cost', () => {
  const report = compare(plan, old, fixed);
  assert.deepEqual(report.improvements, ['reject']);
  assert.deepEqual(report.retained, ['keep']);
  assert.deepEqual(report.historical, ['keep']);
  assert.deepEqual(report.reproductions, ['reject']);
  assert.equal(report.before.duration_ms, 3);
  assert.equal(report.after.cost_usd, null);
  assert.equal(report.releaseApproved, false);
  assert.equal(report.status, 'compared');
});

test('one regression cannot be offset by a faster run or an improvement', () => {
  const next = capture('b', ['reject', 'reject']);
  next.results.forEach(row => row.duration_ms = 0);
  assert.deepEqual(compare(plan, old, next).regressions, ['keep']);
  assert.equal(compare(plan, old, next).status, 'fail');
  assert.equal(compare(plan, fixed, old).status, 'fail');
  assert.equal(compare(plan, old, capture('b', ['accept', 'accept'])).status, 'fail');
});

test('missing, reused, changed or inconclusive inputs cannot produce a comparable result', () => {
  for (const change of [
    row => row.results.pop(), row => row.results.push(row.results[0]), row => row.results[1].observed = 'blocked',
    row => row.results[0].duration_ms = -1, row => row.results[0].cost_usd = '0',
    row => row.plan = '5'.repeat(64), row => row.conditions = '5'.repeat(64),
    row => row.results[1].evidence = '', row => row.revision = old.revision,
  ]) {
    const changed = structuredClone(fixed);
    change(changed);
    assert.throws(() => compare(plan, old, changed));
  }
  assert.throws(() => compare({ ...plan, tasks: [] }, old, fixed));
  assert.throws(() => compare({ ...plan, tasks: [plan.tasks[0], plan.tasks[0]] }, old, fixed));
});
