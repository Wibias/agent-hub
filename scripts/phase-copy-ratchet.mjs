import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PHASE_MODULE = 'reference-graph/phase.mjs';
export const PHASE_COPY_ALLOWLIST = 'scripts/baselines/phase-copy-files.txt';
const SKIP_DIRS = new Set(['.git', 'node_modules']);
const VENDOR = 'skills/design-with-ai/internal';

export function isPhaseCopy(path) {
  const name = path.replaceAll('\\', '/').split('/').pop();
  if (/^p\d+-/.test(name)) return true;
  if (name.startsWith('impeccable-v')) return false;
  return /-(?:v|d)\d+(?:\.|-)/.test(name);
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
        if (SKIP_DIRS.has(entry.name) || rel === VENDOR || rel.startsWith(`${VENDOR}/`)) continue;
        stack.push(absolute);
        continue;
      }
      if (entry.isFile() && isPhaseCopy(rel)) found.push(rel);
    }
  }
  return found.sort();
}

export function readPhaseCopyAllowlist(root) {
  const text = readFileSync(resolve(root, PHASE_COPY_ALLOWLIST), 'utf8').replace(/\r\n/g, '\n');
  if (text.length && !text.endsWith('\n')) {
    return { paths: text.split('\n'), newline: false };
  }
  return { paths: text.split('\n').filter(line => line.length), newline: true };
}

export function phaseCopyHint(path) {
  const name = path.replaceAll('\\', '/').split('/').pop();
  const shrink = `Do not add ${path}, and do not add it to ${PHASE_COPY_ALLOWLIST} (that list only shrinks).`;
  if (/^p\d+-/.test(name)) return `Add the phase id and role through definePhase in ${PHASE_MODULE}. ${shrink}`;
  if (name.includes('memory-graph')) return `Parameterise memory-engine/memory-graph.mjs and pass the version as an argument. ${shrink}`;
  if (name.endsWith('.md')) return `Extend the existing document. ${shrink}`;
  const sibling = path.replace(/-(?:v|d)\d+(?=\.|-)/, '');
  return `Parameterise ${sibling} and pass the version as an argument. ${shrink}`;
}

export function diffPhaseCopies(found, allow, { newline = true } = {}) {
  const problems = [];
  if (!newline) problems.push(`${PHASE_COPY_ALLOWLIST} must end with a newline.`);
  const unique = new Set(allow);
  if (unique.size !== allow.length) {
    problems.push(`${PHASE_COPY_ALLOWLIST} has duplicate paths. Keep it sorted and unique; it may only shrink.`);
  }
  const sorted = [...unique].sort();
  if (allow.length === unique.size && allow.some((path, index) => path !== sorted[index])) {
    problems.push(`${PHASE_COPY_ALLOWLIST} is not sorted. Sort it. Do not add paths; the list may only shrink.`);
  }
  const allowSet = unique;
  const foundSet = new Set(found);
  for (const path of found) {
    if (!allowSet.has(path)) problems.push(`${path} is a new phase-copy file (pN-*, -vN, or -dN). ${phaseCopyHint(path)}`);
  }
  for (const path of sorted) {
    if (!foundSet.has(path)) {
      problems.push(`${path} is on ${PHASE_COPY_ALLOWLIST} but is no longer a phase-copy file. Remove that line so the list shrinks.`);
    }
  }
  return problems;
}

export function checkPhaseCopies(root) {
  const found = walk(root);
  const allow = readPhaseCopyAllowlist(root);
  return diffPhaseCopies(found, allow.paths, { newline: allow.newline });
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const problems = checkPhaseCopies(root);
  if (!problems.length) {
    const count = readPhaseCopyAllowlist(root).paths.length;
    console.log(`Phase-copy allowlist covers ${count} existing pN-* / -vN / -dN files and rejects new ones.`);
    return;
  }
  console.error(problems.join('\n'));
  process.exitCode = 1;
}

export function phaseCopyFiles(root) {
  return walk(root);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
