import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { execFileSync } from '../../lib/spawn.mjs';

const reviewed = 'a'.repeat(40);
const advanced = 'b'.repeat(40);
const engine = `engine-v0.1.54@${reviewed}`;
const laterEngine = `engine-v0.1.55@${advanced}`;

function run(args) {
  try {
    const stdout = execFileSync(process.execPath, ['scripts/check-upstream-sources.mjs', ...args], {
      encoding: 'utf8',
    });
    return { status: 0, stdout, stderr: '' };
  } catch (error) {
    return {
      status: error.status ?? 1,
      stdout: `${error.stdout ?? ''}`,
      stderr: `${error.stderr ?? ''}`,
    };
  }
}

function registryFile(source) {
  const dir = mkdtempSync(join(tmpdir(), 'upstream-deferred-'));
  const path = join(dir, 'registry.json');
  writeFileSync(path, JSON.stringify({ schemaVersion: 2, sources: [source] }));
  return { dir, path };
}

test('deferred same head exits 0 and prints the summary', () => {
  const { dir, path } = registryFile({
    id: 'pstack', repository: 'cursor/plugins', reviewedCommit: reviewed, localPin: reviewed,
    scope: 'pstack/', decision: 'deferred',
    deferReason: 'runtime qualification is still outstanding',
    blockedBy: 'runtime qualification',
  });
  try {
    const result = run(['--registry', path, '--assume-head', `pstack=${reviewed}`]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /DEFERRED pstack /);
    assert.match(result.stdout, /summary=runtime qualification is still outstanding/);
    assert.doesNotMatch(result.stdout, /PENDING /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('deferred remote head inside the watched scope exits 1', () => {
  const { dir, path } = registryFile({
    id: 'pstack', repository: 'cursor/plugins', reviewedCommit: reviewed, localPin: reviewed,
    scope: 'pstack/', decision: 'deferred',
    deferReason: 'runtime qualification is still outstanding',
    blockedBy: 'runtime qualification',
  });
  try {
    const changed = run([
      '--registry', path,
      '--assume-head', `pstack=${advanced}`,
      '--assume-scope', 'pstack=changed',
    ]);
    assert.equal(changed.status, 1, changed.stdout);
    assert.match(changed.stdout, /SCOPE_CHANGED pstack /);

    const unscoped = registryFile({
      id: 'impeccable', repository: 'pbakaus/impeccable', reviewedCommit: reviewed, localPin: advanced,
      scope: 'whole repository', decision: 'deferred', integrationOwner: 'design-with-ai',
      reviewedEngineTag: engine, activeEngineVersion: '0.1.36',
      deferReason: 'engine is reviewed but not qualified',
      blockedBy: 'engine qualification',
    });
    try {
      const review = run([
        '--registry', unscoped.path,
        '--assume-head', `impeccable=${advanced}`,
        '--assume-engine', `impeccable=${engine}`,
      ]);
      assert.equal(review.status, 1, review.stdout);
      assert.match(review.stdout, /REVIEW impeccable /);
    } finally {
      rmSync(unscoped.dir, { recursive: true, force: true });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('deferred movement outside the watched scope and an engine-only move stay summaries', () => {
  const { dir, path } = registryFile({
    id: 'pstack', repository: 'cursor/plugins', reviewedCommit: reviewed, localPin: reviewed,
    scope: 'pstack/', decision: 'deferred',
    deferReason: 'runtime qualification is still outstanding',
    blockedBy: 'runtime qualification',
  });
  try {
    const outside = run([
      '--registry', path,
      '--assume-head', `pstack=${advanced}`,
      '--assume-scope', 'pstack=unchanged',
    ]);
    assert.equal(outside.status, 0, outside.stderr);
    assert.match(outside.stdout, /REMOTE_ADVANCED pstack /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const engineDir = registryFile({
    id: 'impeccable', repository: 'pbakaus/impeccable', reviewedCommit: reviewed, localPin: advanced,
    scope: 'whole repository', decision: 'deferred', integrationOwner: 'design-with-ai',
    reviewedEngineTag: engine, activeEngineVersion: '0.1.36',
    deferReason: 'engine is reviewed but not qualified',
    blockedBy: 'engine qualification',
  });
  try {
    const tagOnly = run([
      '--registry', engineDir.path,
      '--assume-head', `impeccable=${reviewed}`,
      '--assume-engine', `impeccable=${laterEngine}`,
    ]);
    assert.equal(tagOnly.status, 0, tagOnly.stderr);
    assert.match(tagOnly.stdout, /DEFERRED impeccable /);
    assert.match(tagOnly.stdout, /summary=engine is reviewed but not qualified/);
  } finally {
    rmSync(engineDir.dir, { recursive: true, force: true });
  }
});

test('update-pending with reviewedCommit equal to localPin exits 1 unless runtime qualification is explicit', () => {
  const source = {
    id: 'pstack', repository: 'cursor/plugins', reviewedCommit: reviewed, localPin: reviewed,
    scope: 'pstack/', decision: 'update-pending',
  };
  const invalid = registryFile(source);
  try {
    const result = run(['--registry', invalid.path, '--offline']);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /update-pending cannot keep reviewedCommit equal to localPin without runtimeQualification/);
  } finally {
    rmSync(invalid.dir, { recursive: true, force: true });
  }

  const qualified = registryFile({ ...source, runtimeQualification: true });
  try {
    const result = run(['--registry', qualified.path, '--offline']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PENDING pstack /);
  } finally {
    rmSync(qualified.dir, { recursive: true, force: true });
  }

  const differentPin = registryFile({ ...source, localPin: advanced });
  try {
    const result = run(['--registry', differentPin.path, '--offline']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /PENDING pstack reviewed=a{40} local=b{40}/);
  } finally {
    rmSync(differentPin.dir, { recursive: true, force: true });
  }
});

test('the weekly workflow does not pass the test-only monitor flags', () => {
  const workflow = readFileSync('.github/workflows/verify-upstream-authoring-skills.yml', 'utf8');
  assert.match(workflow, /node scripts\/check-upstream-sources\.mjs\s*$/m);
  assert.doesNotMatch(workflow, /--(?:registry|assume-head|assume-engine|assume-scope|offline)/);
});
