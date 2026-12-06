import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ESLINT_SUPPRESSIONS = 'eslint-suppressions.json';
export const MAX_LINES_BASELINE = 'scripts/baselines/max-lines.json';
export const CHECKJS_BASELINE = 'scripts/baselines/checkjs-directories.json';
export const MAX_LINES = 300;

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function posix(path) {
  return path.replaceAll('\\', '/');
}

export function diffMaxLines(actual, baseline) {
  const problems = [];
  const keys = new Set([...Object.keys(actual), ...Object.keys(baseline)]);
  for (const file of [...keys].sort()) {
    const now = actual[file] ?? 0;
    const allowed = baseline[file] ?? 0;
    if (now > allowed) {
      problems.push(allowed === 0
        ? `${file} has ${now} lines. max-lines allows ${MAX_LINES}. Split the file. Do not add it to ${MAX_LINES_BASELINE}.`
        : `${file} grew from ${allowed} to ${now} lines. max-lines allows ${MAX_LINES}. Do not raise ${MAX_LINES_BASELINE}.`);
    } else if (now < allowed) {
      const detail = now === 0
        ? `${file} no longer exceeds ${MAX_LINES} lines.`
        : `${file} shrank from ${allowed} to ${now} lines.`;
      problems.push(`${detail} Lower ${MAX_LINES_BASELINE} so it can only shrink.`);
    }
  }
  return problems;
}

export function diffCheckJs(actual, baseline) {
  const problems = [];
  const keys = new Set([...Object.keys(actual), ...Object.keys(baseline)]);
  for (const dir of [...keys].sort()) {
    const now = actual[dir] ?? 0;
    const allowed = baseline[dir] ?? 0;
    if (now > allowed) {
      problems.push(`${dir} checkJs errors increased from ${allowed} to ${now}. Fix the new tsc error (tsc --noEmit --allowJs --checkJs). Do not raise ${CHECKJS_BASELINE}.`);
    } else if (now < allowed) {
      problems.push(`${dir} checkJs errors decreased from ${allowed} to ${now}. Lower ${CHECKJS_BASELINE} so it can only shrink.`);
    }
  }
  return problems;
}

export function maxLinesFromEslint(results, cwd) {
  const counts = {};
  for (const result of results) {
    const file = posix(relative(cwd, result.filePath));
    for (const message of [...result.messages, ...(result.suppressedMessages ?? [])]) {
      if (message.ruleId !== 'max-lines') continue;
      const match = String(message.message).match(/\((\d+)\)/);
      if (!match) throw new Error(`Unrecognized max-lines message for ${file}: ${message.message}`);
      counts[file] = Number(match[1]);
    }
  }
  return counts;
}

export function parseTsc(text, cwd) {
  const root = posix(cwd).replace(/\/$/, '');
  const counts = {};
  for (const line of String(text).split(/\r?\n/)) {
    const match = line.match(/^(.+?)\(\d+,\d+\): error TS\d+:/);
    if (!match) continue;
    let file = posix(match[1]);
    if (file.startsWith(`${root}/`)) file = file.slice(root.length + 1);
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.';
    counts[dir] = (counts[dir] ?? 0) + 1;
  }
  return counts;
}

export function formatLintMessages(results, cwd) {
  const lines = [];
  for (const result of results) {
    const file = posix(relative(cwd, result.filePath));
    for (const message of result.messages) {
      if (!message.ruleId) continue;
      const fix = message.ruleId === 'n/no-process-exit'
        ? 'Throw an error instead of process.exit().'
        : message.ruleId === 'no-empty'
          ? 'Give the empty block a body or handle the error.'
          : message.ruleId === 'max-lines'
            ? `Keep the file at or below ${MAX_LINES} lines.`
            : 'Fix the violation.';
      lines.push(`${file}:${message.line} ${message.ruleId}: ${message.message} ${fix} Do not add a suppression to ${ESLINT_SUPPRESSIONS}.`);
    }
  }
  return lines;
}

function run(root, script, args) {
  return spawnSync(process.execPath, [resolve(root, script), ...args], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
}

export function runEslint(root, args) {
  const result = run(root, 'node_modules/eslint/bin/eslint.js', args);
  if (result.error) throw result.error;
  return result;
}

export function runTsc(root) {
  const result = run(root, 'node_modules/typescript/bin/tsc', ['-p', 'tsconfig.checkjs.json', '--pretty', 'false', '--noEmit']);
  if (result.error) throw result.error;
  return result;
}

function readBaseline(root, path) {
  return JSON.parse(readFileSync(resolve(root, path), 'utf8'));
}

export function checkRepo(root) {
  const problems = [];
  const lint = runEslint(root, ['.', '-f', 'json', '--suppressions-location', ESLINT_SUPPRESSIONS]);
  let results = null;
  try {
    results = JSON.parse(lint.stdout || '[]');
    if (!Array.isArray(results)) throw new Error('ESLint JSON was not a report array');
  } catch (error) {
    problems.push(`ESLint did not return JSON (${error.message}). ${lint.stderr || ''}`.trim());
  }
  if (results) problems.push(...formatLintMessages(results, root));
  if (lint.stderr && lint.stderr.includes('suppressions left that do not occur anymore')) {
    problems.push(`Unused entries in ${ESLINT_SUPPRESSIONS}. Re-run eslint with --prune-suppressions and commit the smaller file. The baseline only shrinks. Do not pass --pass-on-unpruned-suppressions.`);
  } else if (lint.status && lint.status !== 1 && !problems.length) {
    problems.push(lint.stderr || `ESLint exited ${lint.status}.`);
  }
  if (results) {
    problems.push(...diffMaxLines(maxLinesFromEslint(results, root), readBaseline(root, MAX_LINES_BASELINE)));
  }
  const tsc = runTsc(root);
  if (tsc.status !== 0 && tsc.status !== 1) problems.push(tsc.stderr || `tsc exited ${tsc.status}.`);
  problems.push(...diffCheckJs(parseTsc(`${tsc.stdout || ''}\n${tsc.stderr || ''}`, root), readBaseline(root, CHECKJS_BASELINE)));
  return problems;
}

function main() {
  const problems = checkRepo(repoRoot);
  if (!problems.length) {
    console.log('ESLint suppressions, max-lines, and memory-engine checkJs match their baselines.');
    return;
  }
  console.error(problems.join('\n'));
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
