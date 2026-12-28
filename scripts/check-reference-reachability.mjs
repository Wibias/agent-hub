#!/usr/bin/env node
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from '../lib/spawn.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(scriptDir, '..');
const reachabilityCli = path.join(
  defaultRepoRoot,
  'skills/skill-ratchet/scripts/reference-reachability.mjs',
);

export function listSkillsWithReferences(repoRoot) {
  const skillsRoot = path.join(repoRoot, 'skills');
  if (!existsSync(skillsRoot) || !statSync(skillsRoot).isDirectory()) return [];
  const skills = [];
  for (const name of readdirSync(skillsRoot).sort()) {
    const skillRoot = path.join(skillsRoot, name);
    const references = path.join(skillRoot, 'references');
    if (!statSync(skillRoot).isDirectory()) continue;
    if (!existsSync(references) || !statSync(references).isDirectory()) continue;
    skills.push(skillRoot);
  }
  return skills;
}

export function checkRepoReferences(repoRoot = defaultRepoRoot) {
  const failures = [];
  for (const skillRoot of listSkillsWithReferences(repoRoot)) {
    const result = spawnSync(
      process.execPath,
      [reachabilityCli, '--skill-root', skillRoot],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    if (result.error) {
      failures.push(`${path.relative(repoRoot, skillRoot)}: ${result.error.message}`);
      continue;
    }
    if (result.status === 0) continue;
    const detail = `${result.stderr ?? ''}${result.stdout ?? ''}`.trim();
    failures.push(detail || `${path.relative(repoRoot, skillRoot)} failed with exit ${result.status}`);
  }
  return failures;
}

function parseRoot(argv) {
  const index = argv.indexOf('--root');
  if (index === -1) return defaultRepoRoot;
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) {
    console.error('Usage: node scripts/check-reference-reachability.mjs [--root <repo>]');
    process.exit(2);
  }
  return path.resolve(value);
}

function main() {
  const repoRoot = parseRoot(process.argv.slice(2));
  const failures = checkRepoReferences(repoRoot);
  for (const failure of failures) console.error(failure);
  process.exit(failures.length === 0 ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
