import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HELPER_MODULES = {
  canonicalJson: 'lib/canonical-json.mjs',
  nonEmpty: 'lib/non-empty.mjs',
  readJson: 'lib/read-json.mjs',
  requireGitSha: 'lib/require-git-sha.mjs',
  sha256: 'lib/sha256.mjs',
};
export const HELPER_ALLOWLIST = 'scripts/baselines/helper-defs.txt';
const NAMES = Object.keys(HELPER_MODULES).join('|');
const DEF = new RegExp(`^(?:export\\s+)?(?:async\\s+)?function\\s+(${NAMES})\\b|^(?:export\\s+)?(?:const|let|var)\\s+(${NAMES})\\b`);
const SKIP = new Set(['.git', 'node_modules']);
const VENDOR = 'skills/design-with-ai/internal';

export function helperDefs(text) {
  const found = [];
  for (const line of text.split('\n')) {
    const match = DEF.exec(line);
    if (!match) continue;
    found.push(match[1] || match[2]);
  }
  return found;
}

function walk(root) {
  const found = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const absolute = join(dir, entry.name);
      const rel = relative(root, absolute).split(sep).join('/');
      if (entry.isDirectory()) {
        if (SKIP.has(entry.name) || rel === VENDOR || rel.startsWith(`${VENDOR}/`)) continue;
        stack.push(absolute);
        continue;
      }
      if (!entry.isFile() || !/\.(?:mjs|js|cjs)$/.test(entry.name)) continue;
      for (const name of helperDefs(readFileSync(absolute, 'utf8'))) {
        if (HELPER_MODULES[name] === rel) continue;
        found.push(`${rel} ${name}`);
      }
    }
  }
  return found.sort();
}

export function helperDefSites(root) {
  return walk(root);
}

export function readHelperAllowlist(root) {
  const text = readFileSync(resolve(root, HELPER_ALLOWLIST), 'utf8').replace(/\r\n/g, '\n');
  return { entries: text.split('\n').filter(line => line.length), newline: text.endsWith('\n') };
}

export function diffHelperDefs(found, allow, { newline = true } = {}) {
  const problems = [];
  if (!newline) problems.push(`${HELPER_ALLOWLIST} must end with a newline.`);
  const unique = new Set(allow);
  if (unique.size !== allow.length) problems.push(`${HELPER_ALLOWLIST} has duplicate entries. It may only shrink.`);
  const sorted = [...unique].sort();
  if (allow.length === unique.size && allow.some((entry, index) => entry !== sorted[index])) {
    problems.push(`${HELPER_ALLOWLIST} is not sorted. Sort it. Do not add entries; the list may only shrink.`);
  }
  const allowSet = unique;
  const foundSet = new Set(found);
  for (const entry of found) {
    if (allowSet.has(entry)) continue;
    const [path, name] = entry.split(' ');
    problems.push(`${path} defines ${name}. Import it from ${HELPER_MODULES[name]}. Do not add it to ${HELPER_ALLOWLIST} (that list only shrinks).`);
  }
  for (const entry of sorted) {
    if (!foundSet.has(entry)) {
      problems.push(`${entry} is on ${HELPER_ALLOWLIST} but the definition is gone. Remove that line so the list shrinks.`);
    }
  }
  return problems;
}

export function checkHelperDefs(root) {
  const allow = readHelperAllowlist(root);
  return diffHelperDefs(helperDefSites(root), allow.entries, { newline: allow.newline });
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkHelperDefs(root);
  if (!problems.length) {
    console.log(`Duplicate helper definitions are limited to ${readHelperAllowlist(root).entries.length} baselined entries.`);
    return;
  }
  console.error(problems.join('\n'));
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
