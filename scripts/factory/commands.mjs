import { spawnSync } from '../../lib/spawn.mjs';
import { closeSync, existsSync, lstatSync, openSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { load } from './project.mjs';

const validator = fileURLToPath(new URL('../../skills/verification-harness/scripts/validate-verification-skill.mjs', import.meta.url));

export function npmCli() {
  const bin = dirname(process.execPath);
  const cli = [join(bin, 'node_modules/npm/bin/npm-cli.js'), resolve(bin, '../lib/node_modules/npm/bin/npm-cli.js')]
    .find(existsSync);
  if (!cli) throw new Error('npm must be installed with Node for npm gates');
  return cli;
}

function readArtifact(file) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 16 * 1024 * 1024) {
    throw new Error('Delivery requires a regular file of at most 16 MiB. Check ' + file);
  }
  return readFileSync(file);
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const fileHash = file => hash(readArtifact(file));

export function completeTap(text) {
  const rows = [...text.matchAll(/^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\r?$/gm)];
  const counts = Object.fromEntries(rows.map(([, key, n]) => [key, Number(n)]));
  return rows.length === 6 && counts.tests > 0 && counts.pass === counts.tests &&
    counts.fail === 0 && counts.skipped === 0 && counts.cancelled === 0 && counts.todo === 0;
}

export function commands(ctx, target, run, attempt) {
  let launched = false;

  function node(id, args, blocking = true, checkTap = false) {
    const file = join(attempt, id + '.log');
    const fd = openSync(file, 'wx', 0o600);
    const started = Date.now();
    let result, diagnostics;
    try {
      if (id === 'inspect') diagnostics = openSync(join(attempt, 'inspect.stderr.log'), 'wx', 0o600);
      // The project owns supervision and teardown. No shell, eval or process-tree cleanup.
      const env = { ...process.env };
      // A child inheriting this marker silently skips all files and exits zero.
      delete env.NODE_TEST_CONTEXT;
      result = spawnSync(process.execPath, args, {
        cwd: ctx.project, env, windowsHide: true, stdio: ['ignore', fd, diagnostics ?? fd],
      });
      if (id === 'launch') launched = !result.error && !result.signal && result.status === 0;
    } finally {
      try {
        closeSync(fd);
      } finally {
        if (diagnostics !== undefined) closeSync(diagnostics);
      }
    }
    let log, readError;
    try {
      log = readArtifact(file);
    } catch (error) {
      readError = error;
    }
    const completed = !readError && !result.error && !result.signal;
    const passed = completed && result.status === 0 && (!checkTap || completeTap(log.toString('utf8')));
    const failed = completed && result.status === 1 && (id === 'drive' || id.startsWith('quality-'));
    const verdict = passed ? 'pass' : failed ? 'fail' : 'blocked';
    run.gates.push({ id, blocking, result: verdict,
      exit: result.status, duration_ms: Date.now() - started, log_sha256: log ? hash(log) : null });
    if (blocking && !passed) {
      const error = readError ?? new Error(id + ' did not pass. See ' + file);
      error.verdict = verdict;
      throw error;
    }
    return file;
  }

  function quality() {
    for (const gate of target.gates) {
      const args = gate.kind === 'npm' ? [npmCli(), 'run', gate.script] : ['--test', '--test-reporter=tap', ...gate.files];
      node('quality-' + gate.id, args, gate.blocking, gate.kind === 'node-test');
    }
  }

  function browser() {
    const names = Object.keys(target.selection.features);
    const control = (id, ...args) => node(id, [target.entry, ...args, '--json']);
    node('structure', [validator, target.rootPath]);
    const owner = ['--stage', run.stage, '--run-id', run.run_id];
    let primary;
    launched = false;
    try {
      control('launch', 'launch', ...owner);
      control('doctor', 'doctor');
      control('drive', 'drive', ...names);
    } catch (error) {
      primary = error;
    }
    try {
      // Launch can reject a previous session. Some helpers clean the current session unconditionally.
      if (!launched) {
        const { session } = load(control('inspect', 'inspect'));
        if (!session || session.runId !== run.run_id || session.stage !== run.stage ||
            (session.headSha !== undefined && session.headSha !== run.head_sha) ||
            (session.repository !== undefined && session.repository !== run.repository)) {
          throw new Error('Cleanup skipped: launch ownership unconfirmed');
        }
      }
      control('cleanup', 'cleanup', ...owner);
    } catch (cleanup) {
      if (!primary) throw cleanup;
      primary.message += '\n' + cleanup.message;
    }
    if (primary) throw primary;
    for (const feature of names) {
      const receipt = join(attempt, feature, 'receipt.json');
      control('seal-' + feature, 'receipt', '--feature', feature, '--out', receipt);
      const checks = target.selection.features[feature].flatMap(id => ['--check', id]);
      node('verify-' + feature, [validator, target.rootPath, '--receipt', receipt, '--require-proof',
        '--repo', run.repository, '--head', run.head_sha, '--stage', run.stage, '--run-id', run.run_id,
        '--surface', target.selection.surface, '--feature', feature, ...checks]);
    }
  }
  return { quality, browser };
}
