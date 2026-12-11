import assert from 'node:assert/strict';
import { classifyUpstreamStatus, isEngineTag, validateUpstreamIntegration } from './upstream-status.mjs';
import { directoryScopeFor } from './upstream-scope-diff.mjs';

export function inspectOnlineResult(registry, stdout, exitCode) {
  const watched = [...registry.sources.map(source => ({ source, reference: false })),
    ...(registry.referenceSources ?? []).map(source => ({ source, reference: true }))];
  const lines = stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, watched.length, 'incomplete or unexpected upstream monitor output');
  let pending = 0;
  const drift = [];
  for (const [i, { source, reference }] of watched.entries()) {
    const match = lines[i].match(/^(\S+) (\S+) (\S+) reviewed=([0-9a-f]{40}) head=([0-9a-f]{40}) scope=(.*?) evidence=(\S+) adoption=(\S+)(?: owner=(\S+))?(?: local=([0-9a-f]{40}))?(?: engineTag=(\S+))?$/);
    assert.ok(match, 'malformed monitor row: ' + source.id);
    const [, label, id, repository, reviewed, head, scope, evidence, decision, owner, local, engineTag] = match;
    assert.deepEqual([id, repository, reviewed, scope, decision, owner, local],
      [source.id, source.repository, source.reviewedCommit, source.scope, source.decision, source.integrationOwner, source.localPin], 'registry mismatch: ' + source.id);
    validateUpstreamIntegration(source);
    assert.ok(source.reviewedEngineTag === undefined ? engineTag === undefined : isEngineTag(engineTag), 'missing, invalid or unexpected engine tag: ' + id);
    const advanced = head !== reviewed || engineTag !== source.reviewedEngineTag;
    const directory = directoryScopeFor(source);
    const validEvidence = !advanced ? ['same-head'] : directory ? ['scope-changed', 'scope-unchanged'] : ['unscoped'];
    assert.ok(validEvidence.includes(evidence), 'contradictory monitor evidence: ' + id);
    const scopedChanges = evidence === 'scope-changed' ? true : evidence === 'scope-unchanged' ? false : null;
    const status = classifyUpstreamStatus({ advanced, scopedChanges, decision });
    assert.equal(label, (reference ? 'REFERENCE_' : '') + status, 'monitor classification mismatch: ' + id);
    if (status === 'REVIEW' || status === 'SCOPE_CHANGED') drift.push({ id, status, reviewed, head, ...(engineTag ? { reviewedEngineTag: source.reviewedEngineTag, engineTag } : {}) });
    if (status === 'PENDING') {
      assert.ok(!reference && /^[0-9a-f]{40}$/.test(source.localPin ?? ''), 'pending adoption without exact pin: ' + id);
      pending++;
    }
  }
  assert.equal(exitCode, pending || drift.length ? 1 : 0, 'unexpected upstream monitor exit status');
  return { sources: watched.length, pending, drift };
}

export function verifyOnlineResult(registry, stdout, exitCode) {
  const result = inspectOnlineResult(registry, stdout, exitCode);
  assert.equal(result.drift.length, 0, 'unexpected relevant upstream drift: ' + result.drift.map(row => row.id).join(', '));
  return { sources: result.sources, pending: result.pending };
}
