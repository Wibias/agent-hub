import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDesignRisk } from '../scripts/classify-design-risk.mjs';

const observation = kind => ({kind, evidenceRef: 'baseline/' + kind});
const input = (overrides = {}) => ({
  visualImpact: 'VISIBLE',
  affectedScope: {status: 'COMPLETE', targets: ['settings/toolbar'], evidenceRef: 'impact.json'},
  baseline: {status: 'INSPECTED', composition: 'SOUND', evidenceRef: 'before.png'},
  observations: [observation('ISOLATED_MECHANICAL')],
  ...overrides
});

test('E132: isolated mechanical repair with inspected sound composition stays LOW', () => {
  const result = classifyDesignRisk(input());
  assert.equal(result.level, 'LOW');
  assert.equal(result.status, 'CLASSIFIED');
  assert.equal(result.requirements.conceptComparison, false);
});

test('E226: one more matching element in an existing row stays LOW and never lowers a higher risk', () => {
  const matching = observation('MATCHING_ADDITION');
  const result = classifyDesignRisk(input({observations: [matching]}));
  assert.equal(result.level, 'LOW');
  assert.equal(result.status, 'CLASSIFIED');
  assert.equal(classifyDesignRisk(input({observations: [matching, observation('CONTROL_GRAMMAR')]})).level, 'MEDIUM');
  assert.equal(classifyDesignRisk(input({observations: [matching, observation('NEW_SURFACE')]})).level, 'HIGH');
  assert.equal(classifyDesignRisk(input({
    observations: [matching], baseline: {status: 'INSPECTED', composition: 'WEAK', evidenceRef: 'before.png'}
  })).level, 'HIGH');
});

test('R14: geometry passing cannot downgrade weak composition or recurring structural complaint', () => {
  for (const profile of ['quick', 'standard', 'deep']) {
    const result = classifyDesignRisk(input({
      profile,
      baseline: {status: 'INSPECTED', composition: 'WEAK', evidenceRef: 'before.png'},
      observations: [observation('ISOLATED_MECHANICAL'), observation('RESULT_REVEAL'), observation('REPEATED_STRUCTURAL_COMPLAINT')]
    }));
    assert.equal(result.level, 'HIGH');
    assert.equal(result.requirements.conceptComparison, true);
    assert.ok(result.triggers.includes('WEAK_COMPOSITION'));
  }
});

test('new overlays, scene, camera, duplication, primary interaction and broad shared impact are HIGH', () => {
  for (const kind of ['NEW_SURFACE', 'NEW_OVERLAY', 'PRIMARY_INTERACTION', 'SCENE_CHANGE', 'CAMERA_MOVEMENT', 'SEMANTIC_DUPLICATION', 'MAJOR_SHARED_IMPACT']) {
    assert.equal(classifyDesignRisk(input({observations: [observation(kind)]})).level, 'HIGH', kind);
  }
});

test('meaningful control, asset, composition, interaction and motion changes are MEDIUM', () => {
  for (const kind of ['CONTROL_GRAMMAR', 'ASSET_PRESENTATION', 'COMPOSITION_CHANGE', 'INTERACTION_CHANGE', 'MOTION_CHANGE']) {
    const result = classifyDesignRisk(input({observations: [observation(kind)]}));
    assert.equal(result.level, 'MEDIUM', kind);
    assert.equal(result.requirements.conceptComparison, true);
  }
});

test('unknown scope or missing baseline cannot yield low risk', () => {
  for (const overrides of [
    {visualImpact: 'UNKNOWN'},
    {affectedScope: {status: 'UNKNOWN', targets: [], evidenceRef: 'scope.json'}},
    {baseline: {status: 'UNKNOWN', composition: 'UNKNOWN'}},
    {observations: []},
    {baseline: {status: 'INSPECTED', composition: 'UNKNOWN', evidenceRef: 'before.png'}}
  ]) {
    const result = classifyDesignRisk(input(overrides));
    assert.equal(result.level, 'HIGH');
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.requirements.conceptComparison, true);
  }
});

test('NONE requires evidence of no visible impact and cannot coexist with visual observations', () => {
  const none = {visualImpact: 'NONE', affectedScope: {status: 'COMPLETE', targets: [], evidenceRef: 'diff-impact.json'}, observations: []};
  assert.equal(classifyDesignRisk(none).level, 'NONE');
  assert.equal(classifyDesignRisk({...none, observations: [observation('CAMERA_MOVEMENT')]}).status, 'BLOCKED');
  assert.equal(classifyDesignRisk({...none, affectedScope: {status: 'COMPLETE', targets: []}}).status, 'BLOCKED');
});

test('new surface records explicit absence of incumbent rather than inventing baseline', () => {
  const result = classifyDesignRisk(input({observations: [observation('NEW_SURFACE')], baseline: {status: 'NOT_EXISTING', composition: 'UNKNOWN', evidenceRef: 'adjacent-before.png'}}));
  assert.equal(result.level, 'HIGH');
  assert.equal(result.status, 'CLASSIFIED');
});

test('malformed or unsupported evidence inputs are rejected', () => {
  for (const bad of [null, {}, input({observations: [{kind: 'CAMERA_MOVEMENT'}]}), input({observations: [observation('TYPO')]})]) {
    assert.throws(() => classifyDesignRisk(bad));
  }
});

import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('CLI distinguishes classified, blocked, and malformed input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dwa-design-risk-'));
  try {
    const path = join(dir, 'risk.json');
    const cli = fileURLToPath(new URL('../scripts/classify-design-risk.mjs', import.meta.url));
    for (const [value, exit] of [[input(), 0], [input({visualImpact: 'UNKNOWN'}), 1], [{}, 2]]) {
      writeFileSync(path, JSON.stringify(value));
      const result = spawnSync(process.execPath, [cli, '--input', path], {encoding: 'utf8'});
      assert.equal(result.status, exit, result.stderr);
      if (exit !== 2) assert.equal(JSON.parse(result.stdout).status, exit ? 'BLOCKED' : 'CLASSIFIED');
    }
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
