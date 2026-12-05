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

function sceneFixture() {
  const data = base();
  data.requests[0].sceneUse = {sceneId:'room', purposes:['REVEAL'], evidenceRef:ref};
  data.requests[0].semanticRoles = ['draw-result'];
  const affordance = (status, reason) => [{purpose:'REVEAL',status,reason,evidenceRef:ref}];
  for (const entry of data.items.filter(x=>x.sceneId==='room')) entry.affordances = affordance('UNSUITABLE','This object does not support the result reveal.');
  data.items.push(item('curtain','OCCLUDER',['curtain'],{sceneId:'room',affordances:affordance('ADAPTABLE','Existing curtain can be extended to reveal the focal result.')}));
  data.items.push(item('door','SCENE_OBJECT',['door'],{sceneId:'room',affordances:affordance('READY','Existing animated door can reveal the result area.')}));
  return data;
}
const sceneDecision=(itemId,choice)=>({requestId:'pitch',itemId,choice,reason:'Compare task fit, readability and interaction against existing space.',evidenceRef:ref});
test('proposed camera anchors belong to a concept in its scoped scene, not to the observed inventory',()=>{
  const data=sceneFixture();
  data.requests[0].camera=true;
  data.dispositions=['curtain','door'].map(id=>sceneDecision(id,'KEEP_SEPARATE_WITH_JUSTIFICATION'));
  data.shots=[{...shot(),fromAnchor:'proposed:wide',toAnchor:'proposed:reveal',mode:'CUT'}];
  assert.throws(()=>evaluateDesignInventory(data,hash),/Shot anchor does not resolve/);
  assert.equal(evaluateDesignInventory(data,hash,{allowConceptAnchors:true}).status,'EVALUATED');
  data.shots[0].toAnchor='proposed:';
  assert.throws(()=>evaluateDesignInventory(data,hash,{allowConceptAnchors:true}),/Shot anchor does not resolve/);
  data.shots[0].toAnchor='proposed:reveal';
  data.items.push(item('other-room','SCENE',['other-room']));
  data.shots[0].sceneId='other-room';
  assert.throws(()=>evaluateDesignInventory(data,hash,{allowConceptAnchors:true}),/Shot anchor does not resolve/);
});
test('cross-role scene affordances cannot be ignored even without semantic aliases',()=>{
  const data=sceneFixture();
  const r=evaluateDesignInventory(data,hash);
  assert.ok(r.blockers.includes('MISSING_DISPOSITION:pitch:curtain'));
  assert.ok(r.blockers.includes('MISSING_DISPOSITION:pitch:door'));
  assert.deepEqual(r.sceneOpportunities,[{requestId:'pitch',itemId:'curtain',purposes:['REVEAL']},{requestId:'pitch',itemId:'door',purposes:['REVEAL']}]);
});
test('affordance review must include existing same-scene items and must not invent capability',()=>{
  const data=sceneFixture();
  delete data.items.find(x=>x.id==='curtain').affordances;
  assert.ok(evaluateDesignInventory(data,hash).blockers.includes('MISSING_SCENE_AFFORDANCE:pitch:curtain:REVEAL'));
  const unknown=sceneFixture();
  unknown.items.find(x=>x.id==='curtain').affordances[0].status='UNKNOWN';
  assert.ok(evaluateDesignInventory(unknown,hash).blockers.includes('UNKNOWN_SCENE_AFFORDANCE:pitch:curtain:REVEAL'));
});
test('adaptable objects require augmentation and justified conventional alternatives remain valid',()=>{
  const data=sceneFixture();
  data.dispositions=[sceneDecision('curtain','REUSE'),sceneDecision('door','KEEP_SEPARATE_WITH_JUSTIFICATION')];
  assert.ok(evaluateDesignInventory(data,hash).blockers.includes('SCENE_AUGMENTATION_REQUIRED:pitch:curtain'));
  data.dispositions[0].choice='AUGMENT';
  assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
  data.dispositions[0].choice='KEEP_SEPARATE_WITH_JUSTIFICATION';
  assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
  data.dispositions[0].choice='NOT_APPLICABLE';
  assert.ok(evaluateDesignInventory(data,hash).blockers.includes('SCENE_OPPORTUNITY_UNJUSTIFIED:pitch:curtain'));
});
test('scene purpose must refer to a real declared scene and a scoped spatial domain',()=>{
  for(const mutate of [d=>{d.requests[0].sceneUse.sceneId='missing'},d=>{d.requests[0].sceneUse.purposes=['invented']},d=>{d.requests[0].domains=['ui']}]) {
    const data=sceneFixture();mutate(data);assert.throws(()=>evaluateDesignInventory(data,hash));
  }
});
test('no suitable existing affordance is a valid outcome when the scoped inventory is inspected',()=>{
  const data=sceneFixture();
  for(const entry of data.items.filter(x=>x.sceneId==='room'))entry.affordances[0].status='UNSUITABLE';
  assert.ok(evaluateDesignInventory(data,hash).blockers.includes('MISSING_ASSET_GAP_DECISION:pitch:REVEAL'));
  data.requests[0].sceneUse.assetGaps = [{purpose:'REVEAL',decision:'NO_NEW_ASSET',reason:'The conventional result remains clearer and needs no geometry.',evidenceRef:ref,alternatives:[]}];
  assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
});

test('unrelated rooms are not required to provide the current room affordances',()=>{
 const data=sceneFixture();
 data.items.push(item('other','SCENE',['other-room']),item('other-door','SCENE_OBJECT',['door'],{sceneId:'other'}));
 data.dispositions=[sceneDecision('curtain','AUGMENT'),sceneDecision('door','KEEP_SEPARATE_WITH_JUSTIFICATION')];
 assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
});
test('unsupported direct match cannot claim reuse through its semantic name',()=>{
 const data=sceneFixture();
 data.requests[0].semanticRoles=['formation-board'];
 data.dispositions=[sceneDecision('board','REUSE'),sceneDecision('curtain','AUGMENT'),sceneDecision('door','KEEP_SEPARATE_WITH_JUSTIFICATION')];
 assert.ok(evaluateDesignInventory(data,hash).blockers.includes('SCENE_CAPABILITY_UNSUPPORTED:pitch:board'));
});
test('every requested purpose must be assessed, not only the easiest one',()=>{
 const data=sceneFixture();
 data.requests[0].sceneUse.purposes.push('FRAMING');
 assert.ok(evaluateDesignInventory(data,hash).blockers.includes('MISSING_SCENE_AFFORDANCE:pitch:door:FRAMING'));
});

function noSceneAsset() {
 const data=sceneFixture();
 for(const entry of data.items.filter(x=>x.sceneId==='room'))entry.affordances[0].status='UNSUITABLE';
 return data;
}
const gapOption = (kind,status='VIABLE')=>({kind,status,reason:'Scoped candidate comparison with actual project evidence.',evidenceRef:ref});
test('a grounded asset option does not require inventing both a sourced and an authored candidate',()=>{
 const data=noSceneAsset();
 const gap={purpose:'REVEAL',decision:'COMPARE_ASSETS',reason:'A movable reveal serves the result.',evidenceRef:ref,alternatives:[gapOption('AUTHORED')]};
 data.requests[0].sceneUse.assetGaps=[gap];
 assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
 gap.alternatives=[gapOption('EXTERNAL')];
 assert.equal(evaluateDesignInventory(data,hash).status,'EVALUATED');
 gap.alternatives[0].status='REJECTED';
 assert.throws(()=>evaluateDesignInventory(data,hash),/viable option/);
 gap.alternatives=[gapOption('AUTHORED')];
 delete gap.alternatives[0].evidenceRef;
 assert.throws(()=>evaluateDesignInventory(data,hash),/Invalid or duplicate asset gap alternative/);
});
test('unknown or already viable scene opportunity cannot be claimed as an asset gap',()=>{
 for(const data of [sceneFixture(),noSceneAsset()]){
  data.requests[0].sceneUse.assetGaps=[{purpose:'REVEAL',decision:'NO_NEW_ASSET',reason:'Keep a conventional view.',evidenceRef:ref,alternatives:[]}];
  data.coverage.spatial=coverage('UNKNOWN');
  assert.ok(evaluateDesignInventory(data,hash).blockers.includes('ASSET_GAP_NOT_ESTABLISHED:pitch:REVEAL'));
 }
 const viable=sceneFixture();
 viable.requests[0].sceneUse.assetGaps=[{purpose:'REVEAL',decision:'NO_NEW_ASSET',reason:'Separate.',evidenceRef:ref,alternatives:[]}];
 assert.ok(evaluateDesignInventory(viable,hash).blockers.includes('ASSET_GAP_NOT_ESTABLISHED:pitch:REVEAL'));
});
