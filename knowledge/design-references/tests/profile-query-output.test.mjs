import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runP69BoundQuery } from '../scripts/query-host-runtime.mjs';
import { presentProfileQuery } from '../scripts/profile-query-output.mjs';

const cli = fileURLToPath(new URL('../scripts/query-runtime.mjs', import.meta.url));
const spatial = ['--profile', 'deep', '--surface', 'operator-control',
  '--job', 'Host-Tracker als räumliche Spielbank: Spieler, Runden und offene Zahlungen in einem Raum bedienen',
  '--platform', 'interactive-3d', '--dimensions', 'hierarchy,controls,spatial-camera,states',
  '--no-record-usage'];

function run(args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.ok(status === 0 || status === 2, stderr);
  return { status, data: JSON.parse(stdout), bytes: Buffer.byteLength(stdout) };
}

test('open spatial lookup returns the same gap without the generic inventory', () => {
  const raw = run(spatial);
  const compact = run([...spatial, '--compact']);
  assert.equal(compact.status, raw.status);
  assert.deepEqual(compact.data.coverageGaps, raw.data.coverageGaps);
  const exact = raw.data.records.filter(record => record.platform === 'interactive-3d');
  assert.deepEqual(compact.data.records.map(record => record.id), exact.map(record => record.id));
  if (exact.length === 0) {
    assert.equal(raw.status, 2);
    assert.ok(compact.data.coverageGaps.some(gap => gap.kind === 'platform' && gap.selected === 0));
    assert.ok(compact.bytes < 2000, 'coverage-only payload stays bounded');
  }
  assert.deepEqual(compact.data.patterns, []);
  assert.equal(compact.data.output.omittedTransferRecords, raw.data.records.length - exact.length);
});

test('compact non-spatial lookup preserves the chosen record IDs and coverage', () => {
  const args = spatial.map(value => value === 'interactive-3d' ? 'web-responsive' : value);
  const raw = run(args);
  const compact = run([...args, '--compact']);
  assert.equal(compact.status, raw.status);
  assert.deepEqual(compact.data.coverage, raw.data.coverage);
  assert.deepEqual(compact.data.coverageGaps, raw.data.coverageGaps);
  assert.deepEqual(compact.data.records.map(record => record.id), raw.data.records.map(record => record.id));
  assert.ok(compact.data.records.every(record => record.canonicalUrl && !('visualWorld' in record)));
  assert.equal(compact.data.output.omittedTransferRecords, 0);
  if (raw.data.records.length >= 8) {
    assert.ok(compact.bytes < raw.bytes / 3, 'metadata does not include full result bodies');
  }
});

test('compact spatial presentation keeps exact-platform leads without mutating selection', () => {
  const exact = { id: 'real-spatial', title: 'Real spatial source', platform: 'interactive-3d', visualWorld: 'visual notes', tags: ['visual-verified'] };
  const transfer = { id: 'flat', platform: 'web-responsive' };
  const result = {
    requested: { platform: 'interactive-3d' },
    records: [exact, transfer], patterns: [{ id: 'flat-pattern', name: 'Flat pattern' }],
    coverageGaps: [{ kind: 'platform', required: 14, selected: 1 }],
  };
  assert.equal(presentProfileQuery(result, false), result);
  const compact = presentProfileQuery(result, true);
  assert.deepEqual(compact.records.map(record => record.id), [exact.id]);
  assert.equal(compact.records[0].hasVisualRecord, true);
  assert.equal(compact.output.omittedTransferRecords, 1);
  assert.equal(compact.output.omittedPatterns, 1);
  assert.deepEqual(compact.coverageGaps, result.coverageGaps);
  assert.deepEqual(result.records, [exact, transfer]);
});

test('installed-host CLI uses the same optional projection for both routing outcomes', async () => {
  const result = {
    requested: { platform: 'interactive-3d' },
    records: [{ id: 'flat', platform: 'web-responsive' }], patterns: [],
    coverageGaps: [{ kind: 'platform', required: 14, selected: 0 }],
  };
  for (const useProduction of [false, true]) {
    const outputs = [];
    const execution = await runP69BoundQuery({
      argv: [...spatial, '--compact'],
      env: {}, records: [], patterns: [],
      approvedProduction: async () => useProduction ? {
        result, routing: { authoritative_source: 'reference-graph' },
      } : null,
      probe: async () => ({ signed_off: false }),
      query: async () => ({ result }),
      stdout: { write: output => outputs.push(output) },
    });
    assert.equal(execution.exitCode, 2);
    assert.deepEqual(JSON.parse(outputs.join('')), presentProfileQuery(result, true));
    assert.equal(execution.mode, useProduction ? 'reference-graph' : 'legacy');
  }
});
