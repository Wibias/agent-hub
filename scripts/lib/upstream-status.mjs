// Classify upstream evidence independently of the local adoption decision.
// A remote commit never, by itself, proves an applicable update.
export function classifyUpstreamStatus({ advanced, scopedChanges = null, decision }) {
  if (typeof advanced !== 'boolean' ||
      !['current', 'not-applicable', 'separate-pr', 'update-pending'].includes(decision) ||
      ![null, true, false].includes(scopedChanges)) {
    throw new TypeError('invalid upstream classification inputs');
  }
  if (!advanced && scopedChanges !== null) {
    throw new TypeError('scoped changes are only meaningful for an advanced remote');
  }

  const pending = decision === 'update-pending';
  if (!advanced) return pending ? 'PENDING' : 'CURRENT';
  if (scopedChanges === false) return pending ? 'PENDING' : 'REMOTE_ADVANCED';
  if (scopedChanges === true) return 'SCOPE_CHANGED';
  return 'REVIEW';
}

export function needsUpstreamAction(status) {
  return !['CURRENT', 'REMOTE_ADVANCED'].includes(status);
}

export function isEngineTag(value) {
  return typeof value === 'string' && /^engine-v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)@[0-9a-f]{40}$/.test(value);
}

/**
 * Impeccable is a selectively integrated DWA upstream, never a separate
 * discoverable owner. Do not confuse source review with runtime qualification.
 */
export function validateUpstreamIntegration(source) {
  if (source?.id !== 'impeccable') {
    if (source?.reviewedEngineTag !== undefined) throw new TypeError('unexpected engine tag');
    return;
  }
  if (source.repository !== 'pbakaus/impeccable' ||
      source.integrationOwner !== 'design-with-ai' ||
      source.decision === 'not-applicable') {
    throw new TypeError('impeccable upstream must remain owned by design-with-ai');
  }
  if (source.scope !== 'whole repository') throw new TypeError('impeccable must monitor the whole repository');
  if (!isEngineTag(source.reviewedEngineTag)) throw new TypeError('invalid or missing reviewed engine tag');
}
