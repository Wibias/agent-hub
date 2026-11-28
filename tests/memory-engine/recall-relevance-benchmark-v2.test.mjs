import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateRecallRelevanceCases } from '../../memory-engine/recall-relevance-eval.mjs';
import { filterTemporallyCurrentRecall } from '../../memory-engine/claim-temporal-validity.mjs';

const fixture = new URL('./fixtures/recall-relevance-benchmark-v2-supplement.json', import.meta.url);
const readCases = async () => JSON.parse(await readFile(fixture, 'utf8'));

test('bilingual relevance supplement preserves positive, multi-match and negative labels', async () => {
  const cases = await readCases();
  assert.equal(cases.length, 14);
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  assert.ok(cases.filter(c => c.relevantClaimIds.length === 0).length >= 5);
  assert.ok(cases.filter(c => c.relevantClaimIds.length > 1).length >= 2);
  const expectedByQuery = new Map(cases.map(c => [c.query, c.relevantClaimIds]));
  const result = await evaluateRecallRelevanceCases(cases, {
    judge: ({ query }) => ({ selected_ids: expectedByQuery.get(query), reason: 'fixture oracle' }),
  });
  assert.equal(result.counts.cases, 14);
  assert.equal(result.counts.failures, 0);
  assert.equal(result.quality.exact_selection_rate, 1);
  assert.equal(result.quality.negative_false_positive_rate, 0);
});

test('stale and time-invalid storage claims are excluded before relevance selection; unresolved current conflicts remain visible', async () => {
  const cases = await readCases();
  const current = cases[0].items.find(i => i.claim.id === 'r-db');
  const item = (id, value, state, dates = {}) => ({
    claim: { ...current.claim, id, value, state, ...dates },
    evidence: { ...current.evidence, content_redacted: value },
  });
  const old = item('old', 'Use Postgres for production.', 'superseded');
  const expired = item('expired', 'Use MySQL until migration.', 'active', { valid_until: '2026-11-28T12:00:00Z' });
  const future = item('future', 'Use CockroachDB in the future.', 'active', { valid_from: '2026-12-01T00:00:00Z' });
  const stale = item('stale', 'Use an obsolete storage adapter.', 'stale');
  const other = item('other-current', 'Use PostgreSQL for production.', 'active');
  const conflict = { claim_a: current.claim.id, claim_b: other.claim.id, state: 'open' };
  const result = filterTemporallyCurrentRecall({
    items: [old, expired, current, future, stale, other],
    conflicts: [conflict, { claim_a: current.claim.id, claim_b: old.claim.id, state: 'open' }],
  }, { now: '2026-11-28T12:00:00Z' });
  assert.deepEqual(result.items.map(i => i.claim.id), ['r-db', 'other-current']);
  assert.deepEqual(result.excluded.map(i => i.claim_id), ['old', 'expired', 'future', 'stale']);
  assert.deepEqual(result.conflicts, [conflict]);
});
