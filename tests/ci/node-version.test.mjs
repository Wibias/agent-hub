import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkEnginesNode, checkRepo, checkWorkflowText } from '../../scripts/ci-node-version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('workflows take Node from .node-version and only reference mjs files that exist', () => {
  assert.deepEqual(checkRepo(root), []);
});

test('the old 22.18.0, 22, and decision-lineage matrix literals are rejected', () => {
  const historical = [
    "          node-version: 22.18.0",
    "          node-version: '22'",
    "        node: [22.18.0, 24]",
    "          node-version: ${{ matrix.node }}",
    "          node-version: 24",
  ].join('\n');
  const problems = checkWorkflowText('historical.yml', historical, '24');
  assert.equal(problems.length, 5);
  const text = problems.join('\n');
  assert.match(text, /22\.18\.0/);
  assert.match(text, /node-version: '22'/);
  assert.match(text, /node: \[22\.18\.0, 24\]/);
  assert.match(text, /node-version-file: \.node-version/);
});

test('memory-engine engines.node >=24 rejects a .node-version of 22', () => {
  const problems = checkEnginesNode('>=24', '22');
  assert.equal(problems.length, 1);
  assert.match(problems[0], /\.node-version \(22\)/);
  assert.deepEqual(checkEnginesNode('>=24', '24'), []);
});

test('both skill-ratchet entry points resolve and a missing scripts path fails', () => {
  const present = `
        run: node scripts/skill-ratchet.mjs validate --skill-root skills/tdd --json
        run: node skills/skill-ratchet/scripts/skill-ratchet.mjs validate --skill-root skills/tdd --json
        run: node --test tests/skill-catalog/*.test.mjs
`;
  assert.deepEqual(checkWorkflowText('present.yml', present, '24', root), []);
  const missing = "        run: node scripts/not-a-real-entry.mjs\n";
  const problems = checkWorkflowText('missing.yml', missing, '24', root);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /scripts\/not-a-real-entry\.mjs/);
  assert.match(problems[0], /not a file in this repo/);
});

test('.node-version is the single spec memory-engine already requires', () => {
  assert.equal(readFileSync(resolve(root, '.node-version'), 'utf8').trim(), '24');
  const engines = JSON.parse(readFileSync(resolve(root, 'memory-engine/package.json'), 'utf8')).engines.node;
  assert.deepEqual(checkEnginesNode(engines, '24'), []);
});
