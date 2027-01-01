import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const present = value => typeof value === 'string' && value.trim().length > 0;
const identifier = value => present(value) && /^[a-z][a-z0-9-]{0,80}$/.test(value);
const person = name => name.trim().toLowerCase();
const key = item => item.feature + '/' + item.id;

export function requirements(request) {
  if (![request.objective, request.repository, request.author, request.implementer].every(present) ||
      person(request.author) === person(request.implementer)) throw new Error('independent intake required');
  if (!Array.isArray(request.criteria) || !request.criteria.length) throw new Error('missing criteria');
  const expected = new Map();
  for (const { feature, id, action, expected: outcome } of request.criteria) {
    if (!identifier(feature) || !identifier(id) || !present(action) || !present(outcome)) throw new Error('invalid acceptance');
    const item = { feature, id, action, expected: outcome };
    if (expected.has(key(item))) throw new Error('duplicate acceptance');
    expected.set(key(item), item);
  }
  return expected;
}

export function checkPolicy(policy, request, { baseline = false } = {}) {
  for (const feature of Object.keys(policy.features ?? {})) {
    if (['active', 'attempts'].includes(feature)) throw new Error('reserved feature: ' + feature);
  }
  if (policy.repository !== request.repository || !present(policy.rollback) ||
      !/^\.agents\/skills\/verify-[a-z0-9-]+\/scripts\/[a-z0-9-]+\.mjs$/.test(policy.verifier)) {
    throw new Error('invalid project verifier or rollback plan');
  }
  const ids = new Set();
  for (const gate of policy.quality) {
    if (!identifier(gate.id) || ids.has(gate.id) || typeof gate.blocking !== 'boolean') throw new Error('invalid quality rule');
    ids.add(gate.id);
    if (gate.kind === 'npm' && present(gate.script) && /^[a-z][a-z0-9:-]*$/.test(gate.script)) continue;
    if (gate.kind === 'node-test' && Array.isArray(gate.files) && gate.files.length &&
        gate.files.every(file => present(file) && /^(?:[a-zA-Z0-9_-]+\/)+[a-zA-Z0-9_-]+\.test\.mjs$/.test(file))) continue;
    throw new Error('unsupported check command: ' + gate.id);
  }
  if (!policy.quality.some(gate => gate.blocking)) throw new Error('blocking check required');
  if (baseline) return;
  for (const item of requirements(request).values()) {
    if (!policy.features[item.feature]?.includes(item.id)) throw new Error('unmapped acceptance: ' + key(item));
  }
}

export function combineChecks(base, head) {
  if (base && base.verifier !== head.verifier) throw new Error('verifier change needs separate review');
  const gates = new Map();
  for (const gate of [...(base?.quality ?? []), ...head.quality]) {
    const previous = gates.get(gate.id);
    if (previous && !isDeepStrictEqual(previous, gate)) throw new Error('changed gate: ' + gate.id);
    gates.set(gate.id, gate);
  }
  return [...gates.values()];
}

export function buildBrief(plan, request, runId, stage) {
  const criteria = requirements(request);
  if (request.repository !== plan.repository) throw new Error('wrong repository');
  for (const [feature, ids] of Object.entries(plan.features)) {
    for (const id of ids) {
      if (!criteria.has(key({ feature, id }))) throw new Error('missing acceptance: ' + feature + '/' + id);
    }
  }
  return {
    repository: plan.repository, head_sha: plan.headSha, stage, run_id: runId,
    objective: request.objective, risk: plan.risk, surface: plan.surface, criteria: [...criteria.values()],
  };
}

export function approveReview(brief, request, review) {
  if (!present(review.reviewer) || person(review.reviewer) === person(request.implementer)) throw new Error('fresh QA required');
  if (review.brief_sha256 !== digest(brief) || ['stage', 'run_id', 'head_sha'].some(k => review[k] !== brief[k])) {
    throw new Error('stale QA decision');
  }
  if (['fail', 'blocked'].includes(review.result) && present(review.reason)) return review.result;
  if (review.result !== 'pass' || !Array.isArray(review.checks)) throw new Error('incomplete decision');
  const pending = new Set(brief.criteria.map(key));
  for (const check of review.checks) {
    if (!identifier(check.feature) || !identifier(check.id) || check.result !== 'pass' ||
        !present(check.observed) || !pending.delete(key(check))) throw new Error('invalid QA check');
  }
  if (pending.size) throw new Error('missing QA checks');
  return 'pass';
}
