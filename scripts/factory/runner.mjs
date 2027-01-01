import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmdirSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { approveReview, buildBrief, digest } from './contract.mjs';
import { commands, fileHash } from './commands.mjs';
import { current, load, save } from './project.mjs';

const active = target => join(target.dir, 'run.json');
const archive = (target, id) => join(target.dir, 'attempts', id);
const sameIntake = (run, target) => run.head_sha === target.selection.headSha &&
  run.stage === target.stage && run.repository === target.selection.repository && run.intake === target.id;
const sameTarget = (run, target) => sameIntake(run, target) &&
  run.candidate_sha === target.lineage?.candidate_sha && run.candidate_run_id === target.lineage?.candidate_run_id;

function readAttempt(file, dir, expectedId) {
  const run = load(file);
  const validOutcome = (run?.phase === 'verified' && run.result === 'pass') ||
    (run?.phase === 'stopped' && ['fail', 'blocked'].includes(run.result)) ||
    (['running', 'awaiting-review'].includes(run?.phase) && run.result === 'blocked');
  if (!validOutcome || run.schema_version !== 1 || !Array.isArray(run.gates) ||
      typeof run.intake !== 'string' || !/^[a-f0-9]{64}$/.test(run.intake) ||
      typeof run.repository !== 'string' || !run.repository.trim() ||
      typeof run.run_id !== 'string' || !/^[a-f0-9-]{36}$/.test(run.run_id) ||
      (expectedId !== undefined && run.run_id !== expectedId) ||
      run.stage !== basename(dir) || run.head_sha !== basename(dirname(dir)) ||
      !Number.isInteger(run.attempt) || run.attempt < 1 || run.attempt > 3) {
    throw new Error('invalid factory attempt: ' + file);
  }
  return run;
}

function* archivedRuns(dir) {
  const folder = join(dir, 'attempts');
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) yield readAttempt(join(folder, entry.name, 'run.json'), dir, entry.name);
  }
}

// Replacing an approval invalidates staging proof, but does not renew the intake's budget.
function nextAttempt(target) {
  let used = 0;
  for (const run of archivedRuns(target.dir)) {
    if (sameIntake(run, target)) used++;
  }
  return used + 1;
}

function locked(target, operation) {
  for (const feature of Object.keys(target.selection.features)) {
    if (/^(active|attempts)$/i.test(feature)) throw new Error('reserved feature: ' + feature);
  }
  return withLock(target.dir, operation);
}

function withLock(dir, operation) {
  const lock = join(dir, 'active');
  mkdirSync(dir, { recursive: true });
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

function startAttempt(target, run, brief) {
  // The active record invalidates old approvals before a retry can enter the budget.
  save(active(target), run);
  mkdirSync(join(target.dir, 'attempts'), { recursive: true });
  const pending = mkdtempSync(join(target.dir, '.pending-'));
  try {
    save(join(pending, 'run.json'), run);
    save(join(pending, 'qa-brief.json'), brief);
    renameSync(pending, archive(target, run.run_id));
  } catch (error) {
    rmSync(pending, { recursive: true, force: true });
    throw error;
  }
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
      requiredActions: Object.fromEntries(target.request.criteria.filter(c => c.feature === feature).map(c => [c.id, c.action])),
      stage: run.stage, runId: run.run_id, requireProof: true, receiptPath });
    if (result.status !== 'pass_current') throw new Error(feature + ' ' + result.status);
    hashes[feature] = fileHash(receiptPath);
  }
  return digest(Object.fromEntries(Object.entries(hashes).sort()));
}

function loadActive(target) {
  const run = readAttempt(active(target), target.dir);
  if (!sameTarget(run, target)) throw new Error('wrong intake, stage or HEAD');
  if (run.phase !== 'running' && digest(load(join(archive(target, run.run_id), 'run.json'))) !== digest(run)) {
    throw new Error('active attempt conflicts with archive');
  }
  return run;
}

export function execute(ctx, target, driver = commands) {
  return locked(target, () => {
    const count = nextAttempt(target);
    if (count > 3) throw new Error('correction budget exhausted. Review the failure before a new intake');
    const run = { schema_version: 1, run_id: randomUUID(), ...target.lineage, attempt: count, intake: target.id,
      repository: ctx.repository, stage: target.stage, head_sha: target.selection.headSha, base_sha: target.base,
      risk: target.selection.risk, environment: 'local-isolated', created_at: new Date().toISOString(),
      phase: 'running', result: 'blocked', cost: null, gates: [] };
    const dir = archive(target, run.run_id);
    const brief = { ...buildBrief(target.selection, target.request, run.run_id, run.stage), ...target.lineage };
    run.brief_sha256 = digest(brief);
    run.brief = join(dir, 'qa-brief.json');
    startAttempt(target, run, brief);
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

function lockedApproval(ctx, target, operation) {
  return locked(target, () => {
    if (target.stage !== 'staging') return operation();
    const sha = target.lineage?.candidate_sha;
    if (!/^[a-f0-9]{40}$/.test(sha) || typeof target.checkCandidate !== 'function') {
      throw new Error('staging requires candidate revalidation');
    }
    return withLock(join(ctx.root, sha, 'candidate'), () => {
      target.checkCandidate();
      return operation();
    });
  });
}

function verifyPublished(ctx, target, run) {
  if (verify(ctx, target, run, target.dir) !== run.proof_sha256) throw new Error('published evidence mismatch');
  // The candidate lock excludes retries, but Git refs can still move during verification.
  if (target.stage === 'staging') target.checkCandidate();
  if (current(ctx.project) !== run.head_sha) throw new Error('stale attempt');
}

export function review(ctx, target, file) {
  return lockedApproval(ctx, target, () => {
    const run = loadActive(target);
    if (run.phase !== 'awaiting-review') throw new Error('no pending review');
    const decision = load(file);
    const verdict = recheck(ctx, target, run, decision);
    const dir = archive(target, run.run_id);
    const recorded = join(dir, 'decision.json');
    run.review_sha256 = digest(decision);
    if (existsSync(recorded)) {
      if (digest(load(recorded)) !== run.review_sha256) throw new Error('QA decision already recorded');
    } else {
      save(recorded, decision);
    }
    run.reviewer = decision.reviewer;
    if (verdict !== 'pass') return stop(target, run, { message: decision.reason, verdict });
    for (const name of Object.keys(target.selection.features)) {
      mkdirSync(join(target.dir, name), { recursive: true });
      for (const filename of ['execution.json', 'receipt.json']) {
        copyFileSync(join(dir, name, filename), join(target.dir, name, filename));
      }
    }
    verifyPublished(ctx, target, run);
    run.phase = 'verified';
    run.result = 'pass';
    delete run.reason;
    return persist(target, run);
  });
}

export function status(ctx, target) {
  return lockedApproval(ctx, target, () => {
    const run = loadActive(target);
    if (run.result !== 'pass') return run;
    const decision = load(join(archive(target, run.run_id), 'decision.json'));
    if (digest(decision) !== run.review_sha256 || recheck(ctx, target, run, decision) !== 'pass') {
      throw new Error('approval or evidence changed');
    }
    verifyPublished(ctx, target, run);
    return run;
  });
}

export function metrics(ctx) {
  const runs = [];
  if (existsSync(ctx.root)) for (const sha of readdirSync(ctx.root).filter(s => /^[a-f0-9]{40}$/.test(s))) {
    for (const stage of ['candidate', 'staging', 'replay']) {
      for (const run of archivedRuns(join(ctx.root, sha, stage))) {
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
