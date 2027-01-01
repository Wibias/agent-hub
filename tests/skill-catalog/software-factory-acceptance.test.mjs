import assert from 'node:assert/strict';
import test from 'node:test';
import { approveReview, buildBrief, digest } from '../../scripts/factory/contract.mjs';

const request = {
  repository: 'fixture/pilot', objective: 'Check the room and the overlay',
  author: 'product', implementer: 'builder',
  criteria: [
    { feature: 'room', id: 'guest', action: 'join', expected: 'guest present' },
    { feature: 'overlay', id: 'name', action: 'rename', expected: 'name visible' },
  ],
};
const selection = { repository: request.repository, surface: 'web', risk: 'high',
  headSha: 'a'.repeat(40), features: { room: ['guest'], overlay: ['name'] } };
const room = { feature: 'room', id: 'guest', observed: 'player seen', result: 'pass' };
const overlay = { feature: 'overlay', id: 'name', observed: 'name seen', result: 'pass' };
const variations = [
  [room, overlay], [overlay, room], [], [room], [overlay], [room, room], [overlay, overlay],
  [room, overlay, room], [room, { ...overlay, id: 'guest' }],
  [room, { ...overlay, feature: 'room' }], [room, { ...overlay, result: 'blocked' }],
  [room, { ...overlay, observed: '  ' }], [room, { ...overlay, observed: [] }],
  [room, { ...overlay, id: ['name'] }], [room, { ...overlay, feature: ['overlay'] }],
  [room, { ...overlay, id: null }], [room, { ...overlay, feature: null }],
];

test('bounded QA acceptance admits only the two complete permutations with matching identity', () => {
  let total = 0;
  let accepted = 0;
  const mismatches = [];
  for (const stage of ['candidate', 'staging', 'replay']) {
    const brief = buildBrief(selection, request, 'run-one', stage);
    const hash = digest(brief);
    for (let mask = 0; mask < 64; mask++) {
      for (const [index, checks] of variations.entries()) {
        const decision = {
          reviewer: mask & 1 ? ' BUILDER ' : 'qa',
          head_sha: mask & 2 ? 'b'.repeat(40) : selection.headSha,
          run_id: mask & 4 ? 'other' : 'run-one',
          stage: mask & 8 ? (stage === 'candidate' ? 'staging' : 'candidate') : stage,
          brief_sha256: mask & 16 ? '0'.repeat(64) : hash,
          result: mask & 32 ? 'fail' : 'pass', reason: 'test decision', checks,
        };
        let passed = false;
        try {
          passed = approveReview(brief, request, decision) === 'pass';
        } catch (error) {
          if (!/fresh QA|required|stale QA|invalid QA|missing QA/.test(error.message)) throw error;
        }
        total++;
        if (passed) accepted++;
        // Independent finite oracle. Only rows 0 and 1 are valid task permutations.
        if (passed !== (mask === 0 && index < 2)) mismatches.push({ stage, mask, index, checks });
      }
    }
  }
  assert.equal(total, 3264);
  assert.deepEqual(mismatches, []);
  assert.equal(accepted, 6);
});
