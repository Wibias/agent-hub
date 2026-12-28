import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export const SKIP_MANIFEST = 'skills/video-production/tests/ci-skip.json';
export const DISCOVERY_COMMAND = 'node scripts/run-video-production-ci-tests.mjs';
const SUITE_ROOT = 'skills/video-production/tests';
const SCRIPT_ROOT = 'skills/video-production/scripts';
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
    || (base.startsWith('verify-') && (base.endsWith('.mjs') || base.endsWith('.py')))
    || ((base.startsWith('test_') || base.startsWith('test-')) && base.endsWith('.py'));
}

export function listSuites(repoRoot) {
  const testsRoot = path.join(repoRoot, SUITE_ROOT);
  const suites = walk(testsRoot).map((abs) => {
    const rel = path.relative(testsRoot, abs).split(path.sep).join('/');
    return `${SUITE_ROOT}/${rel}`;
  });
  for (const name of readdirSync(path.join(repoRoot, SCRIPT_ROOT))) {
    if (name.startsWith('test_') && name.endsWith('.py')) {
      suites.push(`${SCRIPT_ROOT}/${name}`);
    }
  }
  return suites.filter(isSuite).sort();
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

export function coverageErrors({ suites, workflows, skips, allowedSkips }) {
  const present = new Set(suites);
  const errors = [];
  for (const [file, reason] of skips) {
    if (!present.has(file)) {
      errors.push(`${file} is listed in ${SKIP_MANIFEST} but is not a suite under ${SUITE_ROOT}/ or ${SCRIPT_ROOT}/test_*.py. Remove it so the skip manifest can only shrink.`);
      continue;
    }
    if (typeof reason !== 'string' || reason.trim() === '') {
      errors.push(`${file} is listed in ${SKIP_MANIFEST} without a reason.`);
    }
    if (allowedSkips && !allowedSkips.has(file)) {
      errors.push(`${file} is a new skip in ${SKIP_MANIFEST}. The skip manifest can only shrink. Run it with ${DISCOVERY_COMMAND} instead of adding a skip.`);
    }
  }
  for (const file of suites) {
    const reason = skips.get(file);
    if (typeof reason === 'string' && reason.trim() !== '') continue;
    const covered = [...workflows].some(([, text]) => executedByWorkflow(text, file, skips));
    if (covered) continue;
    errors.push(`${file} is neither executed by ${ROUTING_WORKFLOW} nor listed with a reason in ${SKIP_MANIFEST}.`);
  }
  return errors.sort();
}

export function suitesForUbuntu(suites, skips) {
  return suites.filter((file) => !skips.has(file));
}

export function loadRepoCoverage(repoRoot) {
  const suites = listSuites(repoRoot);
  const skips = readSkipManifest(readFileSync(path.join(repoRoot, SKIP_MANIFEST), 'utf8'));
  const workflowDir = path.join(repoRoot, '.github/workflows');
  const workflows = new Map();
  for (const name of readdirSync(workflowDir)) {
    if (!name.endsWith('.yml')) continue;
    const rel = `.github/workflows/${name}`;
    workflows.set(rel, readFileSync(path.join(repoRoot, rel), 'utf8'));
  }
  return { suites, skips, workflows };
}
