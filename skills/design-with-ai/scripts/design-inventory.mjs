// Evidence-linked semantic inventory contract; no renderer/framework dependency.
// EVALUATED means declared matches and shot plans are accounted for, not that
// the inventory is exhaustive, a shot is safe, or the result is high quality.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const domains = new Set(['ui', 'assets', 'spatial']);
const domainOf = new Map([
  ['PRIMITIVE', 'ui'], ['COMPONENT', 'ui'], ['LAYOUT', 'ui'], ['SURFACE', 'ui'],
  ['ASSET', 'assets'], ['IMAGE', 'assets'], ['VIDEO', 'assets'], ['ILLUSTRATION', 'assets'], ['MODEL', 'assets'],
  ['SCENE', 'spatial'], ['SCENE_OBJECT', 'spatial'], ['CAMERA', 'spatial'],
  ['CAMERA_ANCHOR', 'spatial'], ['OCCLUDER', 'spatial'], ['REGION', 'spatial']
]);
const purposes = new Set(['DISPLAY', 'REVEAL', 'TRANSITION', 'INTERACTION', 'ORIENTATION', 'FRAMING']);
const support = new Set(['READY', 'ADAPTABLE', 'UNSUITABLE', 'UNKNOWN']);
const choices = new Set(['REUSE', 'AUGMENT', 'KEEP_SEPARATE_WITH_JUSTIFICATION', 'NOT_APPLICABLE']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]*$/i.test(value);
export const isProposedCameraRef = value => typeof value === 'string' &&
  value.startsWith('proposed:') && id(value.slice('proposed:'.length));
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const requireInput = (condition, message) => { if (!condition) throw new TypeError(message); };
const list = (value, predicate) => Array.isArray(value) && value.every(predicate) &&
  new Set(value).size === value.length;
const role = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const pair = (requestId, itemId) => requestId + ':' + itemId;
function knownKeys(value, allowed, label) {
  requireInput(object(value) && Object.keys(value).every(key => allowed.includes(key)), 'Unexpected field in ' + label);
}

function byId(values, label, validate) {
  requireInput(Array.isArray(values), label + ' must be an array');
  const map = new Map();
  for (const value of values) {
    requireInput(object(value) && id(value.id) && !map.has(value.id), 'Invalid or duplicate ' + label + ' ID');
    validate(value);
    map.set(value.id, value);
  }
  return map;
}

function validateAssetGaps(use) {
  const gaps = new Map();
  if (use.assetGaps === undefined) return gaps;
  requireInput(Array.isArray(use.assetGaps), 'Expected scene asset gap array');
  for (const gap of use.assetGaps) {
    knownKeys(gap, ['purpose', 'decision', 'reason', 'evidenceRef', 'alternatives'], 'asset gap');
    requireInput(use.purposes.includes(gap.purpose) && !gaps.has(gap.purpose) &&
      ['NO_NEW_ASSET', 'COMPARE_ASSETS'].includes(gap.decision) && text(gap.reason) &&
      text(gap.evidenceRef) && Array.isArray(gap.alternatives), 'Invalid or duplicate asset gap');
    const kinds = new Set();
    for (const option of gap.alternatives) {
      knownKeys(option, ['kind', 'status', 'reason', 'evidenceRef'], 'asset gap alternative');
      requireInput(['EXTERNAL', 'AUTHORED', 'EXISTING_SOURCE', 'NON_SPATIAL'].includes(option.kind) &&
        !kinds.has(option.kind) && ['VIABLE', 'REJECTED', 'UNAVAILABLE'].includes(option.status) &&
        text(option.reason) && text(option.evidenceRef), 'Invalid or duplicate asset gap alternative');
      kinds.add(option.kind);
    }
    if (gap.decision === 'COMPARE_ASSETS') requireInput(
      gap.alternatives.some(option => option.status === 'VIABLE'),
      'Identify at least one viable option supported by the scoped comparison');
    gaps.set(gap.purpose, gap);
  }
  return gaps;
}

function checkAssetGaps(request, items, coverage, blockers) {
  const use = request.sceneUse;
  if (!use) return;
  const gaps = validateAssetGaps(use);
  const sceneItems = [...items.values()].filter(item => item.sceneId === use.sceneId);
  for (const purpose of use.purposes) {
    const assessments = sceneItems.map(item => item.affordances?.find(a => a.purpose === purpose)?.status);
    const knownAbsent = sceneItems.length > 0 && assessments.every(status => status === 'UNSUITABLE') &&
      coverage?.status === 'COMPLETE' && coverage?.renderStatus === 'OBSERVED';
    if (knownAbsent && !gaps.has(purpose)) blockers.add('MISSING_ASSET_GAP_DECISION:' + request.id + ':' + purpose);
    if (!knownAbsent && gaps.has(purpose)) blockers.add('ASSET_GAP_NOT_ESTABLISHED:' + request.id + ':' + purpose);
  }
}

export function evaluateDesignInventory(input, expectedSourceDigest, {allowConceptAnchors = false} = {}) {
  requireInput(object(input) && input.schemaVersion === 1 && digest(input.sourceDigest) &&
    digest(expectedSourceDigest), 'Expected inventory schemaVersion 1 and two source digests');
  knownKeys(input, ['schemaVersion', 'sourceDigest', 'coverage', 'aliases', 'items', 'requests', 'dispositions', 'shots'], 'inventory');
  requireInput(object(input.coverage), 'Expected domain coverage');
  for (const [domain, coverage] of Object.entries(input.coverage)) {
    knownKeys(coverage, ['status', 'evidenceRef', 'searchRoots', 'limitations', 'renderStatus', 'renderEvidenceRef'], 'domain coverage');
    requireInput(domains.has(domain) && object(coverage) &&
      ['COMPLETE', 'UNKNOWN'].includes(coverage.status) && text(coverage.evidenceRef) &&
      list(coverage.searchRoots, text) && coverage.searchRoots.length > 0 &&
      list(coverage.limitations, text) &&
      (coverage.status !== 'UNKNOWN' || coverage.limitations.length > 0) &&
      ['OBSERVED', 'UNAVAILABLE'].includes(coverage.renderStatus) &&
      text(coverage.renderEvidenceRef), 'Invalid coverage: ' + domain);
  }
  const blockers = new Set();
  if (input.sourceDigest !== expectedSourceDigest) blockers.add('SOURCE_DIGEST_MISMATCH');

  // Explicit project aliases only. Reject conflicts and ambiguous transitive
  // alias chains instead of guessing that two labels mean the same thing.
  requireInput(Array.isArray(input.aliases), 'Expected alias groups');
  const aliases = new Map();
  for (const group of input.aliases) {
    knownKeys(group, ['role', 'aliases'], 'alias group');
    requireInput(object(group) && role(group.role) && list(group.aliases, role) &&
      group.aliases.length > 0, 'Invalid semantic alias group');
    for (const term of [group.role, ...group.aliases]) {
      requireInput(!aliases.has(term), 'Duplicate or conflicting semantic alias: ' + term);
      aliases.set(term, group.role);
    }
  }
  const canonical = roles => new Set(roles.map(term => aliases.get(term) ?? term));
  const items = byId(input.items, 'inventory item', item => {
    knownKeys(item, ['id', 'kind', 'semanticRoles', 'sourceRef', 'evidenceRef', 'capabilities', 'sceneId', 'affordances'], 'inventory item');
    requireInput(domainOf.has(item.kind) && list(item.semanticRoles, role) &&
      text(item.sourceRef) && text(item.evidenceRef), 'Invalid inventory item: ' + item.id);
    if (item.capabilities !== undefined) requireInput(list(item.capabilities, text), 'Invalid item capabilities: ' + item.id);
    if (item.affordances !== undefined) {
      requireInput(item.kind !== 'SCENE' && domainOf.get(item.kind) === 'spatial' && Array.isArray(item.affordances), 'Affordances require a spatial item');
      const seen = new Set();
      for (const a of item.affordances) {
        knownKeys(a, ['purpose', 'status', 'reason', 'evidenceRef'], 'scene affordance');
        requireInput(purposes.has(a.purpose) && support.has(a.status) && text(a.reason) && text(a.evidenceRef) && !seen.has(a.purpose), 'Invalid or duplicate scene affordance: ' + item.id);
        seen.add(a.purpose);
      }
    }
    if (item.kind !== 'SCENE' && domainOf.get(item.kind) === 'spatial') {
      requireInput(id(item.sceneId), 'Spatial item needs sceneId: ' + item.id);
    } else {
      requireInput(item.sceneId === undefined, 'Unexpected sceneId: ' + item.id);
    }
  });
  for (const item of items.values()) {
    if (item.sceneId) requireInput(items.get(item.sceneId)?.kind === 'SCENE', 'Unknown scene: ' + item.sceneId);
  }
  const requests = byId(input.requests, 'representation request', request => {
    knownKeys(request, ['id', 'semanticRoles', 'domains', 'camera', 'sceneUse'], 'representation request');
    requireInput(list(request.semanticRoles, role) && request.semanticRoles.length > 0 &&
      list(request.domains, domain => domains.has(domain)) && request.domains.length > 0 &&
      typeof request.camera === 'boolean', 'Invalid representation request: ' + request.id);
    if (request.camera) requireInput(request.domains.includes('spatial'), 'Camera request requires spatial inventory');
    if (request.sceneUse !== undefined) {
      const use = request.sceneUse;
      knownKeys(use, ['sceneId', 'purposes', 'evidenceRef', 'assetGaps'], 'scene use');
      requireInput(request.domains.includes('spatial') && items.get(use.sceneId)?.kind === 'SCENE' && list(use.purposes, p => purposes.has(p)) && use.purposes.length > 0 && text(use.evidenceRef), 'Invalid scoped scene use: ' + request.id);
    }
  });
  requireInput(requests.size > 0, 'Expected at least one representation request');

  requireInput(Array.isArray(input.dispositions), 'Expected dispositions');
  const dispositions = new Map();
  for (const disposition of input.dispositions) {
    knownKeys(disposition, ['requestId', 'itemId', 'choice', 'reason', 'evidenceRef'], 'reuse disposition');
    requireInput(object(disposition) && requests.has(disposition.requestId) &&
      items.has(disposition.itemId) && choices.has(disposition.choice) &&
      text(disposition.reason) && text(disposition.evidenceRef), 'Invalid reuse disposition');
    const key = pair(disposition.requestId, disposition.itemId);
    requireInput(!dispositions.has(key), 'Duplicate disposition: ' + key);
    dispositions.set(key, disposition);
  }

  const matches = [], sceneOpportunities = [];
  const sceneReusedRequests = new Set();
  const relevantPairs = new Set();
  function requireCoverage(request, domain) {
    const coverage = Object.hasOwn(input.coverage, domain) ? input.coverage[domain] : undefined;
    if (coverage?.status !== 'COMPLETE') blockers.add('INCOMPLETE_INVENTORY:' + request.id + ':' + domain);
    if (coverage?.renderStatus !== 'OBSERVED') blockers.add('INVENTORY_RENDER_UNVERIFIED:' + request.id + ':' + domain);
  }
  for (const request of requests.values()) {
    const wanted = canonical(request.semanticRoles);
    for (const domain of request.domains) requireCoverage(request, domain);
    checkAssetGaps(request, items, input.coverage.spatial, blockers);
    if (request.sceneUse && ![...items.values()].some(item => item.sceneId === request.sceneUse.sceneId)) blockers.add('EMPTY_SCENE_AFFORDANCE_INVENTORY:' + request.id);
    for (const item of items.values()) {
      const domain = domainOf.get(item.kind);
      const key = pair(request.id, item.id);
      const shared = [...canonical(item.semanticRoles)].filter(term => wanted.has(term)).sort();
      const use = request.sceneUse;
      const inScene = use && item.sceneId === use.sceneId;
      const viable = [];
      if (inScene) {
        for (const purpose of use.purposes) {
          const a = item.affordances?.find(entry => entry.purpose === purpose);
          if (!a) blockers.add('MISSING_SCENE_AFFORDANCE:' + key + ':' + purpose);
          else if (a.status === 'UNKNOWN') blockers.add('UNKNOWN_SCENE_AFFORDANCE:' + key + ':' + purpose);
          else if (a.status === 'READY' || a.status === 'ADAPTABLE') viable.push(a);
        }
        if (viable.length) {
          sceneOpportunities.push({requestId:request.id,itemId:item.id,purposes:viable.map(a=>a.purpose).sort()});
          const choice = dispositions.get(key)?.choice;
          if (choice === 'NOT_APPLICABLE') blockers.add('SCENE_OPPORTUNITY_UNJUSTIFIED:' + key);
          if (choice === 'REUSE' && viable.some(a=>a.status==='ADAPTABLE')) blockers.add('SCENE_AUGMENTATION_REQUIRED:' + key);
          if (choice === 'AUGMENT' || (choice === 'REUSE' && viable.every(a=>a.status==='READY'))) sceneReusedRequests.add(request.id);
        } else if (['REUSE','AUGMENT'].includes(dispositions.get(key)?.choice)) {
          blockers.add('SCENE_CAPABILITY_UNSUPPORTED:' + key);
        }
      }
      if (shared.length || viable.length) {
        // Never allow caller-selected domain filters to hide a known match.
        requireCoverage(request, domain);
        relevantPairs.add(key);
        const decision = dispositions.get(key);
        matches.push({requestId: request.id, itemId: item.id, roles: shared, disposition: decision?.choice ?? null});
        if (!decision) blockers.add('MISSING_DISPOSITION:' + key);
      } else if (item.semanticRoles.length === 0) {
        requireCoverage(request, domain);
        relevantPairs.add(key);
        if (dispositions.get(key)?.choice !== 'NOT_APPLICABLE') blockers.add('UNCLASSIFIED_ITEM:' + key);
      }
    }
  }
  for (const key of dispositions.keys()) {
    requireInput(relevantPairs.has(key), 'Disposition has no match or unresolved item: ' + key);
  }

  requireInput(Array.isArray(input.shots), 'Expected shot plans');
  const shotRequests = new Set();
  const shotFields = [
    'purpose', 'staticAlternative', 'selectionReason', 'framing', 'visibility', 'continuity', 'trigger',
    'timing', 'interruption', 'repeatedUse', 'responsive', 'reducedMotion',
    'accessibleEquivalent', 'fallback', 'performanceBudget', 'evidenceRef'
  ];
  for (const shot of input.shots) {
    knownKeys(shot, ['requestId', 'sceneId', 'fromAnchor', 'toAnchor', 'mode', 'userInitiated', 'focalSubject', ...shotFields], 'shot plan');
    requireInput(object(shot) && requests.get(shot.requestId)?.camera === true &&
      !shotRequests.has(shot.requestId) && ['MOVE', 'CUT', 'STATIC'].includes(shot.mode) &&
      items.get(shot.sceneId)?.kind === 'SCENE' && typeof shot.userInitiated === 'boolean' &&
      shotFields.every(field => text(shot[field])),
      'Invalid or duplicate camera shot plan');
    for (const anchor of [shot.fromAnchor, shot.toAnchor]) {
      const item = items.get(anchor);
      const observed = item?.kind === 'CAMERA_ANCHOR' && item.sceneId === shot.sceneId;
      const proposed = allowConceptAnchors && requests.get(shot.requestId)?.sceneUse?.sceneId === shot.sceneId &&
        isProposedCameraRef(anchor);
      requireInput(observed || proposed,
        'Shot anchor does not resolve in scene: ' + anchor);
    }
    const subject = items.get(shot.focalSubject);
    requireInput(subject && (subject.sceneId === shot.sceneId || subject.id === shot.sceneId),
      'Shot focal subject does not resolve in scene');
    if (shot.mode === 'MOVE') requireInput(shot.fromAnchor !== shot.toAnchor, 'MOVE requires distinct anchors');
    if (shot.mode === 'STATIC') requireInput(shot.fromAnchor === shot.toAnchor, 'STATIC requires same anchor');
    shotRequests.add(shot.requestId);
  }
  for (const request of requests.values()) {
    if (request.camera && !shotRequests.has(request.id)) blockers.add('MISSING_SHOT:' + request.id);
  }
  return {
    status: blockers.size ? 'BLOCKED' : 'EVALUATED',
    sourceDigest: input.sourceDigest,
    matches,
    sceneOpportunities,
    sceneReusedRequests: [...sceneReusedRequests].sort(),
    shotRequests: [...shotRequests].sort(),
    blockers: [...blockers].sort()
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 6 || process.argv[2] !== '--input' ||
        process.argv[4] !== '--expected-source-digest') {
      throw new TypeError('Usage: design-inventory.mjs --input <inventory.json> --expected-source-digest <digest>');
    }
    const result = evaluateDesignInventory(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.argv[5]);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.status === 'BLOCKED' ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
