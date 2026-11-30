import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const entry = fileURLToPath(new URL('../statechart/scripts/statechart.ts', import.meta.url));
const leanEntry = fileURLToPath(new URL('../scripts/statechart-lean.mjs', import.meta.url));
const mode = process.env.STATECHART_NATIVE_TEST_MODE;
const execute = (root, args, overrides = {}, executable = entry) => {
  const env = { ...process.env, ...overrides };
  delete env.STATECHART_LEAN_REPLAY;
  delete env.STATECHART_LEAN_EXTRACT_CMD;
  return spawnSync(process.execPath, [executable, ...args], {
    cwd: root, env, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024,
  });
};
const checkExit = (r, expected) => {
  assert.ifError(r.error);
  assert.equal(r.status, expected, r.stderr + r.stdout);
};
const scratch = t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'statechart-native-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
};

test('native toolchain qualification selects an explicit supported mode', { skip: mode === undefined ? 'explicit toolchain qualification not requested' : false }, () => {
  assert.ok(['lean', 'tlc', 'both'].includes(mode), 'Set STATECHART_NATIVE_TEST_MODE=lean, tlc or both; no implicit bootstrap.');
});

test('Lean runs a fresh clean theorem and distinguishes holes, axioms and missing declarations',
  { skip: mode !== 'lean' && mode !== 'both', timeout: 720000 }, t => {
    assert.ok(process.env.LEAN_SYSROOT, 'A verified explicit LEAN_SYSROOT is required');
    const root = scratch(t);
    const source = path.join(root, 'Proof.lean');
    writeFileSync(source, [
      'theorem clean : True := by', '  trivial', '',
      'theorem gap : False := by', '  sorry', '',
      'axiom suspicious : False', 'theorem depends : False := by', '  exact suspicious', '',
    ].join('\n'));
    for (const [name, exit, expected] of [
      ['clean', 0, /Clean\. Closed proof resting on no axioms/],
      ['gap', 1, /unproven gap \(sorry\)/],
      ['depends', 1, /custom axiom suspicious: depends -> suspicious/],
      ['missing', 2, null],
    ]) {
      const out = path.join(root, name);
      const result = execute(root, [source, name, '--out', out], {}, leanEntry);
      checkExit(result, exit);
      if (exit === 2) {
        assert.match(result.stderr, /theorem 'missing' not found/);
        assert.equal(existsSync(out), false, 'tool error must not publish a proof');
        continue;
      }
      const report = readFileSync(path.join(out, 'report.md'), 'utf8');
      assert.match(report, expected);
      assert.match(report, /v4\.34\.1/);
      const facts = JSON.parse(readFileSync(path.join(out, 'facts.json'), 'utf8'));
      assert.equal(facts.target, name);
      assert.match(readFileSync(path.join(out, 'lemmas.mmd'), 'utf8'), /flowchart TD/);
      assert.match(readFileSync(path.join(out, 'proof.mmd'), 'utf8'), /flowchart TD/);
    }
});

test('TLC executes a bounded model and reports a real invariant counterexample',
  { skip: mode !== 'tlc' && mode !== 'both', timeout: 180000 }, t => {
    assert.ok(process.env.TLA2TOOLS && process.env.JAVA, 'Explicit verified TLC jar and Java executable required');
    const root = scratch(t);
    const spec = path.join(root, 'Small.tla');
    writeFileSync(spec, [
      '---- MODULE Small ----', 'EXTENDS Naturals', 'VARIABLE x', 'Init == x = 0',
      "Next == IF x = 0 THEN x' = 1 ELSE UNCHANGED x", 'Safe == x \\in {0,1}',
      'Broken == x = 0', '====', '',
    ].join('\n'));
    for (const [name, expected] of [['Safe', 0], ['Broken', 1]]) {
      const cfg = path.join(root, name + '.cfg');
      const out = path.join(root, name);
      writeFileSync(cfg, 'INIT Init\nNEXT Next\nINVARIANT ' + name + '\n');
      const result = execute(root, [spec, '--config', cfg, '--out', out]);
      checkExit(result, expected);
      const report = readFileSync(path.join(out, 'report.md'), 'utf8');
      assert.match(report, /TLC reached 2 states and 2 steps/);
      assert.match(report, expected ? /Broken breaks[\s\S]*shortest path has 1 step/ : /Rules that hold[\s\S]*Safe, NoDeadlock/);
      assert.ok(existsSync(path.join(out, 'chart.mmd')));
      assert.ok(existsSync(path.join(out, 'tlc.out')));
    }
});
