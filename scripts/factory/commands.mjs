import { spawnSync } from '../../lib/spawn.mjs';
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const validator = fileURLToPath(new URL('../../skills/verification-harness/scripts/validate-verification-skill.mjs', import.meta.url));

export function npmCli() {
  const bin = dirname(process.execPath);
  const cli = [join(bin, 'node_modules/npm/bin/npm-cli.js'), resolve(bin, '../lib/node_modules/npm/bin/npm-cli.js')]
    .find(existsSync);
  if (!cli) throw new Error('npm must be installed with Node for npm gates');
  return cli;
}

export const fileHash = file => createHash('sha256').update(readFileSync(file)).digest('hex');

export function completeTap(text) {
  const rows = [...text.matchAll(/^# (tests|pass|fail|skipped|cancelled|todo) (\d+)\r?$/gm)];
  const counts = Object.fromEntries(rows.map(([, key, n]) => [key, Number(n)]));
  return rows.length === 6 && counts.tests > 0 && counts.pass === counts.tests &&
    counts.fail === 0 && counts.skipped === 0 && counts.cancelled === 0 && counts.todo === 0;
}

export function commands(ctx, target, run, attempt) {
  function node(id, args, blocking = true, checkTap = false) {
    const file = join(attempt, id + '.log');
    const fd = openSync(file, 'wx', 0o600);
    const started = Date.now();
    let result;
    try {
      // The project owns supervision and teardown. No shell, eval or process-tree cleanup.
      const env = { ...process.env };
      // A child inheriting this marker silently skips all files and exits zero.
      delete env.NODE_TEST_CONTEXT;
      result = spawnSync(process.execPath, args, { cwd: ctx.project, env, windowsHide: true, stdio: ['ignore', fd, fd] });
    } finally {
      closeSync(fd);
    }
    const passed = !result.error && result.status === 0 && (!checkTap || completeTap(readFileSync(file, 'utf8')));
    run.gates.push({ id, blocking, result: passed ? 'pass' : result.error || result.signal ? 'blocked' : 'fail',
      exit: result.status, duration_ms: Date.now() - started, log_sha256: fileHash(file) });
    if (blocking && !passed) {
      const error = new Error(id + ' did not pass. See ' + file);
      error.verdict = run.gates.at(-1).result;
      throw error;
    }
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
    control('launch', 'launch', '--stage', run.stage, '--run-id', run.run_id);
    let primary;
    try {
      control('doctor', 'doctor');
      control('drive', 'drive', ...names);
    } catch (error) {
      primary = error;
    }
    try {
      control('cleanup', 'cleanup');
    } catch (cleanup) {
      throw new Error([primary?.message, cleanup.message].filter(Boolean).join('\n'));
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
