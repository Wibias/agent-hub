import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectOnlineResult, verifyOnlineResult } from '../../scripts/lib/upstream-online-result.mjs';

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const source = { id: 'vendor', repository: 'owner/vendor', reviewedCommit: a, scope: 'skill/', decision: 'update-pending', localPin: b };
const ref = { id: 'reference', repository: 'owner/ref', reviewedCommit: a, scope: 'docs/', decision: 'current' };
const registry = { sources: [source], referenceSources: [ref] };
const pending = 'PENDING vendor owner/vendor reviewed=' + a + ' head=' + a + ' scope=skill/ evidence=same-head adoption=update-pending local=' + b;
const current = 'REFERENCE_CURRENT reference owner/ref reviewed=' + a + ' head=' + a + ' scope=docs/ evidence=same-head adoption=current';
const output = (one = pending, two = current) => one + '\n' + two + '\n';

test('only declared pending adoption and proved out-of-scope advancement are accepted', () => {
  assert.deepEqual(verifyOnlineResult(registry, output(), 1), { sources: 2, pending: 1 });
  const advanced = current.replace('REFERENCE_CURRENT', 'REFERENCE_REMOTE_ADVANCED').replace('head=' + a, 'head=' + c).replace('same-head', 'scope-unchanged');
  assert.deepEqual(verifyOnlineResult(registry, output(pending, advanced), 1), { sources: 2, pending: 1 });
  const pendingAdvance = pending.replace('head=' + a, 'head=' + c).replace('same-head', 'scope-unchanged');
  assert.deepEqual(verifyOnlineResult(registry, output(pendingAdvance, advanced), 1), { sources: 2, pending: 1 });
});

test('new relevant drift, missing rows, contradictory labels and wrong pins fail closed', () => {
  const changed = current.replace('REFERENCE_CURRENT', 'REFERENCE_SCOPE_CHANGED').replace('head=' + a, 'head=' + c).replace('same-head', 'scope-changed');
  assert.throws(() => verifyOnlineResult(registry, output(pending, changed), 1), /unexpected relevant upstream drift/);
  const changedPending = pending.replace('PENDING', 'SCOPE_CHANGED').replace('head=' + a, 'head=' + c).replace('same-head', 'scope-changed');
  assert.throws(() => verifyOnlineResult(registry, output(changedPending), 1), /unexpected relevant upstream drift/);
  assert.throws(() => verifyOnlineResult(registry, output(pending.replace('local=' + b, 'local=' + c)), 1), /registry mismatch/);
  assert.throws(() => verifyOnlineResult(registry, pending, 1), /incomplete/);
  assert.throws(() => verifyOnlineResult(registry, output(pending, current.replace('REFERENCE_CURRENT', 'REFERENCE_REMOTE_ADVANCED')), 1), /classification mismatch/);
  assert.throws(() => verifyOnlineResult(registry, output(), 2), /exit status/);
  assert.throws(() => verifyOnlineResult(registry, output(), 0), /exit status/);
});

test('monitor integrity exposes drift but rejects corrupt, incomplete or contradictory results', () => {
  const changed = current.replace('REFERENCE_CURRENT', 'REFERENCE_SCOPE_CHANGED').replace('head=' + a, 'head=' + c).replace('same-head', 'scope-changed');
  assert.deepEqual(inspectOnlineResult(registry, output(pending, changed), 1), {
    sources: 2, pending: 1, drift: [{ id: 'reference', status: 'SCOPE_CHANGED', reviewed: a, head: c }],
  });
  assert.throws(() => inspectOnlineResult(registry, output(pending, changed), 0), /exit status/);
  assert.throws(() => inspectOnlineResult(registry, output(pending, changed), 2), /exit status/);
  assert.throws(() => inspectOnlineResult(registry, pending, 1), /incomplete/);
  assert.throws(() => inspectOnlineResult(registry, output(pending, changed.replace('scope-changed', 'scope-unchanged')), 1), /classification mismatch/);
  assert.throws(() => inspectOnlineResult(registry, output(pending.replace('local=' + b, 'local=' + c), changed), 1), /registry mismatch/);
  assert.throws(() => verifyOnlineResult(registry, output(pending, changed), 1), /unexpected relevant upstream drift/);
});


test('Impeccable branch and detached engine-tag drift cannot be masked by a pending adoption', () => {
  const tag = 'engine-v0.1.38@' + a;
  const impeccable = { id: 'impeccable', repository: 'pbakaus/impeccable', reviewedCommit: a,
    scope: 'whole repository', decision: 'update-pending', integrationOwner: 'design-with-ai',
    localPin: b, reviewedEngineTag: tag };
  const reg = { sources: [impeccable] };
  const row = (status, head, evidence, engineTag) => `${status} impeccable pbakaus/impeccable reviewed=${a} head=${head} scope=whole repository evidence=${evidence} adoption=update-pending owner=design-with-ai local=${b} engineTag=${engineTag}`;
  assert.deepEqual(verifyOnlineResult(reg, row('PENDING', a, 'same-head', tag), 1), { sources: 1, pending: 1 });
  for (const [head, next] of [[c, tag], [a, 'engine-v0.1.39@' + c], [a, 'engine-v0.1.38@' + c]]) {
    const result = inspectOnlineResult(reg, row('REVIEW', head, 'unscoped', next), 1);
    assert.equal(result.drift.length, 1);
    assert.equal(result.drift[0].engineTag, next);
    assert.throws(() => verifyOnlineResult(reg, row('REVIEW', head, 'unscoped', next), 1), /unexpected relevant upstream drift/);
    assert.throws(() => inspectOnlineResult(reg, row('PENDING', head, 'same-head', next), 1));
  }
  assert.throws(() => inspectOnlineResult(reg, row('PENDING', a, 'same-head', tag).replace(/ engineTag=.*$/, ''), 1), /engine tag/);
  assert.throws(() => inspectOnlineResult(reg, row('PENDING', a, 'same-head', 'bad'), 1), /engine tag/);
  assert.throws(() => inspectOnlineResult(registry, output(pending + ' engineTag=' + tag), 1), /engine tag/);
});
