import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveReader } from '../../scripts/async-reader/reader.mjs';
import { checkTests, sameRelease, update } from '../../scripts/async-reader/update.mjs';

const current = 'a'.repeat(40);
const previous = 'b'.repeat(40);
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'managed-reader-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const state = join(root, 'active.json');
  writeFileSync(state, JSON.stringify({ current, previous, original: previous }));
  const scripts = join(root, 'releases', previous, 'scripts');
  mkdirSync(scripts, { recursive: true });
  writeFileSync(join(scripts, 'run-codex-memory-mcp.mjs'), 'export const runMemoryMcp = args => args;');
  return { root, state, scripts };
}

test('missing release falls back and preserves arguments', async t => {
  const { root, state } = fixture(t);
  const args = ['--global-async'];
  assert.deepEqual((await resolveReader(root))(args), args);
  writeFileSync(state, JSON.stringify({ current: '../invalid' }));
  await assert.rejects(resolveReader(root), /No loadable/);
});

test('rollback pauses refresh until explicit resume', t => {
  const { root, state } = fixture(t);
  const read = () => JSON.parse(readFileSync(state));
  update(root, {}, 'rollback');
  update(root, {});
  assert.equal(read().current, previous);
  assert.equal(read().paused, true);
  update(root, {}, 'resume');
  assert.equal(read().paused, false);
  assert.throws(() => update(root, {}, 'rollback'), /unavailable/);
  assert.equal(read().current, previous);
});

test('rejects mismatched existing files and incomplete test results', t => {
  const { root, scripts } = fixture(t);
  const other = join(root, 'other');
  mkdirSync(other);
  assert.equal(sameRelease(scripts, other), false);
  const file = 'run-codex-memory-mcp.mjs';
  writeFileSync(join(other, file), readFileSync(join(scripts, file)));
  assert.equal(sameRelease(scripts, other), true);
  writeFileSync(join(other, file), 'changed');
  assert.equal(sameRelease(scripts, other), false);
  const tap = '# pass 42\n# fail 0\n# skipped 0\n# todo 0\n# cancelled 0';
  assert.equal(checkTests(tap).pass, 42);
  for (const bad of ['', tap.replace('42', '41'), tap.replace('skipped 0', 'skipped 1')]) {
    assert.throws(() => checkTests(bad));
  }
});
