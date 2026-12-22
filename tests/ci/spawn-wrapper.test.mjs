import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawn, spawnSync } from '../../lib/spawn.mjs';

test('direct argv preserves spaces and shell metacharacters literally', () => {
  const argv = ['hello world', '&', '|', '%PATH%', '^', 'x"y', 'a;b'];
  const out = execFileSync(process.execPath, ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...argv], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(out), argv);
});

test('shell execution is explicitly rejected', () => {
  for (const shell of [true, 'cmd.exe']) {
    for (const launch of [execFileSync, spawn, spawnSync]) {
      assert.throws(() => launch(process.execPath, ['-v'], { shell }), /does not permit shell/);
    }
  }
});

test('exit status and captured stderr retain native execFileSync semantics', () => {
  assert.throws(() => execFileSync(process.execPath, ['-e', 'console.error("example"); process.exitCode = 7'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), error => error.status === 7 && error.stderr.includes('example'));
});

test('a real Windows cmd shim cannot be implicitly executed', { skip: process.platform !== 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'agenthub-shim-'));
  const marker = join(dir, 'ran.txt');
  const shim = join(dir, 'script.cmd');
  try {
    writeFileSync(shim, '@echo off\r\necho ran>"' + marker + '"\r\n');
    for (const launch of [execFileSync, spawn, spawnSync]) {
      assert.throws(() => launch(shim, ['&', 'echo ignored']), /batch shim/);
    }
    assert.equal(existsSync(marker), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
