import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ESLint } from 'eslint';

const workflowPath = '.github/workflows/verify-skill-routing.yml';

function coreJob(workflow) {
  const start = workflow.indexOf('\n  core:');
  const end = workflow.indexOf('\n  dwa-unit:');
  assert.ok(start !== -1 && end > start, 'Release core job was not found');
  return workflow.slice(start, end);
}

test('release core runs npm run lint and leaves check:memory optional', () => {
  const workflow = readFileSync(workflowPath, 'utf8');
  const core = coreJob(workflow);
  assert.match(core, /\bnpm ci\b/);
  assert.match(core, /\bnpm run lint\b/);
  assert.doesNotMatch(workflow, /npm run check:memory/);
});

test('eslint rejects a reintroduced unreachable statement and a duplicate key', async () => {
  const eslint = new ESLint({ cwd: process.cwd() });
  const unreachable = await eslint.lintText(
    'export function demo() {\n  return 1;\n  return 2;\n}\n',
    { filePath: 'scripts/synthetic-unreachable.mjs' },
  );
  assert.equal(unreachable[0].errorCount, 1);
  assert.equal(unreachable[0].messages[0].ruleId, 'no-unreachable');

  const duplicate = await eslint.lintText(
    'const value = { a: 1, a: 2 };\nexport default value;\n',
    { filePath: 'scripts/synthetic-dupe.mjs' },
  );
  assert.equal(duplicate[0].messages.some((message) => message.ruleId === 'no-dupe-keys'), true);
});
