import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  helperDefinitions, helperErrors, readList, scanRepository, spawnErrors,
} from './helper-spawn-scan.mjs';

const helperBaselinePath = 'scripts/baselines/helper-defs.txt';
const spawnBaselinePath = 'scripts/baselines/direct-spawn.txt';
const scanned = scanRepository(process.cwd());
const helperBaseline = readList(readFileSync(helperBaselinePath, 'utf8'));
const spawnBaseline = readList(readFileSync(spawnBaselinePath, 'utf8'));

function without(lines, line) {
  assert.ok(lines.includes(line), `baseline is missing the real entry ${line}`);
  return lines.filter((entry) => entry !== line);
}

test('current helper and spawn copies match the shrink-only baselines', () => {
  assert.deepEqual(helperBaseline, scanned.helpers);
  assert.deepEqual(spawnBaseline, scanned.spawn);
  assert.equal(readFileSync(helperBaselinePath, 'utf8'), `${scanned.helpers.join('\n')}\n`);
  assert.equal(readFileSync(spawnBaselinePath, 'utf8'), `${scanned.spawn.join('\n')}\n`);
});

test('removing a real canonicalJson copy from the baseline names lib/canonical-json.mjs', () => {
  const errors = helperErrors(scanned.helpers, without(helperBaseline, 'canonicalJson memory-engine/index.mjs'));
  assert.match(errors.join('\n'), /memory-engine\/index\.mjs defines top-level function canonicalJson\. Import it from lib\/canonical-json\.mjs/);
  assert.match(errors.join('\n'), /scripts\/baselines\/helper-defs\.txt/);
});

test('removing a real nonEmpty copy from the baseline names lib/non-empty.mjs', () => {
  const errors = helperErrors(scanned.helpers, without(helperBaseline, 'nonEmpty memory-engine/repository-identity.mjs'));
  assert.match(errors.join('\n'), /memory-engine\/repository-identity\.mjs defines top-level function nonEmpty\. Import it from lib\/non-empty\.mjs/);
});

test('removing a real sha256 copy from the baseline names lib/sha256.mjs', () => {
  const errors = helperErrors(scanned.helpers, without(helperBaseline, 'sha256 scripts/verify-skill-routing.mjs'));
  assert.match(errors.join('\n'), /scripts\/verify-skill-routing\.mjs defines top-level function sha256\. Import it from lib\/sha256\.mjs/);
});

test('removing a real direct child_process import from the baseline names lib/spawn.mjs', () => {
  const errors = spawnErrors(scanned.spawn, without(spawnBaseline, 'memory-engine/adapters/claude-code-hook-cli.mjs'));
  assert.match(errors.join('\n'), /memory-engine\/adapters\/claude-code-hook-cli\.mjs imports spawn, exec, or fork from node:child_process outside lib\/spawn\.mjs/);
  assert.match(errors.join('\n'), /Import from lib\/spawn\.mjs so windowsHide stays set/);
  assert.match(errors.join('\n'), /scripts\/baselines\/direct-spawn\.txt/);
});

test('a new top-level arrow-function sha256 or nonEmpty copy is rejected', () => {
  assert.deepEqual(helperDefinitions('const sha256 = (value) => value;\n'), ['sha256']);
  assert.deepEqual(helperDefinitions('const nonEmpty = (value) => value;\n'), ['nonEmpty']);
  assert.deepEqual(helperDefinitions('const sha256 = data => createHash("sha256").update(data).digest();\n'), []);
  const errors = helperErrors(
    ['nonEmpty scripts/arrow-non-empty.mjs', 'sha256 scripts/arrow-sha256.mjs'],
    [],
  );
  assert.match(errors.join('\n'), /scripts\/arrow-sha256\.mjs defines top-level function sha256\. Import it from lib\/sha256\.mjs/);
  assert.match(errors.join('\n'), /scripts\/arrow-non-empty\.mjs defines top-level function nonEmpty\. Import it from lib\/non-empty\.mjs/);
});

test('a new copy and a stale allowlist line both fail', () => {
  const helper = helperErrors(
    [...scanned.helpers, 'sha256 scripts/new-copy.mjs'],
    [...helperBaseline, 'nonEmpty scripts/already-moved.mjs'],
  );
  assert.match(helper.join('\n'), /scripts\/new-copy\.mjs defines top-level function sha256\. Import it from lib\/sha256\.mjs/);
  assert.match(helper.join('\n'), /scripts\/already-moved\.mjs no longer defines top-level function nonEmpty/);
  const spawn = spawnErrors([...scanned.spawn, 'lib/spawn.mjs'], spawnBaseline);
  assert.match(spawn.join('\n'), /lib\/spawn\.mjs imports spawn, exec, or fork from node:child_process without windowsHide/);
});
