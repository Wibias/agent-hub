import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export const SKIP_MANIFEST = 'skills/design-with-ai/tests/ci-skip.json';
export const DISCOVERY_COMMAND = 'node scripts/run-dwa-ci-tests.mjs';
const SUITE_ROOT = 'skills/design-with-ai/tests';
const ROUTING_WORKFLOW = '.github/workflows/verify-skill-routing.yml';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (statSync(abs).isDirectory()) walk(abs, out);
    else out.push(abs.split(path.sep).join('/'));
  }
  return out;
}

export function isSuite(file) {
  const base = file.split('/').pop();
  return base.endsWith('.test.mjs')
    || (base.startsWith('verify-') && base.endsWith('.mjs'))
    || (base.startsWith('test_') && base.endsWith('.py'));
}

const TEST_RUNTIME_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](?:node:assert(?:\/strict)?|@playwright\/test)['"]/;

export function importsAssertOrPlaywright(source) {
  return TEST_RUNTIME_IMPORT.test(source);
}

function listTestFiles(root = SUITE_ROOT) {
  return walk(root).map((abs) => {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    return `${SUITE_ROOT}/${rel}`;
  }).sort();
}

export function listSuites(root = SUITE_ROOT) {
  return listTestFiles(root).filter(isSuite);
}

export function listCandidates(root = SUITE_ROOT, repoRoot = process.cwd()) {
  return listTestFiles(root).filter((file) => {
    if (!file.endsWith('.mjs')) return false;
    return importsAssertOrPlaywright(readFileSync(path.join(repoRoot, file), 'utf8'));
  });
}

export function readSkipManifest(text) {
  const parsed = JSON.parse(text);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TypeError(`${SKIP_MANIFEST} must be an object of path to reason`);
  }
  return new Map(Object.entries(parsed));
}

export function runScripts(workflow) {
  const lines = workflow.split(/\r?\n/);
  const scripts = [];
  for (let index = 0; index < lines.length; index += 1) {
    const run = lines[index].match(/^(\s*)run:\s*(.*)$/);
    if (!run) continue;
    const indent = run[1].length;
    const parts = [run[2]];
    if (run[2] === '|' || run[2] === '|-' || run[2] === '>' || run[2] === '>-' || run[2] === '') {
      for (let next = index + 1; next < lines.length; next += 1) {
        const line = lines[next];
        if (line.trim() === '') {
          parts.push(line);
          continue;
        }
        if (line.match(/^\s*/)[0].length <= indent) break;
        parts.push(line.trim());
      }
    }
    scripts.push(parts.join('\n'));
  }
  return scripts.join('\n');
}

function mentions(text, file) {
  const escaped = file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\w./-])${escaped}(?:$|[^\\w./-])`).test(text);
}

function globsIn(text) {
  return text.match(/[A-Za-z0-9_./-]*\*[A-Za-z0-9_.*?-]*/g) ?? [];
}

function globMatches(glob, file) {
  const pattern = `^${glob.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`;
  return new RegExp(pattern).test(file);
}

export function executedByWorkflow(workflow, file, skips) {
  const text = runScripts(workflow);
  if (mentions(text, file)) return true;
  if (globsIn(text).some((glob) => globMatches(glob, file))) return true;
  return text.includes(DISCOVERY_COMMAND) && !skips.has(file);
}

export function coverageErrors({ suites, workflows, skips, candidates = [] }) {
  const present = new Set(suites);
  const candidateSet = new Set(candidates);
  const errors = [];
  for (const [file, reason] of skips) {
    if (!present.has(file) && !candidateSet.has(file)) {
      errors.push(`${file} is listed in ${SKIP_MANIFEST} but is neither a suite nor a .mjs/.spec.mjs file that imports node:assert or @playwright/test under ${SUITE_ROOT}/. Remove it so the skip manifest can only shrink.`);
      continue;
    }
    if (typeof reason !== 'string' || reason.trim() === '') {
      errors.push(`${file} is listed in ${SKIP_MANIFEST} without a reason.`);
    }
  }
  for (const file of suites) {
    const reason = skips.get(file);
    if (typeof reason === 'string' && reason.trim() !== '') continue;
    const covered = [...workflows].some(([, text]) => executedByWorkflow(text, file, skips));
    if (covered) continue;
    errors.push(`${file} is neither executed by ${ROUTING_WORKFLOW} nor listed with a reason in ${SKIP_MANIFEST}.`);
  }
  for (const file of candidates) {
    if (present.has(file)) continue;
    const reason = skips.get(file);
    if (typeof reason === 'string' && reason.trim() !== '') continue;
    errors.push(`${file} imports node:assert or @playwright/test, does not match the executed suite pattern, and is not listed with a reason in ${SKIP_MANIFEST}. Rename it to *.test.mjs or verify-*.mjs, or add it to ${SKIP_MANIFEST} with a reason.`);
  }
  return errors.sort();
}

export function suitesForUbuntu(suites, skips) {
  return suites.filter((file) => !skips.has(file));
}

export function loadRepoCoverage(repoRoot) {
  const suiteRoot = path.join(repoRoot, SUITE_ROOT);
  const suites = listSuites(suiteRoot);
  const candidates = listCandidates(suiteRoot, repoRoot);
  const skips = readSkipManifest(readFileSync(path.join(repoRoot, SKIP_MANIFEST), 'utf8'));
  const workflowDir = path.join(repoRoot, '.github/workflows');
  const workflows = new Map();
  for (const name of readdirSync(workflowDir)) {
    if (!name.endsWith('.yml')) continue;
    const rel = `.github/workflows/${name}`;
    workflows.set(rel, readFileSync(path.join(repoRoot, rel), 'utf8'));
  }
  return { suites, candidates, skips, workflows };
}
