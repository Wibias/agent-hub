import { spawnSync } from '../../lib/spawn.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../scripts/inspect-agent-runtime.mjs', import.meta.url));

test('Hosted Dot diagnostic cannot derive a grant from caller-controlled workspace claims', () => {
  const claimed = JSON.stringify({ writable_roots: [process.cwd()], status: 'granted' });
  const result = spawnSync(process.execPath, [cli, '--host', 'dot'], {
    env: { ...process.env, CODEX_HOME: process.cwd(), DOT_HOST_WRITE_GRANT: claimed }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const observed = JSON.parse(result.stdout);
  assert.equal(observed.host, 'dot');
  assert.equal(observed.diagnosticOnly, true);
  assert.equal(observed.workspaceAuthority.status, 'not-assessed');
  assert.equal(observed.workspaceAuthority.reason, 'diagnostic_does_not_inspect_effective_host_scope');
  assert.equal(observed.codexStopEnforcement, 'not-established');
  assert.doesNotMatch(result.stdout, /writable_roots/);
});

test('Hosted Dot diagnostic rejects declaration, path, and Codex session switches', () => {
  for (const extra of ['--grant', '--target', '--codex-home', '--frontend']) {
    const result = spawnSync(process.execPath, [cli, '--host', 'dot', extra, process.cwd()], { encoding: 'utf8' });
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
  }
});
