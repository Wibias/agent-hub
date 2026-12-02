import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashArtifact, validateAll, validateDecisionPacket } from '../scripts/validate-design-decision.mjs';

const read = name => JSON.parse(readFileSync(new URL('../presets/' + name, import.meta.url), 'utf8'));
const h = char => char.repeat(64);
function fixture() {
  const packet = read('design-decision-packet.example.json');
  const inventory = read('design-inventory.example.json');
  const disposition = inventory.dispositions[0];
  const shots = inventory.shots;
  inventory.dispositions = [];
  inventory.shots = [];
  packet.schemaVersion = 2;
  packet.artifactId = 'example-draw-v2';
  packet.brief = {id: 'draw-brief-v2', purpose: 'Make the formation draw clear', targetUsers: 'Players', contentModel: 'Position selection and draw result', contentIds: ['formation', 'selection', 'result'], constraints: ['Preserve draw rules and accessible controls'], successCriteria: ['Result is focal and selection remains discoverable']};
  packet.directions = [
    {id: 'A', title: 'Separate position controls', structuralModel: 'Foreground 2D pitch', primaryContent: ['formation', 'selection'], groupingModel: 'Separate control surface', interactionOrganization: 'Direct selection on a 2D field', visualWorld: 'Existing game identity', tradeoffs: ['Precise controls but competing representations']},
    {id: 'B', title: 'Board-centered interaction', structuralModel: 'Existing room board as focal object', primaryContent: ['formation', 'result'], groupingModel: 'Board and synchronized companion controls', interactionOrganization: 'Use existing board with accessible selection', visualWorld: 'Existing game identity', tradeoffs: ['Requires readable scene framing and fallback']}
  ];
  packet.workflowRoute = 'improve-existing';
  packet.profile = 'quick';
  packet.structuralEvidence = {
    riskInput: {
      visualImpact: 'VISIBLE',
      affectedScope: {status: 'COMPLETE', targets: ['draw'], evidenceRef: 'scope:v1'},
      baseline: {status: 'INSPECTED', composition: 'WEAK', evidenceRef: 'before:v1'},
      observations: [{kind: 'SEMANTIC_DUPLICATION', evidenceRef: 'scene:v1'}]
    },
    baseline: {sourceDigest: inventory.sourceDigest, evidenceHash: h('b'), evidenceRef: 'before:v1'},
    challengedPremises: ['Separate pitch duplicates the board'],
    stateMatrix: [
      {id: 'ready', surfaceId: 'draw', state: 'ready', viewport: 'desktop', outcome: 'Selection is clear'},
      {id: 'result', surfaceId: 'draw', state: 'result', viewport: 'compact', outcome: 'Result is focal'}
    ],
    inventory,
    thirdDirectionReason: 'Only two materially viable approaches after scoped review'
  };
  for (const [i, direction] of packet.directions.entries()) {
    direction.comparison = {
      axes: ['HIERARCHY', 'REPRESENTATION'],
      evidence: [{ref: 'concept:' + direction.id, sha256: h(i ? 'd' : 'c')}],
      referenceRefs: ['ref:pattern-v1'],
      stateOutcomes: [{stateId: 'ready', treatment: 'Clear selection'}, {stateId: 'result', treatment: 'Focal result'}],
      reuseDispositions: [{...disposition, choice: i ? 'AUGMENT' : 'KEEP_SEPARATE_WITH_JUSTIFICATION'}],
      shots: i ? shots : shots.map(shot => ({...shot, mode: 'STATIC', toAnchor: shot.fromAnchor, selectionReason: 'Retain the overview and use precise accessible 2D selection'}))
    };
  }
  const decision = {
    schemaVersion: 2, artifactType: 'DIRECTION_DECISION', artifactId: 'decision-v2',
    checkpointHash: hashArtifact(packet), briefHash: hashArtifact(packet.brief),
    selectedDirectionId: 'B', actorKind: 'AGENT_DELEGATE', delegationRef: 'user-message:42',
    rationale: 'Use existing board with accessible controls',
    rejectedDirections: [{directionId: 'A', reason: 'Extra foreground pitch competes for focus'}]
  };
  const preEditCheckpoint = {
    schemaVersion: 1, artifactType: 'DESIGN_PRE_EDIT_CHECKPOINT',
    checkpointHash: hashArtifact(packet), decisionHash: hashArtifact(decision),
    baselineHash: hashArtifact(packet.structuralEvidence.baseline),
    sourceDigest: inventory.sourceDigest, authorityRef: decision.delegationRef,
    captureRef: 'runner-record:123'
  };
  return {packet, decision, preEditCheckpoint, requireStructural: true};
}
function refresh(f) {
  f.decision.checkpointHash = hashArtifact(f.packet);
  f.decision.briefHash = hashArtifact(f.packet.brief);
  f.preEditCheckpoint.checkpointHash = hashArtifact(f.packet);
  f.preEditCheckpoint.decisionHash = hashArtifact(f.decision);
  f.preEditCheckpoint.baselineHash = hashArtifact(f.packet.structuralEvidence.baseline);
  return f;
}
const errors = f => validateAll(f).errors.join('; ');

test('v2 quick structural packet binds risk, inventory, state coverage and decision, not actual approval', () => {
  const f = fixture();
  const r = validateAll(f);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.structuralIdentity, 'MATCHED');
  assert.equal(r.preEditAuthority, 'UNVERIFIED');
  assert.equal(r.riskLevel, 'HIGH');
  assert.equal(r.reviewRequired, true);
});

test('legacy v1 remains readable but cannot meet a required structural contract', () => {
  const packet = read('design-decision-packet.example.json');
  assert.equal(validateAll({packet}).ok, true);
  assert.equal(validateAll({packet, requireStructural: true}).ok, false);
});

test('missing baseline, unknown affected scope and source mismatch cannot qualify', () => {
  for (const mutate of [
    f => { delete f.packet.structuralEvidence.baseline; },
    f => { f.packet.structuralEvidence.riskInput.affectedScope.status = 'UNKNOWN'; },
    f => { f.packet.structuralEvidence.inventory.sourceDigest = h('e'); },
    f => { f.packet.structuralEvidence.riskInput.baseline.evidenceRef = 'after:v2'; }
  ]) {
    const f = fixture(); mutate(f);
    assert.ok(validateDecisionPacket(f.packet).errors.length);
  }
});

test('every concept must resolve known reuse matches and cover all required states', () => {
  const f = fixture();
  f.packet.directions[1].comparison.reuseDispositions = [];
  assert.match(errors(refresh(f)), /MISSING_DISPOSITION/);
  const g = fixture();
  g.packet.directions[0].comparison.stateOutcomes.pop();
  assert.match(errors(refresh(g)), /missing state outcome/);
});

test('duplicate concepts or representative evidence do not pass through renaming or styling', () => {
  const f = fixture();
  const a = f.packet.directions[0], b = f.packet.directions[1];
  for (const field of ['structuralModel', 'primaryContent', 'groupingModel', 'interactionOrganization']) b[field] = structuredClone(a[field]);
  assert.match(errors(refresh(f)), /duplicate structural identity/);
  const g = fixture();
  g.packet.directions[1].comparison.evidence = structuredClone(g.packet.directions[0].comparison.evidence);
  assert.match(errors(refresh(g)), /reused concept evidence/);
});

test('high risk requires representative comparison evidence and reason if only two candidates', () => {
  const f = fixture();
  delete f.packet.structuralEvidence.thirdDirectionReason;
  assert.match(errors(refresh(f)), /thirdDirectionReason/);
  const g = fixture();
  g.packet.directions[0].comparison.evidence = [];
  assert.match(errors(refresh(g)), /evidence/);
});

test('mutations invalidate approval even if only baseline, inventory or state requirements change', () => {
  for (const mutate of [
    f => { f.packet.structuralEvidence.baseline.evidenceHash = h('e'); },
    f => { f.packet.structuralEvidence.stateMatrix[0].outcome = 'Changed expectation'; },
    f => { f.packet.structuralEvidence.inventory.items[1].capabilities = ['different']; }
  ]) {
    const f = fixture(); mutate(f);
    assert.equal(validateAll(f).ok, false);
  }
});

test('missing separate checkpoint, missing selection and rejection cannot qualify structural identity', () => {
  for (const mutate of [
    f => { delete f.preEditCheckpoint; },
    f => { delete f.decision; },
    f => { f.decision.selectedDirectionId = 'REJECT_BOTH'; refresh(f); },
    f => { f.preEditCheckpoint.decisionHash = h('f'); },
    f => { f.preEditCheckpoint.sourceDigest = h('f'); }
  ]) {
    const f = fixture(); mutate(f);
    assert.equal(validateAll(f).ok, false);
  }
});

test('deep human lock and decision provenance remain intact', () => {
  const f = fixture();
  f.packet.workflowRoute = 'redesign-existing'; f.packet.profile = 'deep';
  f.packet.structuralEvidence.riskInput.observations.push({kind: 'STRUCTURAL_REDESIGN', evidenceRef: 'scope:v1'});
  assert.match(errors(refresh(f)), /requires HUMAN_OWNER/);
  const g = fixture();
  g.decision.ownerResponseRef = 'fake-user:42';
  assert.match(errors(refresh(g)), /not human approval/);
});

test('cannot claim structural identity with downgraded risk or forged checkpoint status', () => {
  const f = fixture();
  f.packet.structuralEvidence.riskInput.baseline.composition = 'SOUND';
  f.packet.structuralEvidence.riskInput.observations = [{kind: 'ISOLATED_MECHANICAL', evidenceRef: 'scope:v1'}];
  assert.match(errors(refresh(f)), /MEDIUM or HIGH/);
  const g = fixture();
  g.preEditCheckpoint.trusted = true;
  assert.match(errors(g), /unexpected trusted/);
});

test('selected direction needs its own rationale and every rejected candidate disposition', () => {
  const f = fixture();
  f.decision.rejectedDirections = [];
  assert.match(errors(refresh(f)), /missing rejected direction/);
  const g = fixture();
  g.decision.rejectedDirections[0].directionId = 'B';
  assert.match(errors(refresh(g)), /invalid rejected direction/);
});

import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

test('compact v2 implementation binds exact selected decision, not packet alone', () => {
  const f = fixture();
  const hash = hashArtifact(f.decision);
  f.implementationBinding = {schemaVersion: 1, artifactType: 'DESIGN_IMPLEMENTATION_BINDING', approvedArtifactHash: hash, implementedAgainstArtifactHash: hash, proofRef: 'proof:v1'};
  assert.equal(validateAll(f).ok, true);
  f.implementationBinding.implementedAgainstArtifactHash = hashArtifact(f.packet);
  assert.match(errors(f), /does not match the currently approved artifact/);
});

test('same baseline and decisions cannot hide a missing required affected surface', () => {
  const f = fixture();
  f.packet.structuralEvidence.riskInput.affectedScope.targets.push('shared-toolbar');
  assert.match(errors(refresh(f)), /missing affected surface shared-toolbar/);
});

test('draft can calculate hashes but is not a selected checkpoint', () => {
  const {packet} = fixture();
  const r = validateAll({packet});
  assert.equal(r.ok, true);
  assert.equal(r.structuralIdentity, 'DRAFT');
  assert.equal(r.preEditAuthority, 'UNVERIFIED');
  assert.equal(validateAll({packet, requireStructural: true}).ok, false);
});

test('CLI separates legacy identity and required v2 identity; no authenticated authority claim', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dwa-structural-'));
  try {
    const cli = fileURLToPath(new URL('../scripts/validate-design-decision.mjs', import.meta.url));
    const f = fixture();
    for (const [name, data] of Object.entries({packet: f.packet, decision: f.decision, checkpoint: f.preEditCheckpoint, legacy: read('design-decision-packet.example.json')})) {
      writeFileSync(join(dir, name + '.json'), JSON.stringify(data));
    }
    const args = ['--packet', join(dir, 'packet.json'), '--decision', join(dir, 'decision.json'), '--pre-edit-checkpoint', join(dir, 'checkpoint.json'), '--require-structural', '--json'];
    const valid = spawnSync(process.execPath, [cli, ...args], {encoding: 'utf8'});
    assert.equal(valid.status, 0, valid.stderr + valid.stdout);
    assert.equal(JSON.parse(valid.stdout).preEditAuthority, 'UNVERIFIED');
    const invalid = spawnSync(process.execPath, [cli, '--packet', join(dir, 'legacy.json'), '--require-structural', '--json'], {encoding: 'utf8'});
    assert.equal(invalid.status, 1, invalid.stderr + invalid.stdout);
    assert.equal(JSON.parse(invalid.stdout).structuralIdentity, 'INVALID');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('risk observations cannot be silently misspelled or claim a trusted flag', () => {
  const f = fixture();
  f.packet.structuralEvidence.riskInput.trusted = true;
  assert.match(errors(refresh(f)), /unexpected trusted/);
});

test('declared asset changes must include the asset domain', () => {
  const f = fixture();
  f.packet.structuralEvidence.riskInput.observations.push({kind: 'ASSET_PRESENTATION', evidenceRef: 'asset:v1'});
  assert.match(errors(refresh(f)), /asset change requires asset inventory/);
});

test('spatial change cannot use an unrelated UI-only inventory', () => {
  const f = fixture();
  f.packet.structuralEvidence.riskInput.observations = [{kind: 'SCENE_CHANGE', evidenceRef: 'scene:v1'}];
  const inventory = f.packet.structuralEvidence.inventory;
  inventory.requests = [{id: 'button', semanticRoles: ['primary-action'], domains: ['ui'], camera: false}];
  for (const d of f.packet.directions) { d.comparison.reuseDispositions = []; d.comparison.shots = []; }
  assert.match(errors(refresh(f)), /spatial change requires spatial inventory/);
});

test('synthetic structural preset stays valid and explicitly unverified', () => {
  const result = validateAll(read('structural-design-decision.example.json'));
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.structuralIdentity, 'MATCHED');
  assert.equal(result.preEditAuthority, 'UNVERIFIED');
});

test('structural spatial requests cannot omit their scene-purpose scan',()=>{
 const f=fixture();
 delete f.packet.structuralEvidence.inventory.requests[0].sceneUse;
 assert.match(errors(refresh(f)),/scene affordance scan required/);
});
test('all-overlay concepts cannot satisfy a known viable scene opportunity',()=>{
 const f=fixture();
 for(const d of f.packet.directions)d.comparison.reuseDispositions[0].choice='KEEP_SEPARATE_WITH_JUSTIFICATION';
 assert.match(errors(refresh(f)),/scene-native alternative required/);
});
test('a justified separate solution may still win after comparison with a scene-native candidate',()=>{
 const f=fixture();
 f.decision.selectedDirectionId='A';
 f.decision.rationale='Separate controls serve precise compact selection after testing board interaction.';
 f.decision.rejectedDirections=[{directionId:'B',reason:'Board representation did not serve compact input density.'}];
 assert.equal(validateAll(refresh(f)).ok,true,errors(f));
});

test('declared scene cannot be hidden behind UI-only overlay inventory',()=>{
 const f=fixture();
 f.packet.structuralEvidence.riskInput.observations=[{kind:'NEW_OVERLAY',evidenceRef:'scope:v1'}];
 const inventory=f.packet.structuralEvidence.inventory;
 inventory.requests=[{id:'result',semanticRoles:['draw-result'],domains:['ui'],camera:false}];
 for(const d of f.packet.directions){d.comparison.reuseDispositions=[];d.comparison.shots=[];}
 assert.match(errors(refresh(f)),/scene affordance scan required for affected scene/);
});
