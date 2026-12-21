import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function lint(config, token) {
  const result = spawnSync(process.execPath, ['scripts/component-token-lint.mjs', config, token], {
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  return result;
}

test('JSON gate validates approved tokens and rejects the broken alias', () => {
  const clean = lint('dtcg-lint.config.json', 'tokens/approved.json');
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(clean.stdout).validation.stats.aliases, 2);

  const bad = lint('dtcg-lint.config.json', 'tokens/unresolved-alias.json');
  assert.equal(bad.status, 1, bad.stderr);
  assert.equal(JSON.parse(bad.stdout).validation.errors[0].code, 'alias.target.missing');
});

test('JSON gate rejects code configuration and missing paths', () => {
  const code = lint('.storybook/main.js', 'tokens/approved.json');
  assert.equal(code.status, 2);
  assert.match(code.stderr, /explicit \.json file/u);

  const missing = lint('dtcg-lint.config.json', 'tokens/not-present.json');
  assert.equal(missing.status, 2);
});
