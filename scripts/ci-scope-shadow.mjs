// Advisory only. No output of this script participates in the required-check DAG.
import { execFileSync } from '../lib/spawn.mjs';
import { appendFileSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { classifyPaths } from './ci-scope.mjs';

const target = 'skills/github-delivery';
const releases = 'upstream-managed-releases.json';
const index = 'knowledge/index.json';
const manifestPath = target + '/manifest.json';
const keep = ['core', 'skills', 'memory', 'reference', 'dwa-unit', 'memory-console', 'release-sync'];
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && !/^0+$/.test(value);
const full = (reason, paths) => ({ actual: classifyPaths(paths), wouldSkip: [], keep: [...keep, 'dwa', 'formal'], reason });

function purePaths(paths) {
  return Array.isArray(paths) && paths.includes(releases) && paths.includes(manifestPath)
    && paths.every(path => path === releases || path === index ||
      (typeof path === 'string' && path.startsWith(target + '/') && !/[\\\x00-\x1f]/.test(path)
       && path.split('/').every(part => part && part !== '.' && part !== '..')));
}

function validPin(registry) {
  const pin = registry?.managedReleases?.['github-delivery'];
  if (registry?.schemaVersion !== 1 || pin?.target !== target || pin.repository !== 'Wibias/github-delivery'
    || pin.status !== 'release' || pin.minimumVersion !== '1.10.2'
    || typeof pin.version !== 'string' || !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/.test(pin.version)
    || !sha(pin.tree) || !sha(pin.sourceCommit) || !hash(pin.archiveSha256)) return;
  return pin;
}

function newer(version, baseline) {
  const parts = version.split('.').map(BigInt);
  const old = baseline.split('.').map(BigInt);
  const changed = parts.findIndex((part, i) => part !== old[i]);
  return changed !== -1 && parts[changed] > old[changed];
}

function changedOnly(before, after, select, keys) {
  const copy = structuredClone(before);
  const left = select(copy);
  const right = select(after);
  if (!left || !right || keys.some(k => left[k] === right[k])) return false;
  for (const key of keys) left[key] = right[key];
  return isDeepStrictEqual(copy, after);
}

function deliveryEntry(document) {
  if (!Array.isArray(document?.entries)) return;
  const matches = document.entries.filter(entry => entry?.id === 'agents/github-delivery');
  if (matches.length === 1 && matches[0].path === '~/.agents/skills/github-delivery/SKILL.md'
    && hash(matches[0].contentHash)) return matches[0];
}

export function assessShadow({ paths, before, after, tree, manifest, fromIndex, toIndex } = {}) {
  if (!purePaths(paths)) return full('mixed or unknown change', paths);
  const old = validPin(before);
  const pin = validPin(after);
  if (!old || !pin || !newer(pin.version, old.version) || !newer(pin.version, pin.minimumVersion)
    || !changedOnly(before, after, validPin, ['tree', 'version', 'sourceCommit', 'archiveSha256'])
    || tree !== pin.tree || manifest?.name !== 'github-delivery' || manifest.schemaVersion !== 1
    || manifest.kind !== 'github-delivery/distribution-manifest'
    || manifest.sourceCommit !== pin.sourceCommit || manifest.version !== pin.version) {
    return full('unverified import metadata', paths);
  }
  if (paths.includes(index) && !changedOnly(fromIndex, toIndex, deliveryEntry, ['contentHash'])) {
    return full('unrelated knowledge changes', paths);
  }
  return { actual: classifyPaths(paths), wouldSkip: ['dwa', 'formal'], keep,
    reason: 'consistent delivery pins only, independent release attestation still required' };
}

// The complete observed matrix is a contract. New, missing and retried lanes invalidate comparison.
const comparisonJobs = [
  ...['node-22.18.0', 'node-24'].flatMap(node => ['ubuntu-latest', 'windows-latest']
    .map(os => 'dwa / decision-lineage (' + node + ', ' + os + ')')),
  'dwa / dwa-decision-lineage-verification',
  'formal / verify (ubuntu-latest)', 'formal / verify (windows-latest)',
];
const expectedJobs = new Set([
  ...comparisonJobs, 'scope', 'Release core', 'AgentHub release governance', 'dwa-unit',
  'memory-foundation', 'memory-graph / verify', 'memory-console / capture-diagnostics',
  'memory-console / console-design', 'reference-graph / verify', 'skills / structural',
  ...['ubuntu-latest', 'windows-latest'].map(os => 'skills / focused (' + os + ')'),
  ...['memory-capture', 'memory-evidence', 'memory-mcp'].flatMap(suite =>
    ['ubuntu-24.04', 'windows-2022'].map(os => suite + ' / verify (' + os + ')')),
  ...[16, 17, 18, 19, 20, 21].map(n => 'reference-boundaries / p' + n),
]);

export function compareRuns(report, sample) {
  const clean = report.wouldSkip.length === 2 && Array.isArray(sample) && sample.length === expectedJobs.size
    && new Set(sample.map(job => job?.name)).size === expectedJobs.size
    && sample.every(job => expectedJobs.has(job?.name) && job.conclusion === 'success'
      && Number.isFinite(job.seconds) && job.seconds >= 0);
  const seconds = clean ? sample.filter(job => comparisonJobs.includes(job.name))
    .reduce((sum, job) => sum + job.seconds, 0) : null;
  return { clean: clean && Number.isFinite(seconds), jobSeconds: Number.isFinite(seconds) ? seconds : null };
}

function git(cwd, ...args) {
  return new TextDecoder('utf-8', { fatal: true }).decode(execFileSync('git', args,
    { cwd, windowsHide: true, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
}
function evaluate(cwd, base, head) {
  if (!sha(base) || !sha(head)) return full('invalid revision');
  try {
    git(cwd, 'merge-base', '--is-ancestor', base, head);
    const diff = git(cwd, 'diff', '--name-only', '-z', '--no-renames', base, head, '--');
    if (!diff.endsWith('\0')) return full('incomplete diff');
    const paths = diff.slice(0, -1).split('\0');
    if (!purePaths(paths)) return full('mixed or unknown change', paths);
    const read = (rev, path) => JSON.parse(git(cwd, 'show', rev + ':' + path));
    return assessShadow({ paths, before: read(base, releases), after: read(head, releases),
      tree: git(cwd, 'rev-parse', head + ':' + target).trim(), manifest: read(head, manifestPath),
      ...(paths.includes(index) ? { fromIndex: read(base, index), toIndex: read(head, index) } : {}) });
  } catch {
    return full('unreadable history or metadata');
  }
}
export function eventShadow({event, payload, head, cwd = process.cwd()}) {
  if (!['pull_request', 'push'].includes(event) || !sha(head)) return full('unsupported event');
  try {
    if (git(cwd, 'rev-parse', 'HEAD').trim() !== head) return full('checkout mismatch');
    return evaluate(cwd, event === 'pull_request' ? payload?.pull_request?.base?.sha : payload?.before, head);
  } catch {
    return full('checkout unavailable');
  }
}

function replay(ref = 'HEAD', limit = '50', observations) {
  if (!/^[1-9]\d{0,2}$/.test(limit)) throw new Error('Expected 1 to 999 merges');
  const cwd = process.cwd();
  const tip = git(cwd, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
  const samples = observations ? JSON.parse(readFileSync(observations, 'utf8')) : {};
  const history = git(cwd, 'log', '--merges', '--first-parent', '--format=%H %P', '-' + limit, tip, '--');
  const merges = history.trim().split('\n').filter(Boolean).map(line => {
    const [head, base, source] = line.split(' ');
    const report = evaluate(cwd, base, head);
    return { head, base, source, ...report, ...compareRuns(report, samples[source]) };
  });
  const clean = merges.filter(merge => merge.clean);
  return { tip, count: merges.length, broad: merges.filter(row => Object.values(row.actual).every(Boolean)).length,
    proposals: merges.filter(row => row.wouldSkip.length).length, completeComparisons: clean.length,
    observedJobSeconds: clean.length ? clean.reduce((n, row) => n + row.jobSeconds, 0) : null, merges };
}

if (import.meta.main) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'report') {
    let payload;
    try { payload = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')); } catch { payload = undefined; }
    const report = eventShadow({ event: process.env.GITHUB_EVENT_NAME, payload, head: process.env.GITHUB_SHA });
    console.log(JSON.stringify(report));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      '### CI shadow (advisory only)\n\nAll selected jobs still run. Proposed exclusions: '
      + (report.wouldSkip.join(', ') || 'none') + '. Reason: ' + report.reason + '.\n');
  } else if (cmd === 'replay') console.log(JSON.stringify(replay(...args), null, 2));
  else throw new Error('Expected report or replay [ref [limit [observations.json]]]');
}
