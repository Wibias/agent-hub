import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CHECKJS_BASELINE,
  ESLINT_SUPPRESSIONS,
  MAX_LINES_BASELINE,
  checkRepo,
  diffCheckJs,
  diffMaxLines,
  maxLinesFromEslint,
  parseTsc,
  runEslint,
} from '../../scripts/lint-type-ratchet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function lintWithoutBaseline(files) {
  const dir = mkdtempSync(join(tmpdir(), 'eslint-empty-'));
  const suppressions = join(dir, 'empty.json');
  writeFileSync(suppressions, '{}\n');
  const result = runEslint(root, [...files, '-f', 'json', '--suppressions-location', suppressions]);
  return JSON.parse(result.stdout);
}

test('memory-engine/index.mjs exceeds max-lines and has an empty catch without the baseline', () => {
  const [report] = lintWithoutBaseline(['memory-engine/index.mjs']);
  const rules = new Map(report.messages.map(message => [message.ruleId, message]));
  assert.match(rules.get('max-lines').message, /5920/);
  assert.match(rules.get('max-lines').message, /Maximum allowed is 300/);
  assert.equal(rules.get('no-empty').message, 'Empty block statement.');
  assert.equal(rules.get('no-empty').line, 3175);
});

test('knowledge/compare-dirs.mjs process.exit is rejected without the baseline', () => {
  const [report] = lintWithoutBaseline(['knowledge/compare-dirs.mjs']);
  const message = report.messages.find(entry => entry.ruleId === 'n/no-process-exit');
  assert.equal(message.line, 27);
  assert.match(message.message, /throw an error instead/i);
});

test('a grown index.mjs and a new checkJs error fail the ratchets', () => {
  const lines = diffMaxLines({ 'memory-engine/index.mjs': 5921 }, { 'memory-engine/index.mjs': 5920 });
  assert.match(lines[0], /grew from 5920 to 5921/);
  assert.match(lines[0], /Do not raise scripts\/baselines\/max-lines\.json/);
  const types = diffCheckJs({ 'memory-engine': 3039 }, { 'memory-engine': 3038 });
  assert.match(types[0], /checkJs errors increased from 3038 to 3039/);
  assert.match(types[0], /Do not raise scripts\/baselines\/checkjs-directories\.json/);
});

test('shrinking a baseline without editing it fails', () => {
  const lines = diffMaxLines({}, { 'memory-engine/index.mjs': 5920 });
  assert.match(lines[0], /no longer exceeds 300/);
  assert.match(lines[0], /only shrink/);
  const types = diffCheckJs({ 'memory-engine': 3038 }, { 'memory-engine': 3039 });
  assert.match(types[0], /decreased from 3039 to 3038/);
});

test('eslint max-lines messages and tsc directory errors parse', () => {
  const counts = maxLinesFromEslint([{
    filePath: resolve(root, 'memory-engine/index.mjs'),
    messages: [],
    suppressedMessages: [{ ruleId: 'max-lines', message: 'File has too many lines (5920). Maximum allowed is 300.' }],
  }], root);
  assert.equal(counts['memory-engine/index.mjs'], 5920);
  const parsed = parseTsc('memory-engine/index.mjs(1,1): error TS7006: Parameter implicitly has an any type.\nnote\n', root);
  assert.deepEqual(parsed, { 'memory-engine': 1 });
});

test('the repo matches the committed eslint, max-lines, and checkJs baselines', () => {
  assert.equal(ESLINT_SUPPRESSIONS, 'eslint-suppressions.json');
  assert.equal(MAX_LINES_BASELINE, 'scripts/baselines/max-lines.json');
  assert.equal(CHECKJS_BASELINE, 'scripts/baselines/checkjs-directories.json');
  assert.deepEqual(checkRepo(root), []);
});
