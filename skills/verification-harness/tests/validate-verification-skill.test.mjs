import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const validator = path.resolve('skills/verification-harness/scripts/validate-verification-skill.mjs');

async function makeVerifier({ body, featureMap = '# Features\n\n- settings\n' } = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'verify-skill-'));
  await mkdir(path.join(root, 'features'), { recursive: true });
  const skill = body || `---\nname: verify-demo\ndescription: Drive Demo through its real CLI and capture runtime evidence.\n---\n\n# Verify Demo\n\n## Launch\nRun the project CLI.\n\n## Doctor\nConfirm the checkout and build are current.\n\n## Control surface\nMode: existing\nCommand: demo --json\n\n## Drive\nUse the public CLI.\n\n## Evidence\nWrite a schema-versioned receipt bound to HEAD.\n\n## Cleanup\nRemove only resources created by this run.\n\n## Feature map\nRead features/README.md and the affected feature file.\n`;
  await writeFile(path.join(root, 'SKILL.md'), skill);
  await writeFile(path.join(root, 'features', 'README.md'), featureMap);
  return root;
}

function runValidator(root, receipt, options = []) {
  const args = [validator, root];
  if (receipt) args.push('--receipt', receipt);
  return spawnSync(process.execPath, [...args, ...options], { encoding: 'utf8' });
}

test('requires independently selected feature, action, run and intact execution evidence', async () => {
  const root = await makeVerifier();
  const file = path.join(root, 'receipt.json');
  const execution = path.join(root, 'execution.json');
  const header = { repository: 'owner/repo', head_sha: 'a'.repeat(40), stage: 'candidate', run_id: 'r1',
    surface: 'web', feature: 'join', result: 'pass', cleanup: 'pass',
    checks: [{ id: 'guest', result: 'pass', action: 'join', observed: 'two players' }] };
  const bytes = JSON.stringify({ ...header, driver: 'browser' });
  const artifact = { type: 'execution', path: 'execution.json', sha256: createHash('sha256').update(bytes).digest('hex') };
  const receipt = { ...header, schema_version: 2, artifacts: [artifact], started_resources: [], side_effects: [] };
  const options = ['--require-proof', '--feature', 'join', '--check', 'guest', '--repo', header.repository,
    '--head', header.head_sha, '--stage', 'candidate', '--run-id', header.run_id, '--surface', 'web'];
  await writeFile(execution, bytes);
  const run = async (delta) => {
    await writeFile(file, JSON.stringify({ ...receipt, ...delta }));
    return runValidator(root, file, options);
  };
  assert.equal((await run({})).status, 0);
  for (const delta of [{ schema_version: 1 }, { feature: 'home' }, { run_id: 'old' }, { cleanup: 'blocked' },
    { checks: [...header.checks, ...header.checks] }, { artifacts: [{ ...artifact, path: '../execution.json' }] }]) {
    assert.notEqual((await run(delta)).status, 0);
  }
  await writeFile(execution, '{}');
  assert.match((await run({})).stderr, /digest/);
});

test('accepts a minimal project verification skill', async () => {
  const root = await makeVerifier();
  const result = runValidator(root);
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('rejects a verifier without a Doctor contract', async () => {
  const root = await makeVerifier({
    body: `---\nname: verify-demo\ndescription: Verify Demo.\n---\n\n## Launch\nRun it.\n\n## Control surface\nMode: existing\nCommand: demo --json\n\n## Drive\nUse it.\n\n## Evidence\nCapture it.\n\n## Cleanup\nClean it.\n\n## Feature map\nRead features.\n`,
  });
  const result = runValidator(root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Doctor/);
});

test('rejects Cursor-specific project skill paths', async () => {
  const root = await makeVerifier({
    body: `---\nname: verify-demo\ndescription: Verify Demo.\n---\n\n## Launch\nRun .cursor/skills/verify-demo/control.mjs.\n\n## Doctor\nCheck it.\n\n## Control surface\nMode: existing\nCommand: demo --json\n\n## Drive\nUse it.\n\n## Evidence\nCapture it.\n\n## Cleanup\nClean it.\n\n## Feature map\nRead features.\n`,
  });
  const result = runValidator(root);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Cursor-specific/);
});

test('accepts a head-bound passing receipt with successful cleanup', async () => {
  const root = await makeVerifier();
  const receipt = path.join(root, 'receipt.json');
  await writeFile(receipt, JSON.stringify({
    schema_version: 1,
    run_id: 'run-1',
    repository: 'owner/repo',
    head_sha: '0123456789abcdef0123456789abcdef01234567',
    surface: 'cli',
    feature: 'settings',
    result: 'pass',
    checks: [{ id: 'settings-roundtrip', result: 'pass' }],
    artifacts: [],
    side_effects: [],
    started_resources: [],
    cleanup: 'pass',
    blocked_reason: null,
  }));
  const result = runValidator(root, receipt);
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('rejects a pass receipt that is not bound to a full git SHA', async () => {
  const root = await makeVerifier();
  const receipt = path.join(root, 'receipt.json');
  await writeFile(receipt, JSON.stringify({
    schema_version: 1,
    run_id: 'run-1',
    repository: 'owner/repo',
    head_sha: 'abc123',
    surface: 'cli',
    feature: 'settings',
    result: 'pass',
    checks: [{ id: 'settings-roundtrip', result: 'pass' }],
    artifacts: [],
    side_effects: [],
    started_resources: [],
    cleanup: 'pass',
    blocked_reason: null,
  }));
  const result = runValidator(root, receipt);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /head_sha/);
});

test('rejects supplied receipts that are not objects', async () => {
  const root = await makeVerifier();
  const receipt = path.join(root, 'receipt.json');
  for (const payload of [null, false, 0, '', []]) {
    await writeFile(receipt, JSON.stringify(payload));
    const result = runValidator(root, receipt);
    assert.notEqual(result.status, 0, JSON.stringify(payload));
    assert.match(result.stderr, /receipt must be a JSON object/);
  }
});

test('requires a named check in a passing receipt', async () => {
  const root = await makeVerifier();
  const receipt = path.join(root, 'receipt.json');
  await writeFile(receipt, JSON.stringify({
    schema_version: 1,
    run_id: 'run-1',
    repository: 'owner/repo',
    head_sha: '0123456789abcdef0123456789abcdef01234567',
    surface: 'cli',
    feature: 'settings',
    result: 'pass',
    checks: [{ result: 'pass' }],
    artifacts: [],
    side_effects: [],
    started_resources: [],
    cleanup: 'pass',
    blocked_reason: null,
  }));
  const result = runValidator(root, receipt);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /check id/);
});

test('rejects blocked receipts without a concrete reason', async () => {
  const root = await makeVerifier();
  const receipt = path.join(root, 'receipt.json');
  await writeFile(receipt, JSON.stringify({
    schema_version: 1,
    run_id: 'run-1',
    repository: 'owner/repo',
    head_sha: '0123456789abcdef0123456789abcdef01234567',
    surface: 'cli',
    feature: 'settings',
    result: 'blocked',
    checks: [],
    artifacts: [],
    side_effects: [],
    started_resources: [],
    cleanup: 'pass',
    blocked_reason: null,
  }));
  const result = runValidator(root, receipt);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /blocked_reason/);
});
