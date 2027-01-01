import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { approveReview, buildBrief, digest } from './contract.mjs';
import { commands, fileHash } from './commands.mjs';
import { current, load, save } from './project.mjs';

const active = target => join(target.dir, 'run.json');
const archive = (target, id) => join(target.dir, 'attempts', id);
const sameTarget = (run, target) => run.head_sha === target.selection.headSha &&
  run.stage === target.stage && run.repository === target.selection.repository && run.intake === target.id &&
  run.candidate_sha === target.lineage?.candidate_sha && run.candidate_run_id === target.lineage?.candidate_run_id;

function locked(target, operation) {
  const lock = join(target.dir, 'active');
  mkdirSync(target.dir, { recursive: true });
  mkdirSync(lock);
  try {
    return operation();
  } finally {
    rmdirSync(lock);
  }
}

function persist(target, run) {
  save(join(archive(target, run.run_id), 'run.json'), run);
  save(active(target), run);
  return run;
}

function stop(target, run, error) {
  run.result = error.verdict === 'fail' ? 'fail' : 'blocked';
  run.reason = error.message;
  run.phase = 'stopped';
  run.recovery = run.stage === 'staging' ? target.policy.rollback :
    'Keep delivery blocked. Correct the failing check and rerun. Renew intake if acceptance changed.';
  save(join(archive(target, run.run_id), 'recovery.json'), {
    head_sha: run.head_sha, run_id: run.run_id, stage: run.stage, reason: run.reason,
    recommendation: run.recovery, executed: false,
  });
  return persist(target, run);
}

function verify(ctx, target, run, dir) {
  if (!sameTarget(run, target) || current(ctx.project) !== run.head_sha) throw new Error('stale attempt');
  const required = ['structure', 'launch', 'doctor', 'drive', 'cleanup',
    ...target.gates.filter(g => g.blocking).map(g => 'quality-' + g.id),
    ...Object.keys(target.selection.features).flatMap(name => ['seal-' + name, 'verify-' + name])];
  for (const id of required) {
    const rows = run.gates.filter(g => g.id === id);
    if (rows.length !== 1 || rows[0].result !== 'pass' || rows[0].exit !== 0 ||
        rows[0].log_sha256 !== fileHash(join(archive(target, run.run_id), id + '.log'))) {
      throw new Error('gate evidence missing or changed: ' + id);
    }
  }
  const hashes = {};
  for (const [feature, requiredChecks] of Object.entries(target.selection.features)) {
    const receiptPath = join(dir, feature, 'receipt.json');
    const result = ctx.receipts.readRuntimeVerificationReceipt({ ...target.selection, feature, requiredChecks,
      stage: run.stage, runId: run.run_id, requireProof: true, receiptPath });
    if (result.status !== 'pass_current') throw new Error(feature + ' ' + result.status);
    hashes[feature] = fileHash(receiptPath);
  }
  return digest(Object.fromEntries(Object.entries(hashes).sort()));
}

function loadActive(target) {
  const run = load(active(target));
  if (!sameTarget(run, target) || !/^[a-f0-9-]{36}$/.test(run.run_id)) throw new Error('wrong intake, stage or HEAD');
  return run;
}

export function execute(ctx, target, driver = commands) {
  return locked(target, () => {
    const previous = existsSync(active(target)) ? load(active(target)) : null;
    const count = previous && sameTarget(previous, target) ? previous.attempt + 1 : 1;
    if (count > 3) throw new Error('correction budget exhausted. Review the failure before a new intake');
    const run = { schema_version: 1, run_id: randomUUID(), ...target.lineage, attempt: count, intake: target.id,
      repository: ctx.repository, stage: target.stage, head_sha: target.selection.headSha, base_sha: target.base,
      risk: target.selection.risk, environment: 'local-isolated', created_at: new Date().toISOString(),
      phase: 'running', result: 'blocked', cost: null, gates: [] };
    const dir = archive(target, run.run_id);
    const brief = { ...buildBrief(target.selection, target.request, run.run_id, run.stage), ...target.lineage };
    run.brief_sha256 = digest(brief);
    run.brief = join(dir, 'qa-brief.json');
    // Invalidate any previous approval before starting work, including same-SHA retries.
    persist(target, run);
    save(run.brief, brief);
    const start = Date.now();
    try {
      const checks = driver(ctx, target, run, dir);
      checks.quality();
      checks.browser();
      run.proof_sha256 = verify(ctx, target, run, dir);
      run.phase = 'awaiting-review';
      run.reason = 'Fresh QA decision required';
      run.duration_ms = Date.now() - start;
      return persist(target, run);
    } catch (error) {
      run.duration_ms = Date.now() - start;
      return stop(target, run, error);
    }
  });
}

function recheck(ctx, target, run, decision) {
  const dir = archive(target, run.run_id);
  const brief = load(join(dir, 'qa-brief.json'));
  if (digest(brief) !== run.brief_sha256 ||
      digest({ ...buildBrief(target.selection, target.request, run.run_id, run.stage), ...target.lineage }) !== run.brief_sha256 ||
      verify(ctx, target, run, dir) !== run.proof_sha256) throw new Error('evidence changed after execution');
  return approveReview(brief, target.request, decision);
}

export function review(ctx, target, file) {
  return locked(target, () => {
    const run = loadActive(target);
    if (run.phase !== 'awaiting-review') throw new Error('no pending review');
    const decision = load(file);
    const verdict = recheck(ctx, target, run, decision);
    const dir = archive(target, run.run_id);
    save(join(dir, 'decision.json'), decision);
    run.review_sha256 = digest(decision);
    run.reviewer = decision.reviewer;
    if (verdict !== 'pass') return stop(target, run, { message: decision.reason, verdict });
    for (const name of Object.keys(target.selection.features)) {
      mkdirSync(join(target.dir, name), { recursive: true });
      for (const filename of ['execution.json', 'receipt.json']) {
        copyFileSync(join(dir, name, filename), join(target.dir, name, filename));
      }
    }
    if (verify(ctx, target, run, target.dir) !== run.proof_sha256) throw new Error('published evidence mismatch');
    run.phase = 'verified';
    run.result = 'pass';
    delete run.reason;
    return persist(target, run);
  });
}

export function status(ctx, target) {
  const run = loadActive(target);
  if (run.result !== 'pass') return run;
  const decision = load(join(archive(target, run.run_id), 'decision.json'));
  if (digest(decision) !== run.review_sha256 || recheck(ctx, target, run, decision) !== 'pass' ||
      verify(ctx, target, run, target.dir) !== run.proof_sha256) throw new Error('approval or evidence changed');
  return run;
}

export function metrics(ctx) {
  const runs = [];
  if (existsSync(ctx.root)) for (const sha of readdirSync(ctx.root).filter(s => /^[a-f0-9]{40}$/.test(s))) {
    for (const stage of ['candidate', 'staging', 'replay']) {
      const folder = join(ctx.root, sha, stage, 'attempts');
      if (!existsSync(folder)) continue;
      for (const entry of readdirSync(folder)) {
        const run = load(join(folder, entry, 'run.json'));
        if (run.repository !== ctx.repository) continue;
        const failure = run.gates.find(g => g.blocking && g.result !== 'pass');
        const first = failure?.id ?? (run.phase === 'stopped' ? (run.reviewer ? 'review' : 'execution') : null);
        runs.push({ stage, sha, intake: run.intake, attempt: run.attempt, result: run.result, phase: run.phase,
          first_failure: first, created_at: run.created_at, risk: run.risk,
          duration_ms: run.duration_ms ?? null, cost: run.cost, run_id: run.run_id,
          checks: run.gates.map(({ id, duration_ms, result }) => ({ id, duration_ms, result })) });
      }
    }
  }
  runs.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const outcomes = { pass: 0, fail: 0, blocked: 0 };
  for (const run of runs) {
    if (!Object.hasOwn(outcomes, run.result)) throw new Error('invalid archived outcome');
    outcomes[run.result]++;
  }
  const total_cost = runs.length && runs.every(run => Number.isFinite(run.cost))
    ? runs.reduce((n, run) => n + run.cost, 0) : null;
  return { repository: ctx.repository, count: runs.length, outcomes, total_cost, runs };
}
