import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectOnlineResult, verifyOnlineResult, isMonitoringOnlyRegistryChange } from '../../scripts/lib/upstream-online-result.mjs';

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


test('a deferred summary at the same head is not drift, and a moved head still is', () => {
  const reason = 'runtime qualification is still outstanding';
  const deferred = {
    id: 'pstack', repository: 'cursor/plugins', reviewedCommit: a, localPin: a,
    scope: 'pstack/', decision: 'deferred', deferReason: reason, blockedBy: 'runtime qualification',
  };
  const reg = { sources: [deferred] };
  const row = (status, head, evidence) =>
    `${status} pstack cursor/plugins reviewed=${a} head=${head} scope=pstack/ evidence=${evidence} adoption=deferred local=${a}` +
    (status === 'DEFERRED' ? ` summary=${reason}` : '');
  assert.deepEqual(verifyOnlineResult(reg, row('DEFERRED', a, 'same-head'), 0), { sources: 1, pending: 0 });
  const outside = row('REMOTE_ADVANCED', c, 'scope-unchanged');
  assert.deepEqual(verifyOnlineResult(reg, outside, 0), { sources: 1, pending: 0 });
  const inside = row('SCOPE_CHANGED', c, 'scope-changed');
  assert.throws(() => verifyOnlineResult(reg, inside, 1), /unexpected relevant upstream drift/);
  assert.throws(() => inspectOnlineResult(reg, row('DEFERRED', c, 'scope-changed'), 0), /classification mismatch/);
});

test('a pin-preserving update-pending to deferred reclassification is monitoring-only', () => {
  const previous = {
    schemaVersion: 2,
    reviewedAt: '2026-12-21',
    sources: [{
      id: 'pstack', repository: 'cursor/plugins', reviewedCommit: a, localPin: a,
      scope: 'pstack/', decision: 'update-pending',
    }, {
      id: 'impeccable', repository: 'pbakaus/impeccable', reviewedCommit: a, localPin: b,
      scope: 'whole repository', decision: 'update-pending', integrationOwner: 'design-with-ai',
      activeEngineVersion: '0.1.36', reviewedEngineTag: 'engine-v0.1.54@' + a,
    }],
    referenceSources: [ref],
  };
  const deferred = structuredClone(previous);
  for (const item of deferred.sources) {
    item.decision = 'deferred';
    item.deferReason = 'qualification is still outstanding';
    item.blockedBy = 'runtime qualification';
  }
  assert.equal(isMonitoringOnlyRegistryChange(previous, deferred), true);

  for (const change of [
    next => { next.sources[0].reviewedCommit = c; },
    next => { next.sources[0].localPin = c; },
    next => { next.sources[1].reviewedEngineTag = 'engine-v0.1.55@' + c; },
    next => { next.sources[1].activeEngineVersion = '0.1.55'; },
    next => { next.sources[0].scope = 'other/'; },
    next => { next.sources[0].repository = 'other/plugins'; },
    next => { next.sources[1].integrationOwner = 'other'; },
    next => { next.referenceSources[0].reviewedCommit = c; },
    next => { next.sources.pop(); },
    next => { next.reviewedAt = '2026-12-22'; },
    next => { next.sources[0].deferReason = ' '; },
    next => { next.sources[0].blockedBy = ''; },
    next => {
      next.sources[0].decision = 'adopted';
      delete next.sources[0].deferReason;
      delete next.sources[0].blockedBy;
    },
  ]) {
    const next = structuredClone(deferred);
    change(next);
    assert.equal(isMonitoringOnlyRegistryChange(previous, next), false);
  }
});

test('only the initial exact Impeccable monitoring expansion retains monitor mode', () => {
  const previous = {
    schemaVersion: 2,
    reviewedAt: '2026-12-05',
    sources: [source, {
      id: 'impeccable', repository: 'pbakaus/impeccable',
      scope: '.agents/skills/impeccable/', decision: 'update-pending',
      integrationOwner: 'design-with-ai', activeEngineVersion: '0.1.36',
      reviewedCommit: a, localPin: b,
    }],
    referenceSources: [ref],
  };
  const migrated = structuredClone(previous);
  migrated.sources[1].scope = 'whole repository';
  migrated.sources[1].reviewedEngineTag = 'engine-v0.1.36@a7b3e560ab47fe91617efe13823997d2c7617abf';
  assert.equal(isMonitoringOnlyRegistryChange(previous, previous), true);
  assert.equal(isMonitoringOnlyRegistryChange(previous, migrated), true);
  for (const change of [
    next => { next.sources[1].reviewedCommit = c; },
    next => { next.sources[1].localPin = c; },
    next => { next.sources[1].activeEngineVersion = '0.1.43'; },
    next => { next.sources[1].decision = 'current'; },
    next => { next.sources[1].reviewedEngineTag = 'engine-v0.1.43@' + c; },
    next => { next.sources[1].reviewedEngineTag = 'engine-v0.1.36@' + c; },
    next => { next.sources[1].scope = 'other/'; },
    next => { next.referenceSources[0].reviewedCommit = c; },
    next => { next.sources.pop(); },
    next => { next.reviewedAt = '2026-12-11'; },
  ]) {
    const next = structuredClone(migrated);
    change(next);
    assert.equal(isMonitoringOnlyRegistryChange(previous, next), false);
  }
  const advanced = structuredClone(migrated);
  advanced.sources[1].reviewedEngineTag = 'engine-v0.1.43@' + c;
  assert.equal(isMonitoringOnlyRegistryChange(migrated, advanced), false);
  assert.equal(isMonitoringOnlyRegistryChange(migrated, previous), false);
});
