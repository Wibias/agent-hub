import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDesignInventory } from '../scripts/design-inventory.mjs';

const hash = 'a'.repeat(64);
const ref = 'evidence/inspection.json';
const coverage = (status = 'COMPLETE') => ({status, evidenceRef: ref, searchRoots: ['src'], renderStatus: 'OBSERVED', renderEvidenceRef: 'evidence/before.png', limitations: status === 'COMPLETE' ? [] : ['Scene source unavailable']});
const item = (id, kind, semanticRoles, extra = {}) => ({id, kind, semanticRoles, sourceRef: 'src/' + id, evidenceRef: ref, ...extra});
const base = () => ({
  schemaVersion: 1,
  sourceDigest: hash,
  coverage: {ui: coverage(), assets: coverage(), spatial: coverage()},
  aliases: [{role: 'football-pitch', aliases: ['formation-board']}],
  items: [
    item('board', 'SCENE_OBJECT', ['formation-board'], {sceneId: 'room'}),
    item('room', 'SCENE', ['game-room']),
    item('overview', 'CAMERA_ANCHOR', ['overview'], {sceneId: 'room'}),
    item('close', 'CAMERA_ANCHOR', ['board-close'], {sceneId: 'room'}),
    item('button', 'COMPONENT', ['primary-action'])
  ],
  requests: [{id: 'pitch', semanticRoles: ['football-pitch'], domains: ['ui', 'assets', 'spatial'], camera: false}],
  dispositions: [],
  shots: []
});
const disposition = (choice = 'AUGMENT') => ({requestId: 'pitch', itemId: 'board', choice, reason: 'Existing board supports the task with accessible companion controls.', evidenceRef: ref});
const shot = () => ({
  requestId: 'pitch', sceneId: 'room', fromAnchor: 'overview', toAnchor: 'close',
  mode: 'MOVE', purpose: 'Connect position selection to existing board',
  staticAlternative: 'Direct cut to board', selectionReason: 'Movement explains scene relationship',
  continuity: 'Preserve orientation', trigger: 'Participant selection', userInitiated: true,
  focalSubject: 'board', framing: 'Front close', visibility: 'Keep labels unobscured',
  timing: 'Use scene timing token', interruption: 'Skip and retarget',
  repeatedUse: 'Skip on repeated selection', responsive: 'Compact view',
  reducedMotion: 'Instant cut', accessibleEquivalent: 'HTML position controls',
  fallback: '2D position controls', performanceBudget: 'Project frame budget',
  evidenceRef: ref
});

test('tactics board alias match cannot be ignored when a new pitch is proposed', () => {
  const result = evaluateDesignInventory(base(), hash);
  assert.equal(result.status, 'BLOCKED');
  assert.deepEqual(result.matches.map(m => [m.requestId, m.itemId, m.roles]), [['pitch', 'board', ['football-pitch']]]);
  assert.ok(result.blockers.includes('MISSING_DISPOSITION:pitch:board'));
});

test('reuse, augmentation and justified separate UI are eligible without mandating 3D', () => {
  for (const choice of ['REUSE', 'AUGMENT', 'KEEP_SEPARATE_WITH_JUSTIFICATION', 'NOT_APPLICABLE']) {
    const data = base();
    data.dispositions = [disposition(choice)];
    assert.equal(evaluateDesignInventory(data, hash).status, 'EVALUATED', choice);
  }
});

test('unknown inventory cannot claim no matches even if the matching item is absent', () => {
  const data = base();
  data.items = data.items.filter(x => x.id !== 'board');
  data.coverage.spatial = coverage('UNKNOWN');
  const result = evaluateDesignInventory(data, hash);
  assert.equal(result.status, 'BLOCKED');
  assert.ok(result.blockers.includes('INCOMPLETE_INVENTORY:pitch:spatial'));
});

test('ordinary UI reuse works without invented scene data', () => {
  const data = base();
  delete data.coverage.spatial;
  data.items = [item('button', 'COMPONENT', ['primary-action'])];
  data.requests = [{id: 'action', semanticRoles: ['primary-action'], domains: ['ui'], camera: false}];
  data.dispositions = [{requestId: 'action', itemId: 'button', choice: 'REUSE', reason: 'Existing primary control fits', evidenceRef: ref}];
  const result = evaluateDesignInventory(data, hash);
  assert.equal(result.status, 'EVALUATED');
  assert.equal(result.matches[0].itemId, 'button');
});

test('unclassified assets remain unresolved even with nominally complete inventory', () => {
  const data = base();
  data.items.push(item('unknown', 'ASSET', []));
  data.dispositions = [disposition()];
  assert.ok(evaluateDesignInventory(data, hash).blockers.includes('UNCLASSIFIED_ITEM:pitch:unknown'));
});

test('conflicting aliases, unknown objects, duplicated dispositions and missing rationale are invalid', () => {
  for (const mutate of [
    d => d.aliases.push({role: 'another-pitch', aliases: ['formation-board']}),
    d => d.dispositions.push({...disposition(), itemId: 'absent'}),
    d => d.dispositions.push(disposition(), disposition()),
    d => d.dispositions.push({...disposition(), reason: ''}),
    d => d.items.push({...d.items[0]}),
    d => d.requests.push({...d.requests[0]})
  ]) {
    const data = base(); mutate(data);
    assert.throws(() => evaluateDesignInventory(data, hash));
  }
});

test('source mismatch cannot qualify an otherwise complete inventory', () => {
  const data = base();
  data.dispositions = [disposition()];
  assert.ok(evaluateDesignInventory(data, 'b'.repeat(64)).blockers.includes('SOURCE_DIGEST_MISMATCH'));
});

test('camera request requires a shot with static alternative and accessible equivalent', () => {
  const data = base();
  data.dispositions = [disposition()];
  data.requests[0].camera = true;
  assert.ok(evaluateDesignInventory(data, hash).blockers.includes('MISSING_SHOT:pitch'));
  data.shots = [shot()];
  assert.equal(evaluateDesignInventory(data, hash).status, 'EVALUATED');
  for (const field of ['purpose','staticAlternative','selectionReason','visibility','interruption','responsive','reducedMotion','accessibleEquivalent','fallback','performanceBudget']) {
    const bad = base(); bad.dispositions = [disposition()]; bad.requests[0].camera = true;
    bad.shots = [{...shot(), [field]: ''}];
    assert.throws(() => evaluateDesignInventory(bad, hash), field);
  }
});

test('static cut is legitimate and shot anchors must resolve to the same scene', () => {
  const data = base();
  data.dispositions = [disposition()];
  data.requests[0].camera = true;
  data.shots = [{...shot(), mode: 'CUT'}];
  assert.equal(evaluateDesignInventory(data, hash).status, 'EVALUATED');
  data.shots[0].toAnchor = 'missing';
  assert.throws(() => evaluateDesignInventory(data, hash));
});

test('request cannot narrow away known relevant matches by domain', () => {
  const data = base();
  data.requests[0].domains = ['ui'];
  const result = evaluateDesignInventory(data, hash);
  assert.ok(result.blockers.includes('MISSING_DISPOSITION:pitch:board'));
});

test('malformed schemas and vacuous request lists are rejected', () => {
  for (const data of [null, {}, {...base(), requests: []}, {...base(), sourceDigest: 'not-a-digest'}]) {
    assert.throws(() => evaluateDesignInventory(data, hash));
  }
});

import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('render unavailability blocks even when source coverage is complete', () => {
  const data = base();
  data.dispositions = [disposition()];
  data.coverage.spatial.renderStatus = 'UNAVAILABLE';
  data.coverage.spatial.renderEvidenceRef = 'evidence/blocker.txt';
  assert.ok(evaluateDesignInventory(data, hash).blockers.includes('INVENTORY_RENDER_UNVERIFIED:pitch:spatial'));
});

test('unclassified known items cannot hide behind narrower request domain', () => {
  const data = base();
  data.items.push(item('unknown', 'ASSET', []));
  data.requests[0].domains = ['ui'];
  data.dispositions = [disposition()];
  assert.ok(evaluateDesignInventory(data, hash).blockers.includes('UNCLASSIFIED_ITEM:pitch:unknown'));
  data.dispositions.push({requestId: 'pitch', itemId: 'unknown', choice: 'NOT_APPLICABLE', reason: 'Reviewed as unrelated to formation', evidenceRef: ref});
  assert.equal(evaluateDesignInventory(data, hash).status, 'EVALUATED');
});

test('known match with no coverage cannot be approved by a disposition alone', () => {
  const data = base(); data.dispositions = [disposition()];
  data.requests[0].domains = ['ui']; delete data.coverage.spatial;
  assert.ok(evaluateDesignInventory(data, hash).blockers.includes('INCOMPLETE_INVENTORY:pitch:spatial'));
});

test('example is structurally valid but not real evidence', () => {
  const fixture = JSON.parse(readFileSync(new URL('../presets/design-inventory.example.json', import.meta.url), 'utf8'));
  assert.equal(evaluateDesignInventory(fixture, hash).status, 'EVALUATED');
});

test('CLI reports distinct classified, blocked and invalid exit codes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dwa-design-inventory-'));
  try {
    const path = join(dir, 'inventory.json');
    const cli = fileURLToPath(new URL('../scripts/design-inventory.mjs', import.meta.url));
    const valid = base(); valid.dispositions = [disposition()];
    for (const [data, exit] of [[valid, 0], [base(), 1], [{}, 2]]) {
      writeFileSync(path, JSON.stringify(data));
      const result = spawnSync(process.execPath, [cli, '--input', path, '--expected-source-digest', hash], {encoding: 'utf8'});
      assert.equal(result.status, exit, result.stderr);
      if (exit !== 2) assert.equal(JSON.parse(result.stdout).status, exit ? 'BLOCKED' : 'EVALUATED');
    }
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('closed schema refuses misspelled fields and omitted camera intent', () => {
  for (const mutate of [
    d => { delete d.requests[0].camera; },
    d => { d.requests[0].cameraMovement = true; },
    d => { d.coverage.spatial.renderStats = 'OBSERVED'; },
    d => { d.items[0].scene = 'wrong'; }
  ]) {
    const data = base(); mutate(data);
    assert.throws(() => evaluateDesignInventory(data, hash));
  }
});

test('cross-scene anchors, foreign focal subjects and vacuous movement are rejected', () => {
  const valid = base(); valid.dispositions = [disposition()];
  valid.requests[0].camera = true;
  valid.items.push(item('other-room', 'SCENE', ['other-room']), item('other-anchor', 'CAMERA_ANCHOR', ['other-anchor'], {sceneId: 'other-room'}));
  for (const replacement of [
    {toAnchor: 'other-anchor'}, {focalSubject: 'button'}, {toAnchor: 'overview'}, {mode: 'STATIC'}
  ]) {
    valid.shots = [{...shot(), ...replacement}];
    assert.throws(() => evaluateDesignInventory(valid, hash));
  }
  valid.shots = [{...shot(), mode: 'STATIC', toAnchor: 'overview'}];
  assert.equal(evaluateDesignInventory(valid, hash).status, 'EVALUATED');
});
