import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const spec = '@playwright/cli@0.1.26';
const windows = process.platform === 'win32';
const wrapper = fileURLToPath(new URL(windows ? '../scripts/playwright_cli.ps1' : '../scripts/playwright_cli.sh', import.meta.url));

test('wrapper pins the npm package and forwards arguments and inherited session unchanged', async () => {
  const root = await mkdtemp(join(tmpdir(), 'pwcli-wrapper-'));
  try {
    const stub = join(root, windows ? 'npx.ps1' : 'npx');
    if (windows) {
      await writeFile(stub, '[Console]::WriteLine($env:PLAYWRIGHT_CLI_SESSION)\n$args | ForEach-Object { [Console]::WriteLine($_) }\nexit 17\n');
    } else {
      await writeFile(stub, "#!/bin/sh\nprintf '%s\\n' \"$PLAYWRIGHT_CLI_SESSION\" \"$@\"\nexit 17\n");
      await chmod(stub, 0o700);
    }
    const env = {
      ...process.env,
      PATH: root + delimiter + process.env.PATH,
      PLAYWRIGHT_CLI_SESSION: 'inherited',
    };
    for (const flags of [[], ['-s=explicit'], ['-s', 'explicit'], ['--session=explicit'], ['--session', 'explicit']]) {
      const args = [...flags, 'fill', 'e1', 'words with spaces'];
      const entry = windows
        ? ['pwsh', '-NoProfile', '-File', wrapper, ...args]
        : ['bash', wrapper, ...args];
      const result = spawnSync(entry[0], entry.slice(1), { env, encoding: 'utf8' });
      assert.ifError(result.error);
      assert.equal(result.status, 17, result.stderr);
      assert.deepEqual(result.stdout.trimEnd().split(/\r?\n/u), [
        'inherited', '--yes', '--package', spec, 'playwright-cli', ...args,
      ]);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
