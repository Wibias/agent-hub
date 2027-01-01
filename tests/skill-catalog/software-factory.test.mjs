import test from 'node:test';
import assert from 'node:assert/strict';
import { approveReview, buildBrief, checkPolicy, combineChecks, digest, requirements } from '../../scripts/factory/contract.mjs';

const criteria = [{ feature: 'room', id: 'guest', action: 'join', expected: 'two players' }];
const request = { objective: 'Check the room', repository: 'acme/game', author: 'product', implementer: 'builder', criteria };
const plan = { repository: request.repository, headSha: 'a'.repeat(40), risk: 'high', surface: 'web', features: { room: ['guest'] } };
const quality = [{ id: 'unit', kind: 'node-test', files: ['tests/example.test.mjs'], blocking: true }];
const policy = { repository: request.repository, quality, verifier: '.agents/skills/verify-game/scripts/control.mjs',
  features: plan.features, rollback: 'retain build' };

test('feature names cannot claim the execution lock or the attempt archive', () => {
  for (const feature of ['active', 'attempts']) {
    const features = { ...policy.features, [feature]: ['guest'] };
    assert.throws(() => checkPolicy({ ...policy, features }, request), /reserved feature/);
  }
});

test('the frozen request covers all selected checks without accepting implementation claims', () => {
  const brief = buildBrief(plan, request, 'run-one', 'candidate');
  assert.deepEqual(brief.criteria, criteria);
  assert.equal(brief.head_sha, plan.headSha);
  assert.equal(brief.implementer, undefined);
  assert.equal(brief.transcript, undefined);
  assert.throws(() => buildBrief({ ...plan, features: { room: ['guest', 'score'] } }, request, 'run-one', 'candidate'), /acceptance/);
  assert.throws(() => requirements({ ...request, criteria: [...criteria, ...criteria] }), /duplicate/);
  assert.throws(() => requirements({ ...request, author: request.implementer }), /independent/);
  assert.throws(() => requirements({ ...request, criteria: [] }), /criteria/);
});

test('a different reviewer must cover every observation on this stage and run', () => {
  const brief = buildBrief(plan, request, 'run-one', 'candidate');
  const decision = { reviewer: 'qa', run_id: brief.run_id, head_sha: brief.head_sha, stage: brief.stage,
    brief_sha256: digest(brief), result: 'pass', checks: [{ feature: 'room', id: 'guest', result: 'pass', observed: 'two players' }] };
  assert.equal(approveReview(brief, request, decision), 'pass');
  for (const patch of [{ reviewer: 'builder' }, { reviewer: ' BUILDER ' }, { run_id: 'old' }, { checks: [] },
    { checks: [...decision.checks, ...decision.checks] }, { stage: 'staging' }, { brief_sha256: '0' },
    { head_sha: 'b'.repeat(40) }, { checks: [{ ...decision.checks[0], observed: '' }] },
    { checks: [{ ...decision.checks[0], result: 'blocked' }] }]) {
    assert.throws(() => approveReview(brief, request, { ...decision, ...patch }));
  }
  assert.equal(approveReview(brief, request, { ...decision, result: 'fail', reason: 'wrong count' }), 'fail');
});

test('a candidate cannot drop a blocking check, switch the verifier or inject shell arguments', () => {
  checkPolicy(policy, request);
  const optional = { id: 'audit', blocking: false, kind: 'npm', script: 'audit:local' };
  const expected = [...quality, optional];
  assert.deepEqual(combineChecks(policy, { ...policy, quality: [optional] }), expected);
  assert.throws(() => combineChecks(policy, { ...policy, quality: [{ ...quality[0], blocking: false }] }));
  assert.throws(() => combineChecks(policy, { ...policy, verifier: 'scripts/other.mjs' }));
  for (const value of ['--help', '../tests/skip.mjs', 'tests/a.mjs && curl', 'C:/tests/a.test.mjs']) {
    assert.throws(() => checkPolicy({ ...policy, quality: [{ ...quality[0], files: [value] }] }, request));
    assert.throws(() => checkPolicy({ ...policy, quality: [{ ...optional, script: value }] }, request));
  }
});
