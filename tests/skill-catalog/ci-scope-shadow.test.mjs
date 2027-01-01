import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { classifyPaths } from '../../scripts/ci-scope.mjs';
import { assessShadow, compareRuns, eventShadow } from '../../scripts/ci-scope-shadow.mjs';

const target = 'skills/github-delivery';
const files = ['upstream-managed-releases.json', target + '/manifest.json', target + '/SKILL.md', 'knowledge/index.json'];
const pin = { repository: 'Wibias/github-delivery', target, minimumVersion: '1.10.2', status: 'release',
  version: '1.2.4', tree: 'b'.repeat(40), sourceCommit: 'c'.repeat(40), archiveSha256: 'd'.repeat(64) };
const index = hash => ({ entries: [{ id: 'agents/github-delivery', path: '~/.agents/skills/github-delivery/SKILL.md',
  contentHash: hash.repeat(64) }, { id: 'another', contentHash: 'unrelated' }] });
const registry = value => ({ schemaVersion: 1, managedReleases: { 'github-delivery': value } });
function fixture() {
  const prior = { ...pin, version: '1.14.6', sourceCommit: 'e'.repeat(40), tree: 'f'.repeat(40), archiveSha256: '1'.repeat(64) };
  const head = { ...pin, version: '1.14.7' };
  return { paths: files, before: registry(prior), after: registry(head), tree: head.tree, fromIndex: index('a'), toIndex: index('b'),
    manifest: { schemaVersion: 1, kind: 'github-delivery/distribution-manifest', name: 'github-delivery',
      version: head.version, sourceCommit: head.sourceCommit } };
}

test('a pinned import only suggests two exclusions and never changes selected jobs', () => {
  const report = assessShadow(fixture());
  assert.deepEqual(report.wouldSkip, ['dwa', 'formal']);
  assert.deepEqual(report.actual, classifyPaths(files));
  assert.ok(report.actual.dwa && report.actual.formal);
  for (const name of ['core', 'skills', 'memory', 'reference', 'dwa-unit', 'memory-console', 'release-sync']) {
    assert.ok(report.keep.includes(name));
  }
});

test('one uncertain or mixed input keeps the current selection', () => {
  for (const outside of ['AGENTS.md', 'scripts/sync-github-delivery.py', 'skills/github-delivery/../other',
    'knowledge/INDEX.md', 'skills/github-delivery/', 'skills/github-delivery/abc\\x', '.github/workflows/test.yml']) {
    assert.deepEqual(assessShadow({ ...fixture(), paths: [...files, outside] }).wouldSkip, []);
  }
  for (const mutate of [
    x => x.paths = [], x => x.paths = files.slice(1), x => x.tree = '9'.repeat(40),
    x => x.toIndex.entries[1].contentHash = 'changed', x => x.manifest.sourceCommit = '9'.repeat(40),
    x => x.after.managedReleases.unknown = {}, x => x.after.managedReleases['github-delivery'].status = 'bootstrap',
    x => x.after.managedReleases['github-delivery'].version = '1.10.1', x => x.after.schemaVersion = 2,
    x => x.after.managedReleases['github-delivery'].archiveSha256 = 'invalid',
  ]) {
    const input = fixture();
    mutate(input);
    assert.deepEqual(assessShadow(input).wouldSkip, []);
  }
  assert.deepEqual(eventShadow({ event: 'workflow_dispatch' }).wouldSkip, []);
  assert.deepEqual(eventShadow({ event: 'push', head: 'a'.repeat(40), payload: { before: 'b'.repeat(40) }, cwd: 'absent' }).wouldSkip, []);
});

test('failure or missing outcome in a candidate exclusion prevents a clean replay', () => {
  const report = assessShadow(fixture());
  const sample = [
    "dwa-unit",
    "dwa / decision-lineage (node-24, windows-latest)",
    "formal / verify (ubuntu-latest)",
    "formal / verify (windows-latest)",
    "dwa / decision-lineage (node-22.18.0, ubuntu-latest)",
    "dwa / decision-lineage (node-22.18.0, windows-latest)",
    "dwa / decision-lineage (node-24, ubuntu-latest)",
    "dwa / dwa-decision-lineage-verification"
].map(name => ({ name, conclusion: 'success', seconds: 10 }));
  assert.equal(compareRuns(report, sample).jobSeconds, 70);
  for (const change of [{ seconds: -1 }, { name: 'dwa / renamed' }, { conclusion: 'skipped' }, { conclusion: 'cancelled' }]) {
    const some = structuredClone(sample);
    Object.assign(some.find(row => row.name.startsWith('dwa /')), change);
    assert.deepEqual(compareRuns(report, some), { clean: false, jobSeconds: null });
  }
  assert.equal(compareRuns(report, sample).clean, true);
  assert.equal(compareRuns(report, [...sample, { ...sample.find(row => row.name.startsWith('dwa /')), conclusion: 'failure' }]).clean, false);
  assert.equal(compareRuns(report, sample.slice(0, 1)).clean, false);
  assert.equal(compareRuns(report, []).clean, false);
});

test('report-only workflow step has no scope outputs or conditional job wiring', () => {
  const yaml = readFileSync('.github/workflows/verify-skill-routing.yml', 'utf8');
  assert.match(yaml, /run: node scripts\/ci-scope-shadow\.mjs report/);
  assert.doesNotMatch(yaml, /(?:needs|steps)\.shadow/);
  const source = readFileSync('scripts/ci-scope-shadow.mjs', 'utf8');
  assert.doesNotMatch(source, /GITHUB_OUTPUT/);
});
