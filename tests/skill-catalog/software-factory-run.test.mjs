import assert from 'node:assert/strict';
import test from 'node:test';
import fs, { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execute, metrics, review, status } from '../../scripts/factory/runner.mjs';
import { git, load, save } from '../../scripts/factory/project.mjs';
import { completeTap, fileHash } from '../../scripts/factory/commands.mjs';

test('a silent zero exit, empty selection, skip, cancellation or partial TAP summary is not a pass', () => {
  const summary = '# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  assert.ok(completeTap(summary));
  for (const invalid of ['', summary.replaceAll('2', '0'), summary.replace('skipped 0','skipped 1'),
    summary.replace('cancelled 0','cancelled 1'), summary.replace('pass 2','pass 1'), summary + summary]) {
    assert.equal(completeTap(invalid), false);
  }
});

// A deterministic transport fixture exercises the state machine, not application QA.
function setup(t, stage = 'candidate') {
  const project = mkdtempSync(join(tmpdir(), 'factory-fixture-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  git(project, 'init', '-q');
  git(project, '-c', 'user.name=Factory', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'sample', '--allow-empty');
  const headSha = git(project, 'rev-parse', 'HEAD');
  const repository = 'fixture/game';
  const root = join(project, '.git', 'test-proof');
  const ctx = { project, repository, root, receipts: {
    readRuntimeVerificationReceipt({ receiptPath, runId }) {
      return { status: load(receiptPath).run === runId ? 'pass_current' : 'stale' };
    },
  } };
  const target = { selection: { repository, headSha, features: { room: ['join'] }, risk: 'high', surface: 'web' },
    gates: [{ id: 'canary', blocking: true }], request: { objective: 'play', repository, author: 'product', implementer: 'builder',
      criteria: [{ feature: 'room', id: 'join', action: 'join', expected: 'guest present' }] },
    stage, policy: { rollback: 'retain build' }, id: 'a'.repeat(64), dir: join(root, headSha, stage) };
  return { ctx, target, project };
}

function fixture(ctx, target, run, dir) {
  function gate(id) {
    const file = join(dir, id + '.log');
    writeFileSync(file, 'fixture');
    run.gates.push({ id, result: 'pass', exit: 0, log_sha256: fileHash(file) });
  }
  return {
    quality: () => gate('quality-canary'),
    browser() {
      for (const id of ['structure', 'launch', 'doctor', 'drive', 'cleanup']) gate(id);
      for (const feature of Object.keys(target.selection.features)) {
        gate('seal-' + feature);
        gate('verify-' + feature);
        save(join(dir, feature, 'receipt.json'), { run: run.run_id });
        save(join(dir, feature, 'execution.json'), { run: run.run_id });
      }
    },
  };
}

const unavailable = () => ({ quality() { throw new Error('admission unavailable'); } });

function verdict(target, run) {
  const path = join(target.dir, 'review.json');
  save(path, { reviewer: 'qa', result: 'pass', brief_sha256: run.brief_sha256, head_sha: run.head_sha,
    stage: run.stage, run_id: run.run_id, checks: target.request.criteria.map(({ feature, id }) =>
      ({ feature, id, result: 'pass', observed: 'two players' })) });
  return path;
}

test('no green before independent review, after tampering, or after a failed same-head retry', t => {
  const { ctx, target } = setup(t);
  const first = execute(ctx, target, fixture);
  assert.equal(first.phase, 'awaiting-review');
  assert.equal(status(ctx, target).result, 'blocked');
  const file = verdict(target, first);
  assert.equal(review(ctx, target, file).result, 'pass');
  assert.equal(status(ctx, target).result, 'pass');
  writeFileSync(join(target.dir, 'attempts', first.run_id, 'drive.log'), 'changed');
  assert.throws(() => status(ctx, target), /changed/);
  const retried = execute(ctx, target, unavailable);
  assert.equal(retried.result, 'blocked');
  assert.equal(status(ctx, target).phase, 'stopped');
  assert.throws(() => review(ctx, target, file), /no pending/);
  assert.equal(execute(ctx, target, fixture).attempt, 3);
  assert.throws(() => review(ctx, target, file), /stale/);
  assert.throws(() => execute(ctx, target, fixture), /budget/);
  assert.equal(metrics(ctx).count, 3);
  assert.equal(metrics(ctx).runs[0].cost, null);
});

test('receipt checks receive the exact frozen actions scoped to each feature', t => {
  const { ctx, target } = setup(t);
  target.selection.features = { room: ['join', 'count'], overlay: ['join'] };
  target.request.criteria.push(
    { feature: 'room', id: 'count', action: 'Read player count', expected: 'two' },
    { feature: 'overlay', id: 'join', action: 'Observe guest name', expected: 'name visible' });
  const expected = { room: { join: 'join', count: 'Read player count' }, overlay: { join: 'Observe guest name' } };
  const read = ctx.receipts.readRuntimeVerificationReceipt;
  ctx.receipts.readRuntimeVerificationReceipt = input => {
    assert.deepEqual(input.requiredActions, expected[input.feature]);
    return read(input);
  };
  const run = execute(ctx, target, fixture);
  assert.equal(run.phase, 'awaiting-review', run.reason);
  assert.equal(review(ctx, target, verdict(target, run)).result, 'pass');
  assert.equal(status(ctx, target).result, 'pass');
});

test('status excludes a same-head retry while it is checking the approved proof', t => {
  const { ctx, target } = setup(t);
  const run = execute(ctx, target, fixture);
  review(ctx, target, verdict(target, run));
  const retry = () => execute(ctx, target, unavailable);
  const read = ctx.receipts.readRuntimeVerificationReceipt;
  let raced = false;
  ctx.receipts.readRuntimeVerificationReceipt = input => {
    if (!raced) {
      raced = true;
      assert.throws(retry, /EEXIST/);
    }
    return read(input);
  };
  assert.equal(status(ctx, target).run_id, run.run_id);
  assert.ok(raced);
  assert.equal(retry().phase, 'stopped');
  assert.equal(status(ctx, target).result, 'blocked');
});

test('interleaving intakes preserves the archived retry budget and attempt numbers', t => {
  const { ctx, target } = setup(t);
  const other = { ...target, id: 'b'.repeat(64) };
  const attempt = item => execute(ctx, item, unavailable).attempt;
  assert.deepEqual([target, other, target, target, other].map(attempt), [1, 1, 2, 3, 2]);
  assert.throws(() => attempt(target), /budget/);
  assert.equal(status(ctx, other).attempt, 2);
  const { runs } = metrics(ctx);
  assert.deepEqual(runs.filter(r => r.intake === target.id).map(r => r.attempt).sort(), [1, 2, 3]);
  assert.deepEqual(runs.filter(r => r.intake === other.id).map(r => r.attempt).sort(), [1, 2]);
});

test('staging review and status reject a superseded same-head candidate approval', t => {
  const { ctx, target: candidate } = setup(t);
  function approveCandidateAndPlanStaging() {
    const run = execute(ctx, candidate, fixture);
    review(ctx, candidate, verdict(candidate, run));
    return { ...candidate, stage: 'staging', dir: join(ctx.root, run.head_sha, 'staging'),
      lineage: { candidate_sha: run.head_sha, candidate_run_id: run.run_id },
      checkCandidate() {
        const current = load(join(candidate.dir, 'run.json'));
        if (current.result !== 'pass' || current.run_id !== run.run_id) throw new Error('candidate changed');
      } };
  }
  const first = approveCandidateAndPlanStaging();
  const pending = execute(ctx, first, fixture);
  const second = approveCandidateAndPlanStaging();
  assert.throws(() => review(ctx, first, verdict(first, pending)), /candidate changed/);
  assert.equal(load(join(first.dir, 'run.json')).phase, 'awaiting-review');
  const fresh = execute(ctx, second, fixture);
  assert.equal(fresh.attempt, 2);
  assert.equal(review(ctx, second, verdict(second, fresh)).result, 'pass');
  assert.equal(status(ctx, second).result, 'pass');
  assert.equal(execute(ctx, candidate, unavailable).phase, 'stopped');
  assert.throws(() => status(ctx, second), /candidate changed/);
});

test('staging locks the separate candidate and rechecks a moving integration ref before pass', t => {
  const { ctx, target } = setup(t, 'staging');
  const headSha = 'c'.repeat(40);
  const candidate = { ...target, stage: 'candidate', selection: { ...target.selection, headSha },
    dir: join(ctx.root, headSha, 'candidate') };
  const retry = () => execute(ctx, candidate, fixture);
  let moved = false;
  target.lineage = { candidate_sha: headSha, candidate_run_id: 'approved' };
  target.checkCandidate = () => {
    assert.throws(retry, /EEXIST/);
    if (moved) throw new Error('integration moved');
  };
  const file = verdict(target, execute(ctx, target, fixture));
  const read = ctx.receipts.readRuntimeVerificationReceipt;
  function moveDuringRead(input) {
    assert.throws(retry, /EEXIST/);
    if (input.receiptPath === join(target.dir, 'room', 'receipt.json')) moved = true;
    return read(input);
  }
  ctx.receipts.readRuntimeVerificationReceipt = moveDuringRead;
  assert.throws(() => review(ctx, target, file), /integration moved/);
  assert.equal(load(join(target.dir, 'run.json')).result, 'blocked');
  moved = false;
  ctx.receipts.readRuntimeVerificationReceipt = read;
  assert.equal(review(ctx, target, file).result, 'pass');
  ctx.receipts.readRuntimeVerificationReceipt = moveDuringRead;
  assert.throws(() => status(ctx, target), /integration moved/);
});

for (const stage of ['candidate', 'staging']) {
  for (const action of ['review', 'status']) {
    test(`${stage} ${action} rejects a checkout changed during the last receipt read`, t => {
      const { ctx, target, project } = setup(t, stage);
      if (stage === 'staging') {
        target.lineage = { candidate_sha: target.selection.headSha, candidate_run_id: 'approved' };
        target.checkCandidate = () => assert.equal(git(project, 'rev-parse', target.lineage.candidate_sha),
          target.selection.headSha);
      }
      const file = verdict(target, execute(ctx, target, fixture));
      if (action === 'status') review(ctx, target, file);
      const read = ctx.receipts.readRuntimeVerificationReceipt;
      ctx.receipts.readRuntimeVerificationReceipt = input => {
        if (input.receiptPath === join(target.dir, 'room', 'receipt.json')) {
          if (stage === 'candidate') writeFileSync(join(project, 'new.txt'), 'dirty');
          else git(project, '-c', 'user.name=Factory', '-c', 'user.email=fixture@example.invalid',
            'commit', '-qm', 'move HEAD', '--allow-empty');
        }
        return read(input);
      };
      assert.throws(() => action === 'status' ? status(ctx, target) : review(ctx, target, file),
        /clean committed HEAD|stale attempt/);
      if (action === 'review') assert.equal(load(join(target.dir, 'run.json')).result, 'blocked');
    });
  }
}

function failRename(t, step, operation) {
  const rename = fs.renameSync;
  let calls = 0;
  const mock = t.mock.method(fs, 'renameSync', (...args) => {
    if (++calls === step) throw new Error('simulated sharing violation');
    return rename(...args);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(operation, /sharing violation/);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
  }
}

for (const step of [2, 3, 4]) {
  test('an interrupted rejection cannot be replaced by a pass after rename failure ' + step, t => {
    const { ctx, target } = setup(t);
    const run = execute(ctx, target, fixture);
    const approval = verdict(target, run);
    const rejection = join(target.dir, 'reject.json');
    save(rejection, { ...load(approval), result: 'fail', reason: 'Wrong behavior' });
    failRename(t, step, () => review(ctx, target, rejection));
    assert.throws(() => review(ctx, target, approval), /decision|archive/);
    assert.deepEqual(load(join(target.dir, 'attempts', run.run_id, 'decision.json')), load(rejection));
    if (step === 4) assert.throws(() => status(ctx, target), /archive/);
    assert.equal(execute(ctx, target, fixture).attempt, 2);
  });
}

for (const step of [1, 2, 3, 4]) {
  test('retry is either uncommitted or invalidates approval after startup rename ' + step + ' fails', t => {
    const { ctx, target } = setup(t);
    const run = execute(ctx, target, fixture);
    review(ctx, target, verdict(target, run));
    const files = fs.readdirSync(target.dir).sort();
    failRename(t, step, () => execute(ctx, target, unavailable));
    assert.deepEqual(fs.readdirSync(target.dir).sort(), files);
    assert.equal(status(ctx, target).result, step === 1 ? 'pass' : 'blocked');
    assert.equal(metrics(ctx).count, 1);
    assert.equal(execute(ctx, target, fixture).attempt, 2);
    assert.equal(metrics(ctx).count, 2);
  });
}

test('a damaged committed attempt cannot silently lower the retry count', t => {
  const { ctx, target } = setup(t);
  const run = execute(ctx, target, unavailable);
  const file = join(target.dir, 'attempts', run.run_id, 'run.json');
  for (const change of [{ intake: undefined }, { run_id: 'wrong' }, { stage: 'replay' }, { result: 'pass' }]) {
    save(file, { ...run, ...change });
    assert.throws(() => execute(ctx, target, fixture), /invalid.*attempt/);
    assert.throws(() => metrics(ctx), /invalid.*attempt/);
  }
});

test('missing cleanup blocks and staging failure only recommends recovery', t => {
  const { ctx, target } = setup(t, 'staging');
  const run = execute(ctx, target, (...args) => {
    const lanes = fixture(...args);
    return { ...lanes, browser() {
      lanes.browser();
      args[2].gates = args[2].gates.filter(row => row.id !== 'cleanup');
    } };
  });
  assert.equal(run.result, 'blocked');
  const recovery = load(join(target.dir, 'attempts', run.run_id, 'recovery.json'));
  assert.equal(recovery.executed, false);
  assert.equal(recovery.recommendation, target.policy.rollback);
  assert.match(recovery.reason, /cleanup/);
});

test('feature directories cannot occupy the writer lock or attempt archive', t => {
  const { ctx, target } = setup(t);
  for (const name of ['active', 'attempts']) {
    const selection = { ...target.selection, features: { [name]: ['join'] } };
    const request = { ...target.request, criteria: [{ ...target.request.criteria[0], feature: name }] };
    const collision = { ...target, selection, request };
    assert.throws(() => execute(ctx, collision, fixture), /reserved feature/);
    assert.throws(() => status(ctx, collision), /reserved feature/);
  }
  assert.equal(metrics(ctx).count, 0);
  // Older runs could leave feature files directly in the archive root.
  save(join(target.dir, 'attempts', 'receipt.json'), {});
  assert.equal(execute(ctx, target, fixture).attempt, 1);
  assert.equal(metrics(ctx).count, 1);
});

test('a concurrent writer cannot replace an in-progress run', t => {
  const { ctx, target } = setup(t);
  mkdirSync(join(target.dir, 'active'), { recursive: true });
  assert.throws(() => execute(ctx, target, fixture), /EEXIST/);
});
