import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SPAWN_MODULE = 'lib/spawn.mjs';
export const SPAWN_ALLOWLIST = 'scripts/baselines/direct-spawn-files.txt';
const SKIP = new Set(['.git', 'node_modules']);
const VENDOR = 'skills/design-with-ai/internal';
const IMPORT = /(?:from\s+|require\(\s*)['"](?:node:)?child_process['"]/;
const CALL = /\b(?:spawnSync|spawn|execFileSync|execFile|execSync|exec|fork)\b/;
const MEMBER = /\bchild_process\s*\.\s*(?:spawnSync|spawn|execFileSync|execFile|execSync|exec|fork)\b/;

export function isDirectSpawn(text) {
  return MEMBER.test(text) || (IMPORT.test(text) && CALL.test(text));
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
      if (!entry.isFile() || !/\.(?:mjs|js|cjs)$/.test(entry.name) || rel === SPAWN_MODULE) continue;
      const text = readFileSync(absolute, 'utf8');
      if (isDirectSpawn(text)) found.push(rel);
    }
  }
  return found.sort();
}

export function directSpawnFiles(root) {
  return walk(root);
}

export function readSpawnAllowlist(root) {
  const text = readFileSync(resolve(root, SPAWN_ALLOWLIST), 'utf8').replace(/\r\n/g, '\n');
  const newline = text.endsWith('\n');
  return { paths: text.split('\n').filter(line => line.length), newline };
}

export function diffDirectSpawn(found, allow, { newline = true } = {}) {
  const problems = [];
  if (!newline) problems.push(`${SPAWN_ALLOWLIST} must end with a newline.`);
  const unique = new Set(allow);
  if (unique.size !== allow.length) problems.push(`${SPAWN_ALLOWLIST} has duplicate paths. It may only shrink.`);
  const sorted = [...unique].sort();
  if (allow.length === unique.size && allow.some((path, index) => path !== sorted[index])) {
    problems.push(`${SPAWN_ALLOWLIST} is not sorted. Sort it. Do not add paths; the list may only shrink.`);
  }
  const allowSet = unique;
  const foundSet = new Set(found);
  for (const path of found) {
    if (!allowSet.has(path)) {
      problems.push(`${path} calls child_process spawn/execFile directly. Import spawn, spawnSync, execFile, or execFileSync from ${SPAWN_MODULE} so windowsHide is set and Windows .cmd/.exe shims resolve. Do not add it to ${SPAWN_ALLOWLIST} (that list only shrinks).`);
    }
  }
  for (const path of sorted) {
    if (!foundSet.has(path)) {
      problems.push(`${path} is on ${SPAWN_ALLOWLIST} but no longer spawns directly. Remove that line so the list shrinks.`);
    }
  }
  return problems;
}

export function checkDirectSpawn(root) {
  const allow = readSpawnAllowlist(root);
  return diffDirectSpawn(directSpawnFiles(root), allow.paths, { newline: allow.newline });
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkDirectSpawn(root);
  if (!problems.length) {
    console.log(`Direct child_process spawn sites are limited to ${readSpawnAllowlist(root).paths.length} baselined files.`);
    return;
  }
  console.error(problems.join('\n'));
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
