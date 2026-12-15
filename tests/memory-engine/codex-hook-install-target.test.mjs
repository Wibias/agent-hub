import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { installCodexMemoryHooks } from '../../scripts/install-codex-memory-hooks.mjs';
import { installCodexPassiveMemoryHooks } from '../../scripts/install-codex-passive-memory-hooks.mjs';
import { installCodexCombinedMemoryHooks } from '../../scripts/install-codex-combined-memory-hooks.mjs';

const plan = ({ existing }) => ({ config: existing });
const installers = [
  installCodexMemoryHooks,
  installCodexPassiveMemoryHooks,
  (options) => installCodexCombinedMemoryHooks({ ...options, planCoreHooks: plan, planPassiveHooks: plan }),
];

test('Codex hook dry runs honor explicit paths, then CODEX_HOME, then the default', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codex-hook-target-'));
  const previous = process.env.CODEX_HOME;
  try {
    const configuredHome = join(root, 'configured-home');
    process.env.CODEX_HOME = ' ' + configuredHome + ' ';
    const opts = { apply: false, hubRoot: root };
    assert.deepEqual(installers.map((install) => install(opts).hooksPath),
      installers.map(() => join(configuredHome, 'hooks.json')));
    const hooksPath = join(root, 'other', 'custom.json');
    assert.deepEqual(installers.map((install) => install({ ...opts, hooksPath }).hooksPath),
      installers.map(() => hooksPath));
    delete process.env.CODEX_HOME;
    assert.deepEqual(installers.map((install) => install(opts).hooksPath),
      installers.map(() => join(homedir(), '.codex', 'hooks.json')));
    assert.deepEqual(await readdir(root), []);
  } finally {
    if (previous === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = previous;
    await rm(root, { recursive: true, force: true });
  }
});
