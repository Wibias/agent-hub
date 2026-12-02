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
const choices = new Set(['REUSE', 'AUGMENT', 'KEEP_SEPARATE_WITH_JUSTIFICATION', 'NOT_APPLICABLE']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]*$/i.test(value);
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

export function evaluateDesignInventory(input, expectedSourceDigest) {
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
    knownKeys(item, ['id', 'kind', 'semanticRoles', 'sourceRef', 'evidenceRef', 'capabilities', 'sceneId'], 'inventory item');
    requireInput(domainOf.has(item.kind) && list(item.semanticRoles, role) &&
      text(item.sourceRef) && text(item.evidenceRef), 'Invalid inventory item: ' + item.id);
    if (item.capabilities !== undefined) requireInput(list(item.capabilities, text), 'Invalid item capabilities: ' + item.id);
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
    knownKeys(request, ['id', 'semanticRoles', 'domains', 'camera'], 'representation request');
    requireInput(list(request.semanticRoles, role) && request.semanticRoles.length > 0 &&
      list(request.domains, domain => domains.has(domain)) && request.domains.length > 0 &&
      typeof request.camera === 'boolean', 'Invalid representation request: ' + request.id);
    if (request.camera) requireInput(request.domains.includes('spatial'), 'Camera request requires spatial inventory');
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

  const matches = [];
  const relevantPairs = new Set();
  function requireCoverage(request, domain) {
    const coverage = Object.hasOwn(input.coverage, domain) ? input.coverage[domain] : undefined;
    if (coverage?.status !== 'COMPLETE') blockers.add('INCOMPLETE_INVENTORY:' + request.id + ':' + domain);
    if (coverage?.renderStatus !== 'OBSERVED') blockers.add('INVENTORY_RENDER_UNVERIFIED:' + request.id + ':' + domain);
  }
  for (const request of requests.values()) {
    const wanted = canonical(request.semanticRoles);
    for (const domain of request.domains) requireCoverage(request, domain);
    for (const item of items.values()) {
      const domain = domainOf.get(item.kind);
      const key = pair(request.id, item.id);
      const shared = [...canonical(item.semanticRoles)].filter(term => wanted.has(term)).sort();
      if (shared.length) {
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
      requireInput(item?.kind === 'CAMERA_ANCHOR' && item.sceneId === shot.sceneId,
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
