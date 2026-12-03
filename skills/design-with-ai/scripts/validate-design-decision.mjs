#!/usr/bin/env node
// Read-only, dependency-free identity checks for DWA design packets.
// Mechanical validity is not evidence of genuine human approval or design quality.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyDesignRisk } from './classify-design-risk.mjs';
import { evaluateDesignInventory } from './design-inventory.mjs';
import { needsRenderedConcepts, validateConceptCoverage, verifyConceptFiles, validateConceptReview, validateSceneScanCoverage, checkStructuralScope } from './concept-exploration.mjs';
import {validateConsistencyRef} from './concept-state-consistency.mjs';
import { validateSceneContexts } from './scene-concept-contract.mjs';
import { snapshotProjectSource, snapshotRootedSource } from './project-source-snapshot.mjs';

export function canonicalStringify(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']';
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
  }
  throw new TypeError('Unsupported value in decision packet; use plain JSON only');
}

export function hashArtifact(value) {
  return createHash('sha256').update(canonicalStringify(value), 'utf8').digest('hex');
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function keys(value, required, optional, label, errors) {
  if (!object(value)) {
    errors.push(label + ': expected object');
    return false;
  }
  for (const key of required) if (!Object.hasOwn(value, key)) errors.push(label + ': missing ' + key);
  for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) errors.push(label + ': unexpected ' + key);
  return true;
}

function str(value, label, errors) {
  if (typeof value !== 'string' || !value.trim()) errors.push(label + ': expected nonempty string');
}

function list(value, label, errors, allowEmpty = true) {
  if (!Array.isArray(value)) {
    errors.push(label + ': expected string array');
    return [];
  }
  if (!allowEmpty && value.length === 0) errors.push(label + ': cannot be empty');
  const seen = new Set();
  for (const item of value) {
    str(item, label + ' item', errors);
    if (typeof item === 'string') {
      if (seen.has(item)) errors.push(label + ': duplicate ' + item);
      seen.add(item);
    }
  }
  return value;
}

function specificRef(ref, label, errors) {
  str(ref, label, errors);
  if (typeof ref === 'string' && /(^|[:/#@])latest($|[:/#@])/i.test(ref)) errors.push(label + ': unversioned latest ref');
}

function validHash(value, label, errors) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) errors.push(label + ': expected lowercase SHA-256 hex');
}


// Version 2 uses the same canonical decision packet and existing identity
// chain. External evidence and authority still require an independent runner.
export function validCaptureContext(c) {
  const fields = ['width', 'height', 'pixelRatio', 'platform', 'theme', 'locale', 'role', 'input', 'motion', 'dataKey'];
  return object(c) && Object.keys(c).length === fields.length && fields.every(k => Object.hasOwn(c,k)) &&
    Number.isInteger(c.width) && Number.isInteger(c.height) && c.width > 0 && c.height > 0 && c.width*c.height <= 16*1024*1024 &&
    Number.isFinite(c.pixelRatio) && c.pixelRatio > 0 && c.pixelRatio <= 8 &&
    fields.slice(3).every(k => typeof c[k] === 'string' && c[k].trim().length > 0);
}

function structuralEvidence(packet, errors) {
  const s = packet.structuralEvidence;
  if (!keys(s, ['riskInput', 'baseline', 'challengedPremises', 'stateMatrix', 'inventory'], ['thirdDirectionReason', 'sceneScans', 'sceneIntents', 'findingsBaseline'], 'structuralEvidence', errors)) return null;
  if (Object.hasOwn(s,'findingsBaseline') && !validateConsistencyRef(s.findingsBaseline)) errors.push('structuralEvidence.findingsBaseline: expected JSON path and SHA-256');
  let risk = null;
  if (keys(s.riskInput, ['visualImpact', 'affectedScope', 'baseline', 'observations'], [], 'structuralEvidence.riskInput', errors)) {
    keys(s.riskInput.affectedScope, ['status', 'targets', 'evidenceRef'], [], 'riskInput.affectedScope', errors);
    keys(s.riskInput.baseline, ['status', 'composition', 'evidenceRef'], [], 'riskInput.baseline', errors);
    if (Array.isArray(s.riskInput.observations)) for (const item of s.riskInput.observations) keys(item, ['kind', 'evidenceRef'], [], 'riskInput.observation', errors);
  }
  try {
    risk = classifyDesignRisk(s.riskInput);
    if (risk.status !== 'CLASSIFIED') errors.push('structuralEvidence: risk blocked: ' + risk.blockers.join(', '));
    if (packet.workflowRoute === 'build-product-surface' && !risk.triggers.includes('NEW_SURFACE')) errors.push('structuralEvidence: new surface route requires NEW_SURFACE evidence');
    if (!['MEDIUM', 'HIGH'].includes(risk.level)) errors.push('structuralEvidence: expected MEDIUM or HIGH risk');
    if (['redesign-existing', 'build-product-surface'].includes(packet.workflowRoute) && risk.level !== 'HIGH') errors.push('structuralEvidence: route requires HIGH risk');
  } catch (error) { errors.push('structuralEvidence: invalid risk input: ' + error.message); }
  if (keys(s.baseline, ['sourceDigest', 'evidenceHash', 'evidenceRef'], [], 'structuralEvidence.baseline', errors)) {
    validHash(s.baseline.sourceDigest, 'baseline.sourceDigest', errors);
    validHash(s.baseline.evidenceHash, 'baseline.evidenceHash', errors);
    specificRef(s.baseline.evidenceRef, 'baseline.evidenceRef', errors);
    if (s.baseline.evidenceRef !== s.riskInput?.baseline?.evidenceRef) errors.push('structuralEvidence: baseline evidence reference mismatch');
  }
  list(s.challengedPremises, 'structuralEvidence.challengedPremises', errors, false);
  if (risk?.level === 'HIGH' && packet.directions?.length === 2) str(s.thirdDirectionReason, 'structuralEvidence.thirdDirectionReason', errors);
  else if (Object.hasOwn(s, 'thirdDirectionReason')) str(s.thirdDirectionReason, 'structuralEvidence.thirdDirectionReason', errors);
  const targetIds = new Set(Array.isArray(s.riskInput?.affectedScope?.targets) ? s.riskInput.affectedScope.targets : []);
  const stateIds = new Set(), covered = new Set(), statePairs = new Set();
  if (!Array.isArray(s.stateMatrix) || !s.stateMatrix.length) errors.push('structuralEvidence.stateMatrix: required nonempty array');
  if (Array.isArray(s.stateMatrix)) for (const [i, state] of s.stateMatrix.entries()) {
    const label = 'stateMatrix[' + i + ']';
    if (!keys(state, ['id', 'surfaceId', 'state', 'viewport', 'outcome'], ['captureContext', 'transition', 'conceptBefore'], label, errors)) continue;
    for (const field of ['id', 'surfaceId', 'state', 'viewport', 'outcome']) str(state[field], label + '.' + field, errors);
    if (stateIds.has(state.id)) errors.push(label + ': duplicate state ID');
    stateIds.add(state.id);
    if (!targetIds.has(state.surfaceId)) errors.push(label + ': unknown affected surface');
    covered.add(state.surfaceId);
    if (Object.hasOwn(state, 'captureContext') || Object.hasOwn(state, 'transition')) {
      if (!validCaptureContext(state.captureContext) || typeof state.transition !== 'boolean') errors.push(label + ': invalid capture context or transition flag');
    }
    const tuple = canonicalStringify([state.surfaceId ?? null, state.state ?? null, state.viewport ?? null, state.captureContext ?? null]);
    if (statePairs.has(tuple)) errors.push(label + ': duplicate surface/state/viewport');
    statePairs.add(tuple);
  }
  for (const target of targetIds) if (!covered.has(target)) errors.push('stateMatrix: missing affected surface ' + target);
  if (!object(s.inventory)) errors.push('structuralEvidence.inventory: expected shared inventory');
  else if (!Array.isArray(s.inventory.dispositions) || s.inventory.dispositions.length || !Array.isArray(s.inventory.shots) || s.inventory.shots.length) errors.push('structuralEvidence.inventory: shared inventory must leave candidate dispositions and shots empty');

  const sceneOpportunities = new Set(), sceneReused = new Set();
  const signatures = new Set(), evidenceHashes = new Set(), evidenceRefs = new Set();
  const axes = new Set(['HIERARCHY', 'REPRESENTATION', 'GROUPING', 'INTERACTION', 'SPATIAL_COMPOSITION', 'STATE_SEQUENCE', 'NAVIGATION', 'INFORMATION_TOPOLOGY']);
  if (Array.isArray(packet.directions)) for (const [i, d] of packet.directions.entries()) {
    if (!object(d)) continue;
    const label = 'direction[' + i + '].comparison';
    // Ignore names, palettes, typography and visual styling when rejecting
    // mechanically identical structures. Different strings are not proof
    // of genuinely distinct concepts.
    const normalize = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLowerCase() : '';
    const signature = JSON.stringify([normalize(d.structuralModel), normalize(d.groupingModel),
      normalize(d.interactionOrganization), Array.isArray(d.primaryContent) ? [...d.primaryContent].sort() : []]);
    if (signatures.has(signature)) errors.push(label + ': duplicate structural identity');
    signatures.add(signature);
    const c = d.comparison;
    if (!keys(c, ['axes', 'evidence', 'referenceRefs', 'stateOutcomes', 'reuseDispositions', 'shots'], ['sceneCompositions','contextProofs','consistencyEvidence'], label, errors)) continue;
    if(Object.hasOwn(c,'consistencyEvidence')&&!validateConsistencyRef(c.consistencyEvidence))errors.push(label+': CONSISTENCY_REF_INVALID');
    for (const axis of list(c.axes, label + '.axes', errors, false)) if (!axes.has(axis)) errors.push(label + ': unknown structural axis ' + axis);
    for (const ref of list(c.referenceRefs, label + '.referenceRefs', errors, false)) specificRef(ref, label + '.referenceRef', errors);
    if (!Array.isArray(c.evidence) || !c.evidence.length) errors.push(label + ': missing concept evidence');
    if (Array.isArray(c.evidence)) for (const artifact of c.evidence) {
      if (!keys(artifact, ['ref', 'sha256'], ['stateId'], label + '.evidence', errors)) continue;
      specificRef(artifact.ref, label + '.evidence.ref', errors);
      validHash(artifact.sha256, label + '.evidence.sha256', errors);
      if (evidenceHashes.has(artifact.sha256) || evidenceRefs.has(artifact.ref)) errors.push(label + ': reused concept evidence');
      evidenceHashes.add(artifact.sha256); evidenceRefs.add(artifact.ref);
    }
    const seenStates = new Set();
    if (!Array.isArray(c.stateOutcomes)) errors.push(label + ': expected stateOutcomes array');
    if (Array.isArray(c.stateOutcomes)) for (const outcome of c.stateOutcomes) {
      if (!keys(outcome, ['stateId', 'treatment'], [], label + '.stateOutcome', errors)) continue;
      str(outcome.treatment, label + '.stateOutcome.treatment', errors);
      if (!stateIds.has(outcome.stateId) || seenStates.has(outcome.stateId)) errors.push(label + ': invalid state outcome ID');
      seenStates.add(outcome.stateId);
    }
    for (const state of stateIds) if (!seenStates.has(state)) errors.push(label + ': missing state outcome ' + state);
    if (object(s.inventory) && object(s.baseline)) try {
      const inventory = evaluateDesignInventory({ ...s.inventory, dispositions: c.reuseDispositions, shots: c.shots }, s.baseline.sourceDigest);
      for (const blocker of inventory.blockers) errors.push(label + ': ' + blocker);
      const spatialIds = new Set(s.inventory.items.filter(item => item.sceneId || item.kind === 'SCENE').map(item => item.id));
      for (const request of s.inventory.requests) {
        if ((request.domains.includes('spatial') || inventory.matches.some(match => match.requestId === request.id && spatialIds.has(match.itemId))) && !request.sceneUse) errors.push(label + ': scene affordance scan required for ' + request.id);
      }
      if (spatialIds.size && risk?.triggers.some(trigger => ['NEW_OVERLAY','RESULT_REVEAL','SEMANTIC_DUPLICATION','SCENE_CHANGE','CAMERA_MOVEMENT'].includes(trigger)) && !s.inventory.requests.some(request => request.sceneUse)) errors.push(label + ': scene affordance scan required for affected scene');
      for (const opportunity of inventory.sceneOpportunities) sceneOpportunities.add(opportunity.requestId);
      if (inventory.status === 'EVALUATED') for (const requestId of inventory.sceneReusedRequests) sceneReused.add(requestId);
      if (risk?.triggers.includes('CAMERA_MOVEMENT') && !inventory.shotRequests.length) errors.push(label + ': camera change requires a shot plan');
      if (risk?.triggers.some(trigger => ['CAMERA_MOVEMENT', 'SCENE_CHANGE'].includes(trigger)) && !s.inventory.requests.some(request => request.domains.includes('spatial'))) errors.push(label + ': spatial change requires spatial inventory');
      if (risk?.triggers.includes('ASSET_PRESENTATION') && !s.inventory.requests.some(request => request.domains.includes('assets'))) errors.push(label + ': asset change requires asset inventory');
    } catch (error) { errors.push(label + ': invalid inventory: ' + error.message); }
  }
  for (const requestId of sceneOpportunities) if (!sceneReused.has(requestId)) errors.push('scene-native alternative required for ' + requestId);
  if (needsRenderedConcepts(packet,risk?.level)) errors.push(...validateConceptCoverage(packet),...validateSceneScanCoverage(packet),...validateSceneContexts(packet));
  return risk;
}

function validatePreEditCheckpoint(checkpoint, packet, decision, packetCheck) {
  const errors = [];
  if (!keys(checkpoint, ['schemaVersion', 'artifactType', 'checkpointHash', 'decisionHash', 'baselineHash', 'sourceDigest', 'authorityRef', 'captureRef'], ['conceptReview'], 'preEditCheckpoint', errors)) return errors;
  if (checkpoint.schemaVersion !== 1 || checkpoint.artifactType !== 'DESIGN_PRE_EDIT_CHECKPOINT') errors.push('preEditCheckpoint: unsupported schema or type');
  for (const k of ['checkpointHash', 'decisionHash', 'baselineHash', 'sourceDigest']) validHash(checkpoint[k], 'preEditCheckpoint.' + k, errors);
  for (const k of ['authorityRef', 'captureRef']) specificRef(checkpoint[k], 'preEditCheckpoint.' + k, errors);
  if (!packetCheck.checkpointHash || checkpoint.checkpointHash !== packetCheck.checkpointHash) errors.push('preEditCheckpoint: stale packet identity');
  if (!decision || checkpoint.decisionHash !== hashArtifact(decision)) errors.push('preEditCheckpoint: stale or absent decision identity');
  const baseline = packet?.structuralEvidence?.baseline;
  if (!baseline || checkpoint.baselineHash !== hashArtifact(baseline) || checkpoint.sourceDigest !== baseline.sourceDigest) errors.push('preEditCheckpoint: stale baseline identity');
  if (!decision || checkpoint.authorityRef !== (decision.actorKind === 'HUMAN_OWNER' ? decision.ownerResponseRef : decision.delegationRef)) errors.push('preEditCheckpoint: authority reference mismatch');
  if (needsRenderedConcepts(packet,packetCheck.riskLevel)) errors.push(...validateConceptReview(checkpoint.conceptReview,packet,decision,packetCheck.checkpointHash));
  return errors;
}

export function validateDecisionPacket(packet) {
  const errors = [];
  const required = ['schemaVersion', 'artifactType', 'artifactId', 'workflowRoute', 'profile', 'brief', 'directions', 'recommendation'];
  const structural = packet?.schemaVersion === 2;
  if (structural) required.push('structuralEvidence');
  if (!keys(packet, required, [], 'packet', errors)) return { errors, checkpointHash: null, briefHash: null };
  if (![1, 2].includes(packet.schemaVersion) || packet.artifactType !== 'DIRECTION_SET') errors.push('packet: unsupported schemaVersion or artifactType');
  str(packet.artifactId, 'packet.artifactId', errors);
  const routes = ['redesign-existing', 'build-product-surface', 'direction-selection'];
  if (structural) routes.push('improve-existing', 'restyle-existing', 'motion-build', 'motion-optimize');
  if (!routes.includes(packet.workflowRoute)) errors.push('packet.workflowRoute: unknown route');
  if (!(structural ? ['quick', 'standard', 'deep'] : ['standard', 'deep']).includes(packet.profile)) errors.push('packet.profile: unknown profile');
  if (structural && packet.profile === 'quick' && ['redesign-existing', 'build-product-surface'].includes(packet.workflowRoute)) errors.push('packet.profile: quick cannot bypass redesign/new-surface route requirements');
  if (keys(packet.brief, ['id', 'purpose', 'targetUsers', 'contentModel', 'contentIds', 'constraints', 'successCriteria'], [], 'packet.brief', errors)) {
    for (const k of ['id', 'purpose', 'targetUsers', 'contentModel']) str(packet.brief[k], 'packet.brief.' + k, errors);
    list(packet.brief.contentIds, 'packet.brief.contentIds', errors, false);
    list(packet.brief.constraints, 'packet.brief.constraints', errors);
    list(packet.brief.successCriteria, 'packet.brief.successCriteria', errors, false);
  }
  if (!Array.isArray(packet.directions) || packet.directions.length < 2 || packet.directions.length > 3) errors.push('packet.directions: expected 2-3 directions');
  const directionIds = new Set();
  if (Array.isArray(packet.directions)) for (const [i, direction] of packet.directions.entries()) {
    const label = 'packet.directions[' + i + ']';
    const requiredDirection = ['id', 'title', 'structuralModel', 'primaryContent', 'groupingModel', 'interactionOrganization', 'visualWorld', 'tradeoffs'];
    if (structural) requiredDirection.push('comparison');
    if (!keys(direction, requiredDirection, [], label, errors)) continue;
    for (const k of ['id', 'title', 'structuralModel', 'groupingModel', 'interactionOrganization', 'visualWorld']) str(direction[k], label + '.' + k, errors);
    if (directionIds.has(direction.id)) errors.push('packet.directions: duplicate ID ' + direction.id);
    directionIds.add(direction.id);
    for (const contentId of list(direction.primaryContent, label + '.primaryContent', errors, false)) {
      if (Array.isArray(packet.brief?.contentIds) && !packet.brief.contentIds.includes(contentId)) errors.push(label + ': unknown content ID ' + contentId);
    }
    list(direction.tradeoffs, label + '.tradeoffs', errors, false);
  }
  if (packet.recommendation !== null && !directionIds.has(packet.recommendation)) errors.push('packet.recommendation: must name a displayed candidate or be null');
  const risk = structural ? structuralEvidence(packet, errors) : null;
  return {
    errors,
    riskLevel: risk?.level ?? null,
    checkpointHash: errors.length ? null : hashArtifact(packet),
    briefHash: errors.length ? null : hashArtifact(packet.brief),
  };
}

export function validateOwnerDecision(decision, packet, packetCheck) {
  const errors = [];
  const structural = packet?.schemaVersion === 2;
  const required = ['schemaVersion', 'artifactType', 'artifactId', 'checkpointHash', 'briefHash', 'selectedDirectionId', 'actorKind'];
  if (structural) required.push('rejectedDirections');
  if (!keys(decision, required, ['ownerResponseRef', 'delegationRef', 'rationale'], 'decision', errors)) return errors;
  if (decision.schemaVersion !== (structural ? 2 : 1) || decision.artifactType !== 'DIRECTION_DECISION') errors.push('decision: unsupported schemaVersion or artifactType');
  str(decision.artifactId, 'decision.artifactId', errors);
  validHash(decision.checkpointHash, 'decision.checkpointHash', errors);
  validHash(decision.briefHash, 'decision.briefHash', errors);
  if (!packetCheck.checkpointHash || decision.checkpointHash !== packetCheck.checkpointHash) errors.push('decision: stale or unrecognized checkpointHash');
  if (!packetCheck.briefHash || decision.briefHash !== packetCheck.briefHash) errors.push('decision: stale briefHash');
  const ids = new Set(Array.isArray(packet?.directions) ? packet.directions.map(x => x?.id) : []);
  if (decision.selectedDirectionId !== 'REJECT_BOTH' && !ids.has(decision.selectedDirectionId)) errors.push('decision: selectedDirectionId not in displayed directions');
  if (decision.actorKind === 'HUMAN_OWNER') {
    specificRef(decision.ownerResponseRef, 'decision.ownerResponseRef', errors);
    if (Object.hasOwn(decision, 'delegationRef')) errors.push('decision: human approval cannot contain delegationRef');
  } else if (decision.actorKind === 'AGENT_DELEGATE') {
    specificRef(decision.delegationRef, 'decision.delegationRef', errors);
    if (Object.hasOwn(decision, 'ownerResponseRef')) errors.push('decision: delegated selection is not human approval');
    if (packet?.workflowRoute === 'redesign-existing' && packet?.profile === 'deep') errors.push('decision: deep redesign requires HUMAN_OWNER approval');
  } else errors.push('decision.actorKind: expected HUMAN_OWNER or AGENT_DELEGATE');
  if (Object.hasOwn(decision, 'rationale') || structural) str(decision.rationale, 'decision.rationale', errors);
  if (structural) {
    const rejected = new Set();
    if (!Array.isArray(decision.rejectedDirections)) errors.push('decision.rejectedDirections: expected array');
    else for (const entry of decision.rejectedDirections) {
      if (!keys(entry, ['directionId', 'reason'], [], 'decision.rejectedDirections', errors)) continue;
      str(entry.reason, 'decision.rejectedDirections.reason', errors);
      if (!ids.has(entry.directionId) || entry.directionId === decision.selectedDirectionId || rejected.has(entry.directionId)) errors.push('decision: invalid rejected direction');
      rejected.add(entry.directionId);
    }
    for (const id of ids) if (id !== decision.selectedDirectionId && !rejected.has(id)) errors.push('decision: missing rejected direction ' + id);
  }
  return errors;
}

export function validateRepresentativeSlice(slice, packet, decision, packetCheck) {
  const errors = [];
  const required = ['schemaVersion', 'artifactType', 'artifactId', 'sourceDirectionSetHash', 'sourceDecisionHash', 'sourceDirectionId', 'flow', 'coveredContent', 'omittedContent', 'representativenessRationale', 'views', 'transitions', 'criticalStates', 'responsiveBehavior', 'visualDecisions', 'tradeoffs'];
  if (!keys(slice, required, [], 'slice', errors)) return errors;
  if (slice.schemaVersion !== 1 || slice.artifactType !== 'REPRESENTATIVE_SLICE') errors.push('slice: unsupported schemaVersion or artifactType');
  for (const key of ['artifactId', 'flow', 'representativenessRationale']) str(slice[key], 'slice.' + key, errors);
  validHash(slice.sourceDirectionSetHash, 'slice.sourceDirectionSetHash', errors);
  validHash(slice.sourceDecisionHash, 'slice.sourceDecisionHash', errors);
  if (!packetCheck.checkpointHash || slice.sourceDirectionSetHash !== packetCheck.checkpointHash) errors.push('slice: stale sourceDirectionSetHash');
  if (!decision || slice.sourceDecisionHash !== hashArtifact(decision)) errors.push('slice: stale or absent sourceDecisionHash');
  if (!decision || decision.selectedDirectionId === 'REJECT_BOTH' || slice.sourceDirectionId !== decision.selectedDirectionId) errors.push('slice: sourceDirectionId not selected');
  const covered = list(slice.coveredContent, 'slice.coveredContent', errors, false);
  const omitted = list(slice.omittedContent, 'slice.omittedContent', errors);
  const all = new Set([...covered, ...omitted]);
  const allowed = Array.isArray(packet?.brief?.contentIds) ? packet.brief.contentIds : [];
  for (const id of covered) if (omitted.includes(id)) errors.push('slice: covered/omitted content overlap ' + id);
  for (const id of all) if (!allowed.includes(id)) errors.push('slice: unknown content ' + id);
  for (const id of allowed) if (!all.has(id)) errors.push('slice: content not covered or omitted ' + id);
  if (!Array.isArray(slice.views) || slice.views.length < 1 || slice.views.length > 3) errors.push('slice.views: expected 1-3 views');
  const views = new Set();
  if (Array.isArray(slice.views)) for (const [i, view] of slice.views.entries()) {
    const label = 'slice.views[' + i + ']';
    if (!keys(view, ['id', 'label'], [], label, errors)) continue;
    str(view.id, label + '.id', errors); str(view.label, label + '.label', errors);
    if (views.has(view.id)) errors.push('slice.views: duplicate ID ' + view.id);
    views.add(view.id);
  }
  if (!Array.isArray(slice.transitions)) errors.push('slice.transitions: expected array');
  const edges = new Map();
  if (Array.isArray(slice.transitions)) for (const [i, tr] of slice.transitions.entries()) {
    const label = 'slice.transitions[' + i + ']';
    if (!keys(tr, ['from', 'to', 'trigger'], [], label, errors)) continue;
    for (const k of ['from', 'to', 'trigger']) str(tr[k], label + '.' + k, errors);
    if (!views.has(tr.from) || !views.has(tr.to)) errors.push(label + ': dangling view reference');
    if (!edges.has(tr.from)) edges.set(tr.from, []);
    edges.get(tr.from).push(tr.to);
  }
  if (Array.isArray(slice.views) && slice.views.length) {
    const entry = slice.views[0]?.id, reached = new Set([entry]), queue = [entry];
    for (let index = 0; index < queue.length; index++) for (const next of edges.get(queue[index]) || []) {
      if (!reached.has(next)) { reached.add(next); queue.push(next); }
    }
    for (const view of slice.views) if (!reached.has(view?.id)) errors.push('slice: unreachable view ' + view?.id);
  }
  if (!Array.isArray(slice.criticalStates)) errors.push('slice.criticalStates: expected array');
  if (Array.isArray(slice.criticalStates)) for (const [i, state] of slice.criticalStates.entries()) {
    if (!keys(state, ['viewId', 'state'], [], 'slice.criticalStates[' + i + ']', errors)) continue;
    if (!views.has(state.viewId)) errors.push('slice.criticalStates[' + i + ']: unknown viewId');
    str(state.state, 'slice.criticalStates[' + i + '].state', errors);
  }
  list(slice.responsiveBehavior, 'slice.responsiveBehavior', errors);
  list(slice.visualDecisions, 'slice.visualDecisions', errors);
  list(slice.tradeoffs, 'slice.tradeoffs', errors);
  return errors;
}


export function validateCritiqueRefinement(refinement, sourceSlice, revisedSlice, packet, decision, packetCheck) {
  const errors = [];
  if (!keys(refinement, ['schemaVersion', 'artifactType', 'sourceArtifactHash', 'resultArtifactHash', 'findings', 'deltas'], [], 'refinement', errors)) return errors;
  if (refinement.schemaVersion !== 1 || refinement.artifactType !== 'CRITIQUE_REFINEMENT') errors.push('refinement: unsupported schemaVersion or artifactType');
  validHash(refinement.sourceArtifactHash, 'refinement.sourceArtifactHash', errors);
  validHash(refinement.resultArtifactHash, 'refinement.resultArtifactHash', errors);
  if (!sourceSlice || refinement.sourceArtifactHash !== hashArtifact(sourceSlice)) errors.push('refinement: stale sourceArtifactHash');
  if (!revisedSlice || refinement.resultArtifactHash !== hashArtifact(revisedSlice)) errors.push('refinement: stale or missing resultArtifactHash');
  if (refinement.sourceArtifactHash === refinement.resultArtifactHash) errors.push('refinement: unchanged result artifact is not a design delta');
  if (revisedSlice) errors.push(...validateRepresentativeSlice(revisedSlice, packet, decision, packetCheck));
  if (!Array.isArray(refinement.findings)) errors.push('refinement.findings: expected array');
  const known = new Set(), positive = new Set();
  if (Array.isArray(refinement.findings)) for (const [i, f] of refinement.findings.entries()) {
    const label = 'refinement.findings[' + i + ']';
    if (!keys(f, ['id', 'disposition', 'reason', 'evidenceRef'], [], label, errors)) continue;
    str(f.id, label + '.id', errors);
    str(f.reason, label + '.reason', errors);
    specificRef(f.evidenceRef, label + '.evidenceRef', errors);
    if (known.has(f.id)) errors.push('refinement: duplicate finding ' + f.id);
    known.add(f.id);
    if (!['RESOLVED', 'IMPROVED_BUT_OPEN', 'PERSISTS', 'REGRESSED', 'KEEP_JUSTIFIED', 'DEFERRED', 'UNVERIFIED'].includes(f.disposition)) errors.push(label + ': unknown disposition');
    if (['RESOLVED', 'IMPROVED_BUT_OPEN'].includes(f.disposition)) positive.add(f.id);
  }
  if (!Array.isArray(refinement.deltas)) errors.push('refinement.deltas: expected array');
  const addressed = new Set();
  if (Array.isArray(refinement.deltas)) for (const [i, d] of refinement.deltas.entries()) {
    const label = 'refinement.deltas[' + i + ']';
    if (!keys(d, ['causedByFindingIds', 'fromRef', 'toRef', 'changeSummary'], [], label, errors)) continue;
    for (const id of list(d.causedByFindingIds, label + '.causedByFindingIds', errors, false)) {
      if (!known.has(id)) errors.push(label + ': unknown finding ID ' + id);
      else addressed.add(id);
    }
    specificRef(d.fromRef, label + '.fromRef', errors);
    specificRef(d.toRef, label + '.toRef', errors);
    str(d.changeSummary, label + '.changeSummary', errors);
    if (d.fromRef === d.toRef) errors.push(label + ': identical source and result ref');
  }
  for (const id of positive) if (!addressed.has(id)) errors.push('refinement: positive disposition lacks causal design delta for ' + id);
  return errors;
}

export function validateDesignContract(contract) {
  const errors = [];
  if (!keys(contract, ['schemaVersion', 'artifactType', 'rules'], [], 'contract', errors)) return errors;
  if (contract.schemaVersion !== 1 || contract.artifactType !== 'DESIGN_GRAMMAR') errors.push('contract: unsupported schemaVersion or artifactType');
  if (!Array.isArray(contract.rules)) errors.push('contract.rules: expected array');
  const categories = new Set(['LAYOUT_HIERARCHY', 'CONTENT_HIERARCHY', 'SPATIAL_RHYTHM', 'SURFACE_TREATMENT', 'TYPOGRAPHIC_ROLES', 'COLOR_SEMANTICS', 'INTERACTION_FEEDBACK', 'RESPONSIVE_ADAPTATION', 'MOTION_TRANSITION']);
  const ids = new Set();
  if (Array.isArray(contract.rules)) for (const [i, rule] of contract.rules.entries()) {
    const label = 'contract.rules[' + i + ']';
    if (!keys(rule, ['id', 'category', 'rule', 'provenance', 'sourceRef'], ['rationale'], label, errors)) continue;
    str(rule.id, label + '.id', errors);
    str(rule.rule, label + '.rule', errors);
    specificRef(rule.sourceRef, label + '.sourceRef', errors);
    if (ids.has(rule.id)) errors.push('contract: duplicate rule ' + rule.id);
    ids.add(rule.id);
    if (!categories.has(rule.category)) errors.push(label + ': unknown category');
    if (!['OBSERVED', 'APPROVED', 'GENERALIZED', 'DERIVED'].includes(rule.provenance)) errors.push(label + ': UNKNOWN design truth is not an accepted rule');
    if (['GENERALIZED', 'DERIVED'].includes(rule.provenance)) str(rule.rationale, label + '.rationale', errors);
  }
  return errors;
}

export function validateImplementationBinding(binding, approvedArtifactHash) {
  const errors = [];
  if (!keys(binding, ['schemaVersion', 'artifactType', 'approvedArtifactHash', 'implementedAgainstArtifactHash', 'proofRef'], [], 'binding', errors)) return errors;
  if (binding.schemaVersion !== 1 || binding.artifactType !== 'DESIGN_IMPLEMENTATION_BINDING') errors.push('binding: unsupported schemaVersion or artifactType');
  validHash(binding.approvedArtifactHash, 'binding.approvedArtifactHash', errors);
  validHash(binding.implementedAgainstArtifactHash, 'binding.implementedAgainstArtifactHash', errors);
  specificRef(binding.proofRef, 'binding.proofRef', errors);
  if (!approvedArtifactHash || binding.approvedArtifactHash !== approvedArtifactHash ||
      binding.implementedAgainstArtifactHash !== approvedArtifactHash) {
    errors.push('binding: implementedAgainstArtifactHash does not match the currently approved artifact');
  }
  return errors;
}

export function validateAll({ packet, decision = null, slice = null, revisedSlice = null, refinement = null, designContract = null, implementationBinding = null, preEditCheckpoint = null, requireStructural = false }) {
  const packetCheck = validateDecisionPacket(packet);
  const errors = [...packetCheck.errors];
  const structural = packet?.schemaVersion === 2;
  if (requireStructural && !structural) errors.push('structural contract requires DIRECTION_SET schemaVersion 2');
  if (preEditCheckpoint !== null && !structural) errors.push('preEditCheckpoint: requires structural packet');
  if (structural) {
    if (preEditCheckpoint !== null) errors.push(...validatePreEditCheckpoint(preEditCheckpoint, packet, decision, packetCheck));
    if (requireStructural || implementationBinding !== null || preEditCheckpoint !== null) {
      if (preEditCheckpoint === null) errors.push('structural contract: missing separate pre-edit checkpoint');
      if (decision === null || decision.selectedDirectionId === 'REJECT_BOTH') errors.push('structural contract: selected direction is required');
      if (packet.profile === 'deep' && slice === null) errors.push('structural contract: deep selection requires representative slice');
    }
  }
  if (decision !== null) errors.push(...validateOwnerDecision(decision, packet, packetCheck));
  if (slice !== null) {
    if (decision === null) errors.push('slice: decision artifact is required');
    else errors.push(...validateRepresentativeSlice(slice, packet, decision, packetCheck));
  }
  if (revisedSlice !== null && refinement === null) errors.push('revisedSlice: missing refinement receipt');
  if (refinement !== null) {
    if (slice === null || decision === null) errors.push('refinement: source slice and decision are required');
    else errors.push(...validateCritiqueRefinement(refinement, slice, revisedSlice, packet, decision, packetCheck));
  }
  if (designContract !== null) errors.push(...validateDesignContract(designContract));
  const approvedHash = revisedSlice !== null && refinement !== null ? hashArtifact(revisedSlice) : slice !== null ? hashArtifact(slice) : structural && decision !== null && decision.selectedDirectionId !== 'REJECT_BOTH' ? hashArtifact(decision) : null;
  if (implementationBinding !== null) errors.push(...validateImplementationBinding(implementationBinding, approvedHash));
  return {
    ok: errors.length === 0,
    errors,
    hashes: {
      checkpointHash: packetCheck.checkpointHash,
      briefHash: packetCheck.briefHash,
      decisionHash: decision && errors.length === 0 ? hashArtifact(decision) : null,
      sliceHash: slice && errors.length === 0 ? hashArtifact(slice) : null,
      revisedSliceHash: revisedSlice && errors.length === 0 ? hashArtifact(revisedSlice) : null,
    },
    riskLevel: packetCheck.riskLevel ?? null,
    structuralIdentity: errors.length ? 'INVALID' : !structural ? 'LEGACY' : preEditCheckpoint !== null && decision !== null && decision.selectedDirectionId !== 'REJECT_BOTH' ? 'MATCHED' : 'DRAFT',
    preEditAuthority: structural ? 'UNVERIFIED' : 'NOT_APPLICABLE',
    conceptEvidence: {status:needsRenderedConcepts(packet,packetCheck.riskLevel)?'NOT_CHECKED':'NOT_APPLICABLE'},
    reviewRequired: structural || refinement !== null || implementationBinding !== null,
    limitations: ['HUMAN_OWNER declarations must be corroborated from actual owner-channel evidence.', 'A changed design hash and claimed causal delta do not prove resolution; matched render/runtime proof remains mandatory.', 'Structural distinctness and design quality are not mechanically verified.', 'A matching pre-edit checkpoint does not authenticate chronology, evidence bytes, scope completeness or owner/delegation authority; a trusted external verifier is required.'],
  };
}

function usage() {
  return 'Usage: node validate-design-decision.mjs --packet direction-set.json [--decision decision.json] [--slice representative-slice.json] [--revised-slice revised.json --refinement critique.json] [--contract grammar.json] [--implementation-binding binding.json] [--pre-edit-checkpoint checkpoint.json] [--findings-baseline <json>] [--require-structural --evidence-root <dir> --project-root <dir>] [--json]';
}

export function runCli(argv = process.argv.slice(2)) {
  if (argv.includes('--help')) { console.log(usage()); return 0; }
  const paths = {};
  const allowed = new Set(['--packet', '--decision', '--slice', '--revised-slice', '--refinement', '--contract', '--implementation-binding', '--pre-edit-checkpoint', '--evidence-root', '--project-root', '--findings-baseline']);
  let json = false, requireStructural = false;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--json') { json = true; continue; }
    if (flag === '--require-structural') { requireStructural = true; continue; }
    if (!allowed.has(flag) || !argv[i + 1] || argv[i + 1].startsWith('--') || paths[flag]) {
      console.error(usage()); return 2;
    }
    paths[flag] = argv[++i];
  }
  if (!paths['--packet']) { console.error(usage()); return 2; }
  try {
    const read = path => JSON.parse(readFileSync(path, 'utf8'));
    const result = validateAll({
      packet: read(paths['--packet']),
      decision: paths['--decision'] ? read(paths['--decision']) : null,
      slice: paths['--slice'] ? read(paths['--slice']) : null,
      revisedSlice: paths['--revised-slice'] ? read(paths['--revised-slice']) : null,
      refinement: paths['--refinement'] ? read(paths['--refinement']) : null,
      designContract: paths['--contract'] ? read(paths['--contract']) : null,
      implementationBinding: paths['--implementation-binding'] ? read(paths['--implementation-binding']) : null,
      preEditCheckpoint: paths['--pre-edit-checkpoint'] ? read(paths['--pre-edit-checkpoint']) : null,
      requireStructural,
    });
    if(paths['--findings-baseline']) {
      const packet=read(paths['--packet']), bytes=readFileSync(paths['--findings-baseline']);
      const scope=checkStructuralScope(packet,JSON.parse(bytes.toString('utf8')).scope);
      const ref=packet?.structuralEvidence?.findingsBaseline;
      if(ref&&createHash('sha256').update(bytes).digest('hex')!==ref.sha256)scope.problems.push('STRUCTURAL_SCOPE_BASELINE_CHANGED');
      result.scopePreflight={...scope,ok:scope.problems.length===0};
      if(!result.scopePreflight.ok){result.ok=false;result.structuralIdentity='INVALID';result.errors.push(...scope.problems);}
    }
    // Structural packet identity is distinct from a pre-production byte check.
    if (requireStructural && result.ok) {
      const packet=read(paths['--packet']);
      if (needsRenderedConcepts(packet,result.riskLevel)) {
        const evidenceRoot=paths['--evidence-root'], projectRoot=paths['--project-root'];
        try {
          if (!evidenceRoot || !projectRoot) throw new Error('PRE_EDIT_CONCEPT_FILES_REQUIRED: supply --evidence-root and --project-root');
          const source= snapshotProjectSource(resolve(projectRoot)) ?? snapshotRootedSource(resolve(projectRoot));
          if(source.sha256!==packet.structuralEvidence.baseline.sourceDigest) throw new Error('PRE_EDIT_SOURCE_CHANGED: baseline must match the current project before production edits');
          result.conceptEvidence=verifyConceptFiles(packet,result.riskLevel,resolve(evidenceRoot));
          const after=snapshotProjectSource(resolve(projectRoot)) ?? snapshotRootedSource(resolve(projectRoot));
          if(after.sha256!==source.sha256)throw new Error('PRE_EDIT_SOURCE_CHANGED during verification');
        } catch(error) {
          result.ok=false; result.structuralIdentity='INVALID'; result.errors.push(error.message);
        }
      }
    }
    if (json) console.log(JSON.stringify(result, null, 2));
    else console.log((result.ok ? 'PASS' : 'FAIL') + ' design decision identity (not implementation authorization)\n' + JSON.stringify(result, null, 2));
    return result.ok ? 0 : 1;
  } catch (error) {
    console.error('FAIL: ' + error.message);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = runCli();
