import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { directoryScopeFor, hasScopedChanges, readLatestEngineTag } from '../../scripts/lib/upstream-scope-diff.mjs';
import { inspectOnlineResult, verifyOnlineResult } from '../../scripts/lib/upstream-online-result.mjs';

const git = (dir, ...args) => execFileSync('git', args, {
  cwd: dir, encoding: 'utf8', windowsHide: true,
}).trim();

test('directory scope classification is explicit and rejects prose scopes', () => {
  assert.equal(directoryScopeFor({ scope: 'pstack/' }), 'pstack/');
  assert.equal(directoryScopeFor({ scope: '.agents/skills/impeccable/' }),
    '.agents/skills/impeccable/');
  assert.equal(directoryScopeFor({ scope: 'adapted skills' }), null);
  assert.equal(directoryScopeFor({ scope: '../escape/' }), null);
});

test('unrelated parent repository commits do not imply a scoped update', () => {
  const root = mkdtempSync(join(tmpdir(), 'upstream-scope-fixture-'));
  try {
    git(root, 'init', '-q');
    git(root, 'config', 'user.email', 'scope-test@example.invalid');
    git(root, 'config', 'user.name', 'Scope Test');
    mkdirSync(join(root, 'pstack'));
    writeFileSync(join(root, 'pstack', 'skill.md'), 'original\n');
    writeFileSync(join(root, 'README.md'), 'old\n');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'baseline');
    const base = git(root, 'rev-parse', 'HEAD');
    writeFileSync(join(root, 'README.md'), 'unrelated update\n');
    git(root, 'commit', '-qam', 'outside scope');
    const unrelated = git(root, 'rev-parse', 'HEAD');
    assert.equal(hasScopedChanges({
      remote: root, reviewedCommit: base, head: unrelated, scope: 'pstack/',
    }), false);
    writeFileSync(join(root, 'pstack', 'skill.md'), 'relevant update\n');
    git(root, 'commit', '-qam', 'inside scope');
    const relevant = git(root, 'rev-parse', 'HEAD');
    assert.equal(hasScopedChanges({
      remote: root, reviewedCommit: base, head: relevant, scope: 'pstack/',
    }), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('gesture upgrade remains within the existing direct-manipulation owner', async () => {
  const { readFileSync } = await import('node:fs');
  const guide = readFileSync(new URL('../../skills/design-with-ai/references/direct-manipulation.md', import.meta.url), 'utf8');
  assert.match(guide, /React state update on each move/);
  assert.match(guide, /same drag progress value/);
  assert.match(guide, /linear progress/);
  assert.match(guide, /velocity/);
});


test('engine tag-only drift is detected by the real monitor using Git refs', () => {
  const root = mkdtempSync(join(tmpdir(), 'upstream-engine-fixture-'));
  try {
    const remote = join(root, 'remote');
    const runner = join(root, 'runner');
    mkdirSync(remote);
    mkdirSync(join(runner, 'scripts'), { recursive: true });
    git(remote, 'init', '-q');
    git(remote, 'config', 'user.email', 'scope-test@example.invalid');
    git(remote, 'config', 'user.name', 'Scope Test');
    writeFileSync(join(remote, 'README.md'), 'baseline\n');
    git(remote, 'add', '.');
    git(remote, 'commit', '-qm', 'baseline');
    const head = git(remote, 'rev-parse', 'HEAD');
    assert.throws(() => readLatestEngineTag(remote), /engine tag lookup failed/);
    git(remote, 'tag', 'engine-v0.1.9');
    git(remote, 'tag', '-a', 'engine-v0.1.10', '-m', 'candidate');
    const tag = 'engine-v0.1.10@' + git(remote, 'rev-parse', 'refs/tags/engine-v0.1.10');
    assert.equal(readLatestEngineTag(remote), tag, 'numeric ordering and annotated tag identity');
    const registry = { schemaVersion: 2, sources: [{ id: 'impeccable', repository: 'pbakaus/impeccable',
      scope: 'whole repository', decision: 'update-pending', integrationOwner: 'design-with-ai',
      reviewedCommit: head, localPin: head, reviewedEngineTag: tag, runtimeQualification: true }] };
    cpSync(new URL('../../scripts/check-upstream-sources.mjs', import.meta.url), join(runner, 'scripts', 'check-upstream-sources.mjs'));
    mkdirSync(join(runner, 'scripts', 'lib'));
    for (const name of ['upstream-scope-diff.mjs', 'upstream-status.mjs', 'upstream-online-result.mjs']) {
      cpSync(new URL('../../scripts/lib/' + name, import.meta.url), join(runner, 'scripts', 'lib', name));
    }
    writeFileSync(join(runner, 'upstream-sources.json'), JSON.stringify(registry));
    const env = { ...process.env, GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `url.${pathToFileURL(remote).href}.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/pbakaus/impeccable.git' };
    const run = () => spawnSync(process.execPath, [join(runner, 'scripts', 'check-upstream-sources.mjs')], {
      cwd: runner, env, encoding: 'utf8', timeout: 15_000,
    });
    const before = run();
    assert.ifError(before.error);
    assert.equal(before.status, 1, before.stderr);
    assert.deepEqual(verifyOnlineResult(registry, before.stdout, before.status), { sources: 1, pending: 1 });
    git(remote, 'tag', 'engine-v0.1.11');
    assert.equal(git(remote, 'rev-parse', 'HEAD'), head);
    const after = run();
    assert.ifError(after.error);
    assert.equal(after.status, 1, after.stderr);
    assert.deepEqual(inspectOnlineResult(registry, after.stdout, after.status).drift, [{
      id: 'impeccable', status: 'REVIEW', reviewed: head, head,
      reviewedEngineTag: tag, engineTag: 'engine-v0.1.11@' + head,
    }]);
    assert.throws(() => verifyOnlineResult(registry, after.stdout, after.status), /unexpected relevant upstream drift/);
    git(remote, 'tag', 'engine-vbad');
    const malformed = run();
    assert.ifError(malformed.error);
    assert.equal(malformed.status, 2);
    assert.match(malformed.stderr, /engine tag check failed/);
    git(remote, 'tag', '-d', 'engine-vbad', 'engine-v0.1.11');
    mkdirSync(join(remote, 'crates'));
    writeFileSync(join(remote, 'crates', 'engine.rs'), 'new engine source\n');
    git(remote, 'add', '.');
    git(remote, 'commit', '-qm', 'change outside old skill path');
    const branch = run();
    assert.ifError(branch.error);
    assert.equal(branch.status, 1, branch.stderr);
    assert.deepEqual(inspectOnlineResult(registry, branch.stdout, branch.status).drift, [{
      id: 'impeccable', status: 'REVIEW', reviewed: head, head: git(remote, 'rev-parse', 'HEAD'),
      reviewedEngineTag: tag, engineTag: tag,
    }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
