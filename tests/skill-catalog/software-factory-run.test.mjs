import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    stage, policy: { rollback: 'retain build' }, id: 'example', dir: join(root, headSha, stage) };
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
      for (const id of ['structure', 'launch', 'doctor', 'drive', 'cleanup', 'seal-room', 'verify-room']) gate(id);
      save(join(dir, 'room/receipt.json'), { run: run.run_id });
      save(join(dir, 'room/execution.json'), { run: run.run_id });
    },
  };
}

function verdict(target, run) {
  const path = join(target.dir, 'review.json');
  save(path, { reviewer: 'qa', result: 'pass', brief_sha256: run.brief_sha256, head_sha: run.head_sha,
    stage: run.stage, run_id: run.run_id, checks: [{ feature: 'room', id: 'join', result: 'pass', observed: 'two players' }] });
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
  const retried = execute(ctx, target, () => ({ quality() { throw new Error('admission unavailable'); } }));
  assert.equal(retried.result, 'blocked');
  assert.equal(status(ctx, target).phase, 'stopped');
  assert.throws(() => review(ctx, target, file), /no pending/);
  assert.equal(execute(ctx, target, fixture).attempt, 3);
  assert.throws(() => review(ctx, target, file), /stale/);
  assert.throws(() => execute(ctx, target, fixture), /budget/);
  assert.equal(metrics(ctx).count, 3);
  assert.equal(metrics(ctx).runs[0].cost, null);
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

test('a concurrent writer cannot replace an in-progress run', t => {
  const { ctx, target } = setup(t);
  mkdirSync(join(target.dir, 'active'), { recursive: true });
  assert.throws(() => execute(ctx, target, fixture), /EEXIST/);
});
