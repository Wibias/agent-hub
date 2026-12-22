import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from '../lib/spawn.mjs';
import { listSuites, readSkipManifest, SKIP_MANIFEST, suitesForUbuntu } from './dwa-ci-suites.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const suites = listSuites(path.join(repoRoot, 'skills/design-with-ai/tests'));
const skips = readSkipManifest(readFileSync(path.join(repoRoot, SKIP_MANIFEST), 'utf8'));
const selected = suitesForUbuntu(suites, skips);
const nodeTests = selected.filter((file) => file.endsWith('.test.mjs'));
const programs = selected.filter((file) => !file.endsWith('.test.mjs'));

if (nodeTests.length > 0) {
  execFileSync(process.execPath, ['--test', ...nodeTests], { cwd: repoRoot, stdio: 'inherit' });
}
for (const file of programs) {
  const command = file.endsWith('.py') ? 'python3' : process.execPath;
  execFileSync(command, [file], { cwd: repoRoot, stdio: 'inherit' });
}
