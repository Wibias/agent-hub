import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { canonicalJson } from '../../lib/canonical-json.mjs';
import { sha256 } from '../../lib/sha256.mjs';
import {
  checkHelperDefs,
  diffHelperDefs,
  helperDefSites,
  helperDefs,
  readHelperAllowlist,
} from '../../scripts/helper-def-ratchet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const copied = 'reference-graph/p18-production-ceremony.mjs';

test('shared canonicalJson sorts keys and hashes stable text', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
  assert.equal(sha256('a'), 'ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb');
});

test('the identical canonicalJson copies now import the shared module', () => {
  const source = readFileSync(resolve(root, copied), 'utf8');
  assert.match(source, /from '\.\.\/lib\/canonical-json\.mjs'/);
  assert.equal(helperDefs(source).includes('canonicalJson'), false);
  const restored = `${source}\n${'function canonicalJson(value) { return JSON.stringify(value); }'}\n`;
  assert.equal(helperDefs(restored).includes('canonicalJson'), true);
  const problems = diffHelperDefs(
    [...helperDefSites(root), `${copied} canonicalJson`].sort(),
    readHelperAllowlist(root).entries,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /p18-production-ceremony\.mjs defines canonicalJson/);
  assert.match(problems[0], /lib\/canonical-json\.mjs/);
  assert.match(problems[0], /only shrinks/);
});

test('dropping the object-returning memory-engine copy fails closed', () => {
  const entry = 'memory-engine/index.mjs canonicalJson';
  const allow = readHelperAllowlist(root);
  assert.equal(allow.entries.includes(entry), true);
  assert.equal(allow.entries.includes(`${copied} canonicalJson`), false);
  const problems = diffHelperDefs(helperDefSites(root), allow.entries.filter(item => item !== entry));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /memory-engine\/index\.mjs defines canonicalJson/);
  assert.match(problems[0], /lib\/canonical-json\.mjs/);
  assert.deepEqual(checkHelperDefs(root), []);
});
