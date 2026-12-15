import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

test('Understand resolves the selected checkout, not a different main revision', {
  skip: process.platform !== 'win32' && 'Windows command adapter',
}, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'understand-root-')));
  const main = join(root, 'main');
  const worktree = join(root, 'linked');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  try {
    git('init', '-q', '--initial-branch=main', main);
    const commit = (dir) => git('-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
      '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture change');
    await writeFile(join(main, 'fixture.txt'), 'main');
    git('-C', main, 'add', 'fixture.txt');
    commit(main);
    git('-C', main, 'worktree', 'add', '-q', '--detach', worktree, 'HEAD');
    await writeFile(join(worktree, 'fixture.txt'), 'worktree');
    git('-C', worktree, 'add', 'fixture.txt');
    commit(worktree);
    const resolveRoot = (dir) => execFileSync('pwsh', [
      '-NoProfile', '-File', resolve('skills/understand/scripts/resolve-project-root.ps1'), '-ProjectRoot', dir,
    ], { encoding: 'utf8' }).trim();
    assert.notEqual(git('-C', main, 'rev-parse', 'HEAD'), git('-C', worktree, 'rev-parse', 'HEAD'));
    assert.equal(await realpath(resolveRoot(worktree)), await realpath(worktree));
    assert.equal(await realpath(resolveRoot(main)), await realpath(main));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
