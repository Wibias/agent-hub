import assert from 'node:assert/strict';
import { classifyUpstreamStatus, isEngineTag, validateUpstreamIntegration } from './upstream-status.mjs';
import { directoryScopeFor } from './upstream-scope-diff.mjs';

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function registriesMatchExceptSources(previous, next) {
  if (previous?.schemaVersion !== 2 || !Array.isArray(previous.sources) || !Array.isArray(next?.sources)) return false;
  const previousKeys = Object.keys(previous).sort();
  const nextKeys = Object.keys(next).sort();
  if (previousKeys.join('\0') !== nextKeys.join('\0')) return false;
  for (const key of previousKeys) {
    if (key === 'sources') continue;
    try {
      assert.deepEqual(previous[key], next[key]);
    } catch {
      return false;
    }
  }
  return true;
}

// Recording an already reviewed pin as deferred is not an adoption. Pins,
// scope, engine identity, owners, reference sources, and every other field
// stay exactly as reviewed. Only decision, deferReason, and blockedBy move.
function isPendingToDeferredReclassification(previous, next) {
  if (!registriesMatchExceptSources(previous, next)) return false;
  if (previous.sources.length !== next.sources.length) return false;
  let reclassified = 0;
  for (const [index, before] of previous.sources.entries()) {
    const after = next.sources[index];
    try {
      assert.deepEqual(before, after);
      continue;
    } catch {
      // This source is the candidate reclassification.
    }
    if (before?.decision !== 'update-pending' || after?.decision !== 'deferred') return false;
    if (!nonEmptyString(after.deferReason) || !nonEmptyString(after.blockedBy)) return false;
    const expected = structuredClone(before);
    expected.decision = 'deferred';
    expected.deferReason = after.deferReason;
    expected.blockedBy = after.blockedBy;
    try {
      assert.deepEqual(expected, after);
    } catch {
      return false;
    }
    reclassified += 1;
  }
  return reclassified > 0;
}

function isHistoricalImpeccableMonitoringExpansion(previous, next) {
  if (previous?.schemaVersion !== 2 || !Array.isArray(previous.sources)) return false;
  const matching = previous.sources.filter(source => source?.id === 'impeccable');
  if (matching.length !== 1) return false;
  const source = matching[0];
  if (source.repository !== 'pbakaus/impeccable' ||
      source.scope !== '.agents/skills/impeccable/' ||
      source.integrationOwner !== 'design-with-ai' ||
      source.activeEngineVersion !== '0.1.36' ||
      source.decision !== 'update-pending' ||
      Object.hasOwn(source, 'reviewedEngineTag')) return false;
  const expected = structuredClone(previous);
  const expanded = expected.sources.find(item => item.id === 'impeccable');
  expanded.scope = 'whole repository';
  expanded.reviewedEngineTag = 'engine-v0.1.36@a7b3e560ab47fe91617efe13823997d2c7617abf';
  try {
    assert.deepEqual(expected, next);
    return true;
  } catch {
    return false;
  }
}

// The initial tag baseline restores monitoring of the already reviewed 0.1.36
// release, not approval of a newly observed upstream tag. A later pin-preserving
// deferral is the same kind of non-adoption. Any other registry change retains
// strict freshness checks.
export function isMonitoringOnlyRegistryChange(previous, next) {
  try {
    assert.deepEqual(previous, next);
    return true;
  } catch {
    // Only the historical scope expansion or a pin-preserving deferral may differ.
  }
  return isHistoricalImpeccableMonitoringExpansion(previous, next)
    || isPendingToDeferredReclassification(previous, next);
}

export function inspectOnlineResult(registry, stdout, exitCode) {
  const watched = [...registry.sources.map(source => ({ source, reference: false })),
    ...(registry.referenceSources ?? []).map(source => ({ source, reference: true }))];
  const lines = stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, watched.length, 'incomplete or unexpected upstream monitor output');
  let pending = 0;
  const drift = [];
  for (const [i, { source, reference }] of watched.entries()) {
    const match = lines[i].match(/^(\S+) (\S+) (\S+) reviewed=([0-9a-f]{40}) head=([0-9a-f]{40}) scope=(.*?) evidence=(\S+) adoption=(\S+)(?: owner=(\S+))?(?: local=([0-9a-f]{40}))?(?: engineTag=(\S+))?(?: summary=(.*))?$/);
    assert.ok(match, 'malformed monitor row: ' + source.id);
    const [, label, id, repository, reviewed, head, scope, evidence, decision, owner, local, engineTag] = match;
    assert.deepEqual([id, repository, reviewed, scope, decision, owner, local],
      [source.id, source.repository, source.reviewedCommit, source.scope, source.decision, source.integrationOwner, source.localPin], 'registry mismatch: ' + source.id);
    validateUpstreamIntegration(source);
    assert.ok(source.reviewedEngineTag === undefined ? engineTag === undefined : isEngineTag(engineTag), 'missing, invalid or unexpected engine tag: ' + id);
    const headAdvanced = head !== reviewed;
    const advanced = headAdvanced || engineTag !== source.reviewedEngineTag;
    const directory = directoryScopeFor(source);
    const validEvidence = !advanced ? ['same-head'] : directory ? ['scope-changed', 'scope-unchanged'] : ['unscoped'];
    assert.ok(validEvidence.includes(evidence), 'contradictory monitor evidence: ' + id);
    const scopedChanges = evidence === 'scope-changed' ? true : evidence === 'scope-unchanged' ? false : null;
    const status = classifyUpstreamStatus({
      advanced, scopedChanges, decision, headAdvanced,
    });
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
