#!/usr/bin/env node
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkSkill } from '../skills/skill-ratchet/scripts/reference-reachability.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(scriptDir, '..');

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
    try {
      const errors = checkSkill(path.resolve(skillRoot));
      if (errors.length) failures.push(errors.join('\n'));
    } catch (error) {
      failures.push(`${path.relative(repoRoot, skillRoot)}: ${error.message}`);
    }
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
