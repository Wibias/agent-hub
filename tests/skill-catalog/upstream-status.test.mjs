import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyUpstreamStatus, needsUpstreamAction, validateUpstreamIntegration } from '../../scripts/lib/upstream-status.mjs';

const classify = (advanced, scopedChanges, decision = 'current') =>
  classifyUpstreamStatus({ advanced, scopedChanges, decision });

test('a remote commit alone is not an adoption recommendation', () => {
  assert.equal(classify(true, null), 'REVIEW');
  assert.equal(classify(true, false), 'REMOTE_ADVANCED');
  assert.equal(classify(true, true), 'SCOPE_CHANGED');
  assert.equal(classify(false, null), 'CURRENT');
});

test('pending local adoption remains pending even if the watched scope is unchanged', () => {
  assert.equal(classify(false, null, 'update-pending'), 'PENDING');
  assert.equal(classify(true, false, 'update-pending'), 'PENDING');
  assert.equal(classify(true, true, 'update-pending'), 'SCOPE_CHANGED');
  assert.equal(classify(true, null, 'update-pending'), 'REVIEW');
});

test('historical not-applicable decision does not conceal newly changed scope', () => {
  assert.equal(classify(false, null, 'not-applicable'), 'CURRENT');
  assert.equal(classify(true, false, 'not-applicable'), 'REMOTE_ADVANCED');
  assert.equal(classify(true, true, 'not-applicable'), 'SCOPE_CHANGED');
});

test('a deferred adoption is a summary until the reviewed head moves', () => {
  const deferred = (advanced, scopedChanges, headAdvanced) => classifyUpstreamStatus({
    advanced, scopedChanges, decision: 'deferred', headAdvanced,
  });
  assert.equal(deferred(false, null, false), 'DEFERRED');
  assert.equal(deferred(true, null, false), 'DEFERRED');
  assert.equal(deferred(true, false, true), 'REMOTE_ADVANCED');
  assert.equal(deferred(true, true, true), 'SCOPE_CHANGED');
  assert.equal(deferred(true, null, true), 'REVIEW');
  assert.equal(needsUpstreamAction('DEFERRED'), false);
});

test('only evidence requiring review or pending adoption causes a non-zero check', () => {
  for (const status of ['CURRENT', 'REMOTE_ADVANCED', 'DEFERRED']) {
    assert.equal(needsUpstreamAction(status), false, status);
  }
  for (const status of ['PENDING', 'REVIEW', 'SCOPE_CHANGED']) {
    assert.equal(needsUpstreamAction(status), true, status);
  }
});

test('invalid or contradictory status inputs fail closed', () => {
  assert.throws(() => classifyUpstreamStatus({ advanced: false, scopedChanges: true, decision: 'current' }), TypeError);
  assert.throws(() => classifyUpstreamStatus({ advanced: 'true', scopedChanges: null, decision: 'current' }), TypeError);
  assert.throws(() => classifyUpstreamStatus({ advanced: true, scopedChanges: null, decision: 'unknown' }), TypeError);
});

test('Impeccable is always a DWA upstream and cannot be dismissed as irrelevant', () => {
  const good = {
    id: 'impeccable', repository: 'pbakaus/impeccable',
    integrationOwner: 'design-with-ai', decision: 'update-pending',
    scope: 'whole repository', reviewedEngineTag: 'engine-v0.1.38@' + 'a'.repeat(40),
  };
  assert.doesNotThrow(() => validateUpstreamIntegration(good));
  assert.doesNotThrow(() => validateUpstreamIntegration({ ...good, decision: 'current' }));
  for (const invalid of [
    { ...good, integrationOwner: undefined },
    { ...good, integrationOwner: 'impeccable' },
    { ...good, decision: 'not-applicable' },
    { ...good, repository: 'untrusted/impeccable' },
  ]) {
    assert.throws(() => validateUpstreamIntegration(invalid), /owned by design-with-ai/);
  }
  assert.doesNotThrow(() => validateUpstreamIntegration({ id: 'emil' }));
});


test('Impeccable refuses an incomplete source scope or missing release-ref evidence', () => {
  const source = {
    id: 'impeccable', repository: 'pbakaus/impeccable',
    integrationOwner: 'design-with-ai', decision: 'update-pending',
    scope: 'whole repository', reviewedEngineTag: 'engine-v0.1.38@' + 'a'.repeat(40),
  };
  assert.doesNotThrow(() => validateUpstreamIntegration(source));
  assert.throws(() => validateUpstreamIntegration({ ...source, scope: '.agents/skills/impeccable/' }), /whole repository/);
  assert.throws(() => validateUpstreamIntegration({ ...source, reviewedEngineTag: undefined }), /engine tag/);
  assert.throws(() => validateUpstreamIntegration({ ...source, reviewedEngineTag: 'engine-v0.1.38@abc' }), /engine tag/);
  assert.throws(() => validateUpstreamIntegration({ id: 'emil', reviewedEngineTag: source.reviewedEngineTag }), /engine tag/);
});
