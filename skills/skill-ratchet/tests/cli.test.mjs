import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';

const execFileAsync = promisify(execFile);

test('replay with missing inputs must not silently exit successfully', async () => {
  const cli = fileURLToPath(new URL('../scripts/replay-comparison.mjs', import.meta.url));
  await assert.rejects(execFileAsync(process.execPath, [cli], { windowsHide: true }),
    error => error.code === 2 && JSON.parse(error.stderr).status === 'blocked');
});

test('preflight confines evidence to real temp directories and regular, private files', async (t) => {
  const cli = fileURLToPath(new URL('../scripts/skill-ratchet.mjs', import.meta.url));
  const root = await mkdtemp(path.join(tmpdir(), 'skill-evidence-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const temp = path.join(root, 'temp');
  const sibling = path.join(root, 'temp-other');
  await mkdir(temp);
  await mkdir(sibling);
  const save = (file) => execFileAsync(process.execPath, [
    cli, 'preflight', '--no-defaults', '--query', 'widget', '--json', '--evidence', file,
  ], { env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp } });
  const nested = path.join(temp, 'reports', 'run.json');
  for (let i = 0; i < 2; i++) {
    const { stdout } = await save(nested);
    assert.deepEqual(JSON.parse(await readFile(nested, 'utf8')), JSON.parse(stdout));
  }
  await symlink(sibling, path.join(temp, 'alias'), process.platform === 'win32' ? 'junction' : 'dir');
  const marker = path.join(sibling, 'marker');
  await writeFile(marker, 'unchanged');
  const linked = path.join(temp, 'linked.json');
  await link(marker, linked);
  for (const file of [path.join(sibling, 'run.json'), path.join(temp, 'alias', 'child', 'run.json'), linked]) {
    await assert.rejects(save(file), (error) => error.code === 1 && /OS temp/.test(error.stderr));
  }
  assert.deepEqual(await readdir(sibling), ['marker']);
  assert.equal(await readFile(marker, 'utf8'), 'unchanged');
});

test('misspelled evidence and misplaced options cannot silently downgrade the gate', async () => {
  const cli = fileURLToPath(new URL('../scripts/skill-ratchet.mjs', import.meta.url));
  const skill = fileURLToPath(new URL('../', import.meta.url));
  for (const option of ['--run-evidnce', '--evidence']) {
    await assert.rejects(execFileAsync(process.execPath, [
      cli, 'validate', '--skill-root', skill, option, 'reviews',
    ]), (error) => {
      assert.equal(error.code, 1);
      assert.ok(error.stderr.includes(option), error.stderr);
      assert.equal(error.stdout, '');
      return true;
    });
  }
});

test('help flags never require a value or run an inventory', async () => {
  const cli = fileURLToPath(new URL('../scripts/skill-ratchet.mjs', import.meta.url));
  for (const args of [['--help'], ['preflight', '--help'], ['validate', '-h']]) {
    const { stdout } = await execFileAsync(process.execPath, [cli, ...args]);
    assert.match(stdout, /preflight --query/);
    assert.match(stdout, /validate --skill-root/);
  }
});

test('preflight rejects invalid thresholds instead of reporting a successful empty inventory', async () => {
  const cli = fileURLToPath(new URL('../scripts/skill-ratchet.mjs', import.meta.url));
  for (const threshold of ['invalid', ' ', 'Infinity', '-0.1', '1.1']) {
    await assert.rejects(execFileAsync(process.execPath, [
      cli, 'preflight', '--no-defaults', '--query', 'widget', '--threshold', threshold, '--json',
    ]), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /threshold/);
      assert.equal(error.stdout, '');
      return true;
    });
  }
});

test('repository Skill Ratchet CLI exposes deterministic preflight and validate only', async () => {
  const testsDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(testsDir, '../../..');
  const cli = path.join(repoRoot, 'scripts', 'skill-ratchet.mjs');
  const { stdout } = await execFileAsync(process.execPath, [cli, 'help'], { cwd: repoRoot });

  assert.match(stdout, /preflight --query/);
  assert.match(stdout, /validate --skill-root/);
  assert.doesNotMatch(stdout, /\bqualify\b/);
  assert.doesNotMatch(stdout, /codex/i);
});

test('successful structural validation prints a bounded strong-agent review prompt and weaker-run edits', async () => {
  const testsDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(testsDir, '../../..');
  const cli = path.join(repoRoot, 'scripts', 'skill-ratchet.mjs');
  const skillRoot = path.join(repoRoot, 'skills', 'skill-ratchet');
  const { stdout } = await execFileAsync(process.execPath, [
    cli,
    'validate',
    '--skill-root', skillRoot,
  ], { cwd: repoRoot });

  assert.match(stdout, /Skill Ratchet structural validation: PASS/);
  assert.match(stdout, /Copy this prompt into the strong agent:/);
  assert.match(stdout, /This is the STRONG model review\./);
  assert.match(stdout, /one bounded review/i);
  assert.match(stdout, /Do not execute the canonical cases one by one/i);
  assert.match(stdout, /Do not create fixtures/i);
  assert.match(stdout, /strong\.json/);
  assert.match(stdout, new RegExp(skillRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(stdout, /For the weaker agent, use the exact same prompt and change only:/);
  assert.match(stdout, /This is the WEAKER model review\./);
  assert.match(stdout, /weaker\.json/);
  assert.match(stdout, /--run-evidence/);
  assert.doesNotMatch(stdout, /Run D1-D3 and N1-N3/);
  assert.doesNotMatch(stdout, /Run A1-A6/);
});
