import { readFileSync, globSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, '.github/ci/memory-suites.json');
const suiteName = /^memory-(?:graph|console|capture|evidence|mcp)\/[a-z][a-z0-9-]*$/;
const testPattern = /^tests\/memory-engine\/[a-zA-Z0-9_.*-]+\.test\.mjs$/;

export function resolveSuites(manifest, cwd = root) {
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.suites) ||
      !manifest.suites.length || !manifest.files || Array.isArray(manifest.files) ||
      typeof manifest.files !== 'object') throw Error('Invalid CI suite manifest');
  const suites = new Map();
  for (const name of manifest.suites) {
    if (typeof name !== 'string' || !suiteName.test(name) || suites.has(name))
      throw Error('Invalid or duplicate suite: ' + name);
    suites.set(name, new Set());
  }
  for (const [pattern, memberships] of Object.entries(manifest.files)) {
    if (!testPattern.test(pattern) || !Array.isArray(memberships) ||
        !memberships.length || new Set(memberships).size !== memberships.length)
      throw Error('Invalid test membership: ' + pattern);
    const matches = globSync(pattern, { cwd }).map(p => p.replaceAll('\\', '/')).sort();
    if (!matches.length) throw Error('No matching tests: ' + pattern);
    for (const file of matches) {
      if (!testPattern.test(file) || !statSync(resolve(cwd, file)).isFile())
        throw Error('Invalid matched test: ' + file);
    }
    for (const name of memberships) {
      if (!suites.has(name)) throw Error('Unknown suite membership: ' + name);
      for (const file of matches) suites.get(name).add(file);
    }
  }
  for (const [name, files] of suites) {
    if (!files.size) throw Error('Empty test suite: ' + name);
    suites.set(name, [...files].sort());
  }
  return suites;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [name, ...extra] = process.argv.slice(2);
  if (extra.length) throw Error('Expected exactly one CI suite name or --list');
  const suites = resolveSuites(JSON.parse(readFileSync(manifestPath, 'utf8')));
  if (name === '--list') console.log(JSON.stringify(Object.fromEntries(suites), null, 2));
  else {
    if (!suites.has(name)) throw Error('Unknown test suite: ' + name);
    const files = suites.get(name);
    console.log(`Running ${name}: ${files.length} test files`);
    const result = spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio: 'inherit', windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
