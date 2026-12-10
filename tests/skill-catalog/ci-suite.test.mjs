import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveSuites, selectSuiteFiles } from '../../scripts/run-ci-suite.mjs';

test('every configured memory suite is nonempty and invoked exactly once by CI', () => {
  const manifest = JSON.parse(readFileSync('.github/ci/memory-suites.json','utf8'));
  const suites = resolveSuites(manifest);
  const uses = [];
  for (const file of readdirSync('.github/workflows').filter(f => f.endsWith('.yml'))) {
    const source = readFileSync(join('.github/workflows',file),'utf8');
    for (const match of source.matchAll(/node scripts\/run-ci-suite\.mjs ((?:memory-[a-z]+\/[a-z0-9-]+[ \t]*)+)/g)) uses.push(...match[1].trim().split(/\s+/));
  }
  assert.deepEqual(uses.sort(), [...suites.keys()].sort());
  for (const files of suites.values()) assert.equal(files.length, new Set(files).size);
});

test('manifest expands globs and rejects invalid, missing, empty or unknown membership', () => {
  const dir = mkdtempSync(join(tmpdir(),'ci-suite-'));
  try {
    mkdirSync(join(dir,'tests','memory-engine'),{recursive:true});
    writeFileSync(join(dir,'tests','memory-engine','sample.test.mjs'),'');
    const name='memory-graph/verify', pattern='tests/memory-engine/sample*.test.mjs';
    const good={schemaVersion:1,suites:[name],files:{[pattern]:[name],'tests/memory-engine/sample.test.mjs':[name]}};
    assert.deepEqual(resolveSuites(good,dir).get(name),['tests/memory-engine/sample.test.mjs']);
    for (const bad of [
      {...good,suites:[name,name]},
      {...good,files:{}},
      {...good,files:{'tests/memory-engine/missing*.test.mjs':[name]}},
      {...good,files:{[pattern]:['memory-graph/unknown']}},
      {...good,files:{[pattern]:[name,name]}},
      {...good,files:{'tests/memory-engine/../sample.test.mjs':[name]}},
    ]) assert.throws(()=>resolveSuites(bad,dir));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('every runner job has a timeout and every workflow has a distinct concurrency namespace', () => {
  const groups = new Set();
  for (const file of readdirSync('.github/workflows').filter(f=>f.endsWith('.yml'))) {
    const source=readFileSync(join('.github/workflows',file),'utf8').replace(/\r\n/g,'\n');
    const group=source.match(/^concurrency:\n  group: (.+)\n  cancel-in-progress: (?:true|false)$/m)?.[1];
    assert.ok(group, file+' missing workflow concurrency');
    assert.ok(!groups.has(group), file+' duplicate concurrency group');
    groups.add(group);
    assert.ok(group.includes('github.workflow') && group.includes('github.event_name') && group.includes('github.ref'));
    const jobs=source.split(/^jobs:\s*$/m)[1];
    assert.ok(jobs,file+' missing jobs');
    for(const job of jobs.split(/\n  (?=[a-z][a-z0-9-]*:\n)/)) {
      if(/^    runs-on:/m.test(job)) assert.match(job,/^    timeout-minutes: [1-9][0-9]*$/m,file+' unbounded job');
    }
  }
});

test('coalesced CI suites run the sorted union and reject incomplete selections', () => {
  const suites = new Map([
    ['capture', ['c.test.mjs', 'shared.test.mjs']],
    ['evidence', ['a.test.mjs', 'shared.test.mjs']],
  ]);
  assert.deepEqual(selectSuiteFiles(suites, ['capture', 'evidence']), [
    'a.test.mjs', 'c.test.mjs', 'shared.test.mjs',
  ]);
  assert.deepEqual(selectSuiteFiles(suites, ['capture']), ['c.test.mjs', 'shared.test.mjs']);
  assert.throws(() => selectSuiteFiles(suites, []), /at least one/);
  assert.throws(() => selectSuiteFiles(suites, ['capture', 'missing']), /Unknown test suite/);
});
