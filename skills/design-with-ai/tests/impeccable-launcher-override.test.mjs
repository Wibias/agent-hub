import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, chmodSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';

const windows = process.platform === 'win32';
const launcherName = windows ? 'impeccable.cmd' : 'impeccable';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'impeccable-override-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = join(root, 'launcher files');
  const fallback = join(root, 'fallback binaries');
  mkdirSync(scripts);
  mkdirSync(fallback);
  const launcher = join(scripts, launcherName);
  copyFileSync(new URL('../internal/impeccable/scripts/' + launcherName, import.meta.url), launcher);
  if (!windows) chmodSync(launcher, 0o755);
  const marker = join(root, 'fallback-called');
  const fake = join(fallback, launcherName);
  writeFileSync(fake, windows
    ? '@echo off\r\necho called>>"%TEST_FALLBACK_MARKER%"\r\nif /I "%~1"=="engine-probe" (echo impeccable-engine 0.1.36& exit /b 0)\r\necho fallback-engine\r\nexit /b 0\r\n'
    : '#!/bin/sh\nprintf "called\\n" >> "$TEST_FALLBACK_MARKER"\nif [ "$1" = engine-probe ]; then echo "impeccable-engine 0.1.36"; else echo fallback-engine; fi\n',
    { mode: 0o755 });
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(IMPECCABLE_|TEST_FALLBACK_MARKER$|PATH$|HOME$|USERPROFILE$|TEMP$|TMP$)/i.test(key)) delete env[key];
  }
  const systemPath = windows ? join(process.env.SystemRoot || 'C:\\Windows', 'System32') : '/usr/bin:/bin';
  Object.assign(env, {
    PATH: fallback + delimiter + systemPath,
    HOME: root, USERPROFILE: root, TEMP: root, TMP: root,
    IMPECCABLE_HOME: join(root, 'cache'), IMPECCABLE_DOWNLOAD_BASE: 'http://127.0.0.1:9',
    TEST_FALLBACK_MARKER: marker,
  });
  return {
    root, marker,
    run(override) {
      const current = { ...env };
      if (override !== undefined) current.IMPECCABLE_BIN = override;
      const command = windows ? (process.env.ComSpec || join(systemPath, 'cmd.exe')) : '/bin/sh';
      const args = windows ? ['/d', '/s', '/c', `""${launcher}" --version"`] : [launcher, '--version'];
      const result = spawnSync(command, args, { cwd: root, env: current, encoding: 'utf8', timeout: 10000, windowsHide: true, windowsVerbatimArguments: windows });
      assert.ifError(result.error);
      return result;
    },
  };
}

test('an unset override retains ordinary PATH engine discovery', t => {
  const f = fixture(t);
  const result = f.run(undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'fallback-engine');
  assert.ok(existsSync(f.marker));
});

test('an explicit executable override is invoked without probing or fallback', t => {
  const f = fixture(t);
  const result = f.run(process.execPath);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), process.version);
  assert.equal(existsSync(f.marker), false);
});

test('a Windows junction path to an executable stays runnable without fallback', { skip: !windows }, t => {
  const f = fixture(t);
  const target = realpathSync(process.execPath);
  const junction = join(f.root, 'engine alias');
  symlinkSync(dirname(target), junction, 'junction');
  const result = f.run(join(junction, basename(target)));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), process.version);
  assert.equal(existsSync(f.marker), false);

  const invalid = f.run(junction);
  assert.equal(invalid.status, 127, invalid.stdout + invalid.stderr);
  assert.match(invalid.stderr, /IMPECCABLE_BIN.*refusing to fall back/);
  assert.equal(existsSync(f.marker), false);
  assert.equal(existsSync(join(f.root, 'cache')), false);
});

for (const kind of ['missing', 'directory', ...(windows ? [] : ['non-executable'])]) {
  test(`an explicit ${kind} override fails closed without invoking PATH or creating cache`, t => {
    const f = fixture(t);
    const override = join(f.root, 'invalid engine path');
    if (kind === 'directory') mkdirSync(override);
    if (kind === 'non-executable') writeFileSync(override, 'not executable', { mode: 0o600 });
    const result = f.run(override);
    assert.equal(result.status, 127, result.stdout + result.stderr);
    assert.match(result.stderr, /IMPECCABLE_BIN.*refusing to fall back/);
    assert.equal(existsSync(f.marker), false);
    assert.equal(existsSync(join(f.root, 'cache')), false);
  });
}
