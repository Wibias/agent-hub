import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const entry = fileURLToPath(new URL('../scripts/statechart-lean.mjs', import.meta.url));
test('fresh Lean guard refuses replay, custom extractors, absent input and implicit bootstrap', t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'statechart-lean-guard-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'Proof.lean');
  const out = path.join(root, 'out');
  writeFileSync(source, 'theorem clean : True := by trivial\n');
  const cleanEnv = { ...process.env };
  for (const key of Object.keys(cleanEnv)) {
    if (['LEAN_SYSROOT', 'STATECHART_LEAN_REPLAY', 'STATECHART_LEAN_EXTRACT_CMD'].includes(key.toUpperCase())) delete cleanEnv[key];
  }
  const cases = [
    [source, { STATECHART_LEAN_REPLAY: 'facts.json' }, /REPLAY is prohibited/],
    [source, { STATECHART_LEAN_EXTRACT_CMD: 'untrusted.mjs' }, /EXTRACT_CMD is prohibited/],
    [source, { STATECHART_LEAN_REPLAY: '' }, /REPLAY is prohibited/],
    [path.join(root, 'missing.lean'), {}, /source must exist/],
    [source, {}, /Explicit approved LEAN_SYSROOT/],
    [source, { LEAN_SYSROOT: root }, /missing bin\/lean/],
  ];
  for (const [file, overrides, expected] of cases) {
    const result = spawnSync(process.execPath, [entry, file, 'clean', '--out', out],
      { env: { ...cleanEnv, ...overrides }, encoding: 'utf8', timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, expected);
    assert.equal(existsSync(out), false);
  }
});
