import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { definePhase } from '../../reference-graph/phase.mjs';
import {
  checkPhaseCopies,
  diffPhaseCopies,
  phaseCopyFiles,
  readPhaseCopyAllowlist,
} from '../../scripts/phase-copy-ratchet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('definePhase is the parameterised phase entry', () => {
  assert.deepEqual(definePhase(3, 'receipt'), { id: 3, role: 'receipt' });
  assert.throws(() => definePhase(0, 'receipt'), /positive integer/);
  assert.throws(() => definePhase(3, 'P3'), /kebab-case/);
});

test('existing phase copies are baselined and the list matches the tree', () => {
  assert.deepEqual(checkPhaseCopies(root), []);
  const found = phaseCopyFiles(root);
  const allow = readPhaseCopyAllowlist(root);
  assert.deepEqual(allow.paths, found);
  assert.equal(found.includes('skills/design-with-ai/tests/impeccable-v410-selective-review.test.mjs'), false);
});

test('a real p3 receipt copy fails when it is not on the allowlist', () => {
  const found = phaseCopyFiles(root);
  const allow = readPhaseCopyAllowlist(root).paths.filter(path => path !== 'reference-graph/p3-receipt.mjs');
  const problems = diffPhaseCopies(found, allow);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /reference-graph\/p3-receipt\.mjs/);
  assert.match(problems[0], /definePhase in reference-graph\/phase\.mjs/);
  assert.match(problems[0], /only shrinks/);
});

test('historical -v4 and -d7 copies fail when they are not on the allowlist', () => {
  const found = phaseCopyFiles(root);
  const dropped = new Set([
    'scripts/eval-codex-memory-judge-pipeline-holdout-v4.mjs',
    'scripts/validate-memory-graph-d7.mjs',
  ]);
  const allow = readPhaseCopyAllowlist(root).paths.filter(path => !dropped.has(path));
  const problems = diffPhaseCopies(found, allow);
  assert.equal(problems.length, 2);
  assert.match(problems.join('\n'), /eval-codex-memory-judge-pipeline-holdout\.mjs/);
  assert.match(problems.join('\n'), /memory-engine\/memory-graph\.mjs/);
});

test('a new p71 file and a stale allowlist entry both fail', () => {
  const found = [...phaseCopyFiles(root), 'reference-graph/p71-receipt.mjs'];
  const allow = [...readPhaseCopyAllowlist(root).paths, 'reference-graph/p0-not-real.mjs'].sort();
  const problems = diffPhaseCopies(found, allow);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /p71-receipt\.mjs/);
  assert.match(problems[1], /p0-not-real\.mjs/);
  assert.match(problems[1], /list shrinks/);
});
