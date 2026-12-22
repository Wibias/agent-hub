import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BASELINE = 'scripts/baselines/reference-reachability.txt';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else out.push(abs);
  }
  return out;
}

function skillRelative(skillRoot, abs) {
  return path.relative(skillRoot, abs).split(path.sep).join('/');
}

export function referenceFiles(skillRoot) {
  const dir = path.join(skillRoot, 'references');
  if (!existsSync(dir)) return [];
  return walk(dir).map((abs) => skillRelative(skillRoot, abs)).sort();
}

export function isReviewNote(relativePath) {
  const base = relativePath.split('/').pop();
  return /review-\d+/.test(base) || /20\d\d-\d\d-\d\d/.test(base);
}

function linksFrom(text, fromRelative, skillRoot, byBase) {
  const targets = new Set();
  const fromAbs = path.resolve(skillRoot, fromRelative);
  const pathRe = /references\/[A-Za-z0-9_./+-]+?\.[A-Za-z0-9]+/g;
  for (const match of text.matchAll(pathRe)) targets.add(path.resolve(skillRoot, match[0]));
  const linkRe = /\(([^)\s]+)\)/g;
  for (const match of text.matchAll(linkRe)) {
    const raw = match[1].split('#')[0];
    if (!raw || raw.startsWith('http') || raw.startsWith('mailto:')) continue;
    targets.add(path.resolve(path.dirname(fromAbs), raw));
  }
  for (const [base, files] of byBase) {
    if (base.length < 6 || files.length !== 1 || !text.includes(base)) continue;
    targets.add(path.resolve(skillRoot, files[0]));
  }
  const inside = [];
  for (const abs of targets) {
    const rel = path.relative(skillRoot, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    if (!existsSync(abs) || !statSync(abs).isFile()) continue;
    inside.push(rel.split(path.sep).join('/'));
  }
  return inside;
}

export function unreachableReferences(skillRoot) {
  const files = referenceFiles(skillRoot);
  const byBase = new Map();
  for (const rel of files) {
    const base = rel.split('/').pop();
    const list = byBase.get(base) ?? [];
    list.push(rel);
    byBase.set(base, list);
  }
  const distance = new Map([['SKILL.md', 0]]);
  const queue = [['SKILL.md', 0]];
  while (queue.length) {
    const [rel, depth] = queue.shift();
    if (depth >= 2) continue;
    let text = '';
    try {
      text = readFileSync(path.join(skillRoot, rel), 'utf8');
    } catch {
      continue;
    }
    for (const next of linksFrom(text, rel, skillRoot, byBase)) {
      if (distance.has(next)) continue;
      distance.set(next, depth + 1);
      queue.push([next, depth + 1]);
    }
  }
  return files.filter((rel) => !distance.has(rel));
}

export function readBaseline(text) {
  return text.split(/\r?\n/).filter((line) => line.trim() !== '' && !line.startsWith('#'));
}

export function reachabilityErrors({ skillRoot, repoRoot, baseline }) {
  const skillName = path.basename(skillRoot);
  const prefix = `skills/${skillName}/`;
  const unreachable = unreachableReferences(skillRoot).map((rel) => `${prefix}${rel}`);
  const present = new Set(unreachable);
  const allowed = new Set(baseline.filter((line) => line.startsWith(prefix)));
  const errors = [];
  for (const file of referenceFiles(skillRoot)) {
    const full = `${prefix}${file}`;
    if (!isReviewNote(file)) continue;
    errors.push(`${full} is a dated or PR-numbered review note and cannot live under skills/*/references/. Move it to docs/.`);
  }
  for (const file of unreachable) {
    if (allowed.has(file)) continue;
    errors.push(`${file} is not reachable within 2 hops of SKILL.md. Link it from SKILL.md, or from a file SKILL.md already links, or move it to docs/.`);
  }
  for (const file of allowed) {
    if (present.has(file)) continue;
    errors.push(`${file} is listed in scripts/baselines/reference-reachability.txt but is now reachable from SKILL.md or is gone. Remove it so the allowlist can only shrink.`);
  }
  return errors.sort();
}

export function repoRootFor(skillRoot) {
  return path.resolve(skillRoot, '..', '..');
}

export function checkSkill(skillRoot, repoRoot = repoRootFor(skillRoot)) {
  const baselinePath = path.join(repoRoot, BASELINE);
  const baseline = existsSync(baselinePath) ? readBaseline(readFileSync(baselinePath, 'utf8')) : [];
  return reachabilityErrors({ skillRoot: path.resolve(skillRoot), repoRoot, baseline });
}

function main() {
  const index = process.argv.indexOf('--skill-root');
  const skillRoot = index === -1 ? '' : process.argv[index + 1];
  if (!skillRoot) {
    console.error('Usage: node skills/skill-ratchet/scripts/reference-reachability.mjs --skill-root <path>');
    process.exit(2);
  }
  const errors = checkSkill(skillRoot);
  for (const error of errors) console.error(error);
  process.exit(errors.length === 0 ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
