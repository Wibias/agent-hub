import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  orderProofSources,
  orderStopCandidates,
  proofPayloadRejection,
  resolveNestedProofPath,
} from '../scripts/proof-lookup.mjs';

const now = Date.parse('2026-11-22T12:00:00.000Z');
const promptAt = '2026-11-22T11:59:00.000Z';
const proof = '/tmp/design-with-ai/iteration-proof.json';

function currentProof(overrides = {}) {
  return {
    generator: 'design-with-ai/run-iteration-gate.mjs',
    executedAt: '2026-11-22T11:59:30.000Z',
    sourceRoot: '/tmp/product',
    receipt: { path: '/tmp/product/.design-with-ai/receipt.json' },
    baseline: { path: '/tmp/product/.design-with-ai/baseline.json' },
    ledger: { path: '/tmp/product/.design-with-ai/findings-ledger.json' },
    ...overrides,
  };
}

const payloadCases = [
  {
    name: 'malformed receipt object',
    proof: { ...currentProof(), receipt: 'receipt.json' },
    code: 'INDEX_PROOF_METADATA_INVALID',
  },
  {
    name: 'malformed missing generator',
    proof: { ...currentProof(), generator: 'hand-written' },
    code: 'INDEX_PROOF_METADATA_INVALID',
  },
  {
    name: 'malformed relative receipt path',
    proof: currentProof({ receipt: { path: 'receipt.json' } }),
    code: 'INDEX_PROOF_METADATA_INVALID',
  },
  {
    name: 'stale receipt from before the turn',
    proof: currentProof({ executedAt: '2026-11-22T11:00:00.000Z' }),
    code: 'INDEX_PROOF_OUTSIDE_TURN_TIME',
  },
  {
    name: 'stale receipt from the future',
    proof: currentProof({ executedAt: '2026-11-22T12:02:00.000Z' }),
    code: 'INDEX_PROOF_OUTSIDE_TURN_TIME',
  },
  {
    name: 'receipt inside the turn window',
    proof: currentProof(),
    code: null,
  },
];

for (const item of payloadCases) {
  test(item.name, () => {
    assert.equal(proofPayloadRejection(item.proof, { promptAt, now }), item.code);
  });
}

function wrapResult(times, leaf) {
  let value = leaf;
  for (let i = 0; i < times; i += 1) value = { result: value };
  return value;
}

const nestedCases = [
  {
    name: 'nested proofPath inside a tool result string',
    value: { content: [{ type: 'text', text: JSON.stringify({ proofPath: proof }) }] },
    expected: proof,
  },
  {
    name: 'relative proofPath is not a proof',
    value: { proofPath: 'iteration-proof.json' },
    expected: null,
  },
  {
    name: 'prose that merely mentions a path is not a proof',
    value: { stdout: `wrote ${proof}` },
    expected: null,
  },
  {
    name: 'proof five results deep is still found',
    value: wrapResult(5, { proofPath: proof }),
    expected: proof,
  },
  {
    name: 'proof buried past the depth limit stays hidden',
    value: wrapResult(6, { proofPath: proof }),
    expected: null,
  },
];

for (const item of nestedCases) {
  test(item.name, () => {
    assert.equal(resolveNestedProofPath(item.value), item.expected);
  });
}

test('explicit hints outrank scanned files and the gate index', () => {
  const reg = resolve('reg.json');
  const fall = resolve('fall.json');
  const newer = resolve('newer.json');
  const older = resolve('older.json');
  const hint = resolve('hint.json');
  const order = orderProofSources({
    registered: [reg],
    fallback: [fall],
    anchored: [newer, older],
    hinted: [hint],
  });
  assert.deepEqual(order, [hint, older, newer, fall, reg]);
  const preIndexOrder = [hint, newer, older, fall];
  assert.equal([...preIndexOrder].reverse()[0], fall);
  assert.notEqual(order[0], fall);
});

test('a path recorded both as a hint and an index entry keeps one slot', () => {
  const shared = resolve('shared.json');
  const hint = resolve('hint.json');
  const reg = resolve('reg.json');
  assert.deepEqual(orderProofSources({
    registered: [reg, shared],
    hinted: [shared, hint],
  }), [hint, shared, reg]);
});

test('stop tries artifact candidates before older gate commands', () => {
  assert.deepEqual(
    orderStopCandidates(['gate-old', 'gate-new'], ['hint', 'scan']),
    ['hint', 'scan', 'gate-new', 'gate-old'],
  );
});
