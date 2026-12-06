import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepareSpawn, resolveCommand, spawnOptions, spawnSync } from '../../lib/spawn.mjs';
import {
  checkDirectSpawn,
  diffDirectSpawn,
  directSpawnFiles,
  isDirectSpawn,
  readSpawnAllowlist,
} from '../../scripts/direct-spawn-ratchet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('windowsHide cannot be turned off and Windows shims prefer .exe over .cmd', () => {
  assert.equal(spawnOptions({ windowsHide: false, encoding: 'utf8' }).windowsHide, true);
  const hooks = {
    platform: 'win32',
    pathEnv: 'C:\\Tools',
    pathExt: '.COM;.EXE;.BAT;.CMD',
    exists: candidate => candidate.endsWith('\\npm.EXE') || candidate.endsWith('\\npm.CMD'),
  };
  assert.equal(resolveCommand('npm', {}, hooks), 'C:\\Tools\\npm.EXE');
  const batch = prepareSpawn('npm', ['install'], { shell: false, windowsHide: false }, {
    ...hooks,
    exists: candidate => candidate.endsWith('\\npm.CMD'),
  });
  assert.equal(batch.command, 'C:\\Tools\\npm.CMD');
  assert.equal(batch.options.windowsHide, true);
  assert.equal(batch.options.shell, true);
  const git = prepareSpawn('git', ['status'], { windowsHide: false }, {
    ...hooks,
    exists: candidate => candidate.endsWith('\\git.EXE'),
  });
  assert.equal(git.command, 'C:\\Tools\\git.EXE');
  assert.equal(git.options.windowsHide, true);
  assert.equal(git.options.shell, undefined);
  assert.equal(resolveCommand('git', {}, { platform: 'linux' }), 'git');
});

test('spawnSync runs a command through the wrapper', () => {
  const result = spawnSync(process.execPath, ['-e', 'process.exitCode = 0'], { encoding: 'utf8' });
  assert.equal(result.status, 0);
});

test('reverting git freshness to node:child_process is a direct spawn again', () => {
  const current = readFileSync(resolve(root, 'memory-engine/git-freshness.mjs'), 'utf8');
  assert.equal(isDirectSpawn(current), false);
  const reverted = current.replaceAll('../lib/spawn.mjs', 'node:child_process');
  assert.equal(isDirectSpawn(reverted), true);
});

test('migrated git freshness is not baselined and a remaining direct spawn is', () => {
  const found = directSpawnFiles(root);
  const allow = readSpawnAllowlist(root);
  assert.equal(found.includes('memory-engine/git-freshness.mjs'), false);
  assert.equal(found.includes('scripts/verify-public-release.mjs'), false);
  assert.equal(allow.paths.includes('skills/github-delivery/scripts/lib/subprocess-policy.mjs'), true);
  assert.deepEqual(checkDirectSpawn(root), []);
});

test('dropping subprocess-policy from the allowlist reports the real direct spawn', () => {
  const found = directSpawnFiles(root);
  const allow = readSpawnAllowlist(root).paths.filter(path => path !== 'skills/github-delivery/scripts/lib/subprocess-policy.mjs');
  const problems = diffDirectSpawn(found, allow);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /subprocess-policy\.mjs/);
  assert.match(problems[0], /lib\/spawn\.mjs/);
  assert.match(problems[0], /windowsHide/);
});
