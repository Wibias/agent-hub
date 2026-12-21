#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { directoryScopeFor, hasScopedChanges, readLatestEngineTag } from './lib/upstream-scope-diff.mjs';
import { classifyUpstreamStatus, needsUpstreamAction, validateUpstreamIntegration } from './lib/upstream-status.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const offline = process.argv.includes('--offline');
const decisions = new Set(['current', 'not-applicable', 'separate-pr', 'update-pending', 'deferred']);

function flagValues(flag) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] === flag) values.push(process.argv[index + 1] ?? '');
  }
  return values;
}

const registryValues = flagValues('--registry');
if (registryValues.length > 1) fail('--registry was passed more than once');
const registryPath = registryValues.length === 1
  ? resolve(registryValues[0])
  : resolve(repoRoot, 'upstream-sources.json');

function fail(message, code = 2) {
  console.error(`ERROR ${message}`);
  process.exit(code);
}

function validate(registry) {
  if (registry?.schemaVersion !== 2 || !Array.isArray(registry.sources)) {
    fail('invalid upstream-sources.json schema');
  }

  const ids = new Set();
  for (const source of registry.sources) {
    if (!source || typeof source !== 'object') fail('source entry must be an object');
    for (const field of ['id', 'repository', 'reviewedCommit', 'scope', 'decision']) {
      if (typeof source[field] !== 'string' || source[field].trim() === '') {
        fail(`${source.id ?? '<unknown>'}: missing ${field}`);
      }
    }
    if (ids.has(source.id)) fail(`duplicate source id ${source.id}`);
    ids.add(source.id);
    if (!/^[0-9a-f]{40}$/.test(source.reviewedCommit)) {
      fail(`${source.id}: reviewedCommit must be a full 40-character SHA`);
    }
    if (!/^[^/\s]+\/[^/\s]+$/.test(source.repository)) {
      fail(`${source.id}: repository must be owner/name`);
    }
    if (!decisions.has(source.decision)) fail(`${source.id}: unsupported decision ${source.decision}`);
    if (source.localPin != null && !/^[0-9a-f]{40}$/.test(source.localPin)) {
      fail(`${source.id}: localPin must be a full 40-character SHA`);
    }
    if (source.decision === 'update-pending' && !source.localPin) {
      fail(`${source.id}: update-pending requires localPin`);
    }
    if (source.decision === 'update-pending' &&
        source.reviewedCommit === source.localPin &&
        source.runtimeQualification !== true) {
      fail(`${source.id}: update-pending cannot keep reviewedCommit equal to localPin without runtimeQualification`, 1);
    }
    if (source.runtimeQualification != null && source.runtimeQualification !== true) {
      fail(`${source.id}: runtimeQualification must be true when set`);
    }
    if (source.decision === 'deferred') {
      if (!source.localPin) fail(`${source.id}: deferred requires localPin`);
      for (const field of ['deferReason', 'blockedBy']) {
        if (typeof source[field] !== 'string' || source[field].trim() === '') {
          fail(`${source.id}: deferred requires ${field}`);
        }
      }
    }
    try {
      validateUpstreamIntegration(source);
    } catch (error) {
      fail(`${source.id}: ${error.message}`);
    }
  }
  // Reference-only research sources are monitored for drift, but never
  // installed, promoted to canonical skill owners, or used to authorize
  // executable imports. Keep the original five-source registry intact.
  if (registry.referenceSources != null && !Array.isArray(registry.referenceSources)) {
    fail('referenceSources must be an array when present');
  }
  const repositories = new Set(registry.sources.map(source => source.repository.toLowerCase()));
  for (const source of registry.referenceSources ?? []) {
    if (!source || typeof source !== 'object') fail('reference source must be an object');
    for (const field of ['id', 'repository', 'reviewedCommit', 'scope', 'decision', 'reviewedAt']) {
      if (typeof source[field] !== 'string' || source[field].trim() === '') {
        fail(`reference ${source.id ?? '<unknown>'}: missing ${field}`);
      }
    }
    if (ids.has(source.id)) fail(`duplicate source id ${source.id}`);
    ids.add(source.id);
    if (!/^[0-9a-f]{40}$/.test(source.reviewedCommit)) {
      fail(`reference ${source.id}: reviewedCommit must be a full 40-character SHA`);
    }
    if (!/^[^/\s]+\/[^/\s]+$/.test(source.repository)) {
      fail(`reference ${source.id}: repository must be owner/name`);
    }
    if (repositories.has(source.repository.toLowerCase())) {
      fail(`reference ${source.id}: duplicate monitored repository`);
    }
    repositories.add(source.repository.toLowerCase());
    if (!['current', 'not-applicable'].includes(source.decision)) {
      fail(`reference ${source.id}: reference-only decision must be current or not-applicable`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.reviewedAt)) {
      fail(`reference ${source.id}: reviewedAt must use YYYY-MM-DD`);
    }
    if (source.localPin != null || source.integrationOwner != null || source.reviewedEngineTag !== undefined) {
      fail(`reference ${source.id}: references cannot claim local pins, engine tags or skill ownership`);
    }
  }
  return registry;
}

let registry;
try {
  registry = validate(JSON.parse(readFileSync(registryPath, 'utf8')));
} catch (error) {
  if (error?.code === 'ENOENT') fail('upstream-sources.json not found');
  if (error instanceof SyntaxError) fail(`invalid JSON: ${error.message}`);
  throw error;
}

function adoptionStatus(source) {
  const engine = source.reviewedEngineTag ? ` engineTag=${source.reviewedEngineTag}` : '';
  if (source.decision === 'update-pending') {
    return `PENDING ${source.id} reviewed=${source.reviewedCommit} local=${source.localPin} scope=${source.scope}${engine}`;
  }
  if (source.decision === 'deferred') {
    return `DEFERRED ${source.id} reviewed=${source.reviewedCommit} local=${source.localPin} scope=${source.scope}${engine} summary=${source.deferReason}`;
  }
  return `RECORDED ${source.id} ${source.reviewedCommit} decision=${source.decision} scope=${source.scope}${engine}`;
}

function assignmentMap(flag, pattern) {
  const map = new Map();
  for (const value of flagValues(flag)) {
    const split = value.indexOf('=');
    const id = split === -1 ? '' : value.slice(0, split);
    const rest = split === -1 ? '' : value.slice(split + 1);
    if (!id || !pattern.test(rest) || map.has(id)) fail(`invalid ${flag} ${value}`);
    map.set(id, rest);
  }
  return map;
}

const assumedHeads = assignmentMap('--assume-head', /^[0-9a-f]{40}$/);
const assumedEngines = assignmentMap('--assume-engine', /^engine-v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)@[0-9a-f]{40}$/);
const assumedScopes = assignmentMap('--assume-scope', /^(?:changed|unchanged)$/);
const assumed = assumedHeads.size + assumedEngines.size + assumedScopes.size > 0;

if (offline) {
  for (const source of registry.sources) console.log(adoptionStatus(source));
  for (const source of registry.referenceSources ?? []) {
    console.log(`REFERENCE_RECORDED ${source.id} ${source.reviewedCommit} decision=${source.decision} scope=${source.scope}`);
  }
  process.exit(0);
}

let findings = 0;
const watched = [
  ...registry.sources.map(source => ({ source, referenceOnly: false })),
  ...(registry.referenceSources ?? []).map(source => ({ source, referenceOnly: true })),
];
for (const { source, referenceOnly } of watched) {
  const remote = `https://github.com/${source.repository}.git`;
  let head;
  let engineTag;
  if (assumed) {
    head = assumedHeads.get(source.id);
    if (!/^[0-9a-f]{40}$/.test(head ?? '')) {
      fail(`${source.id}: --assume-head is required when monitor evidence is assumed`);
    }
    if (source.reviewedEngineTag) {
      engineTag = assumedEngines.get(source.id);
      if (!engineTag) fail(`${source.id}: --assume-engine is required when monitor evidence is assumed`);
    }
  } else {
    const result = spawnSync('git', ['ls-remote', remote, 'HEAD'], {
      encoding: 'utf8',
      timeout: 120_000,
      maxBuffer: 1_048_576,
      windowsHide: true,
    });

    if (result.error) fail(`${source.id}: git ls-remote failed: ${result.error.message}`);
    if (result.status !== 0) {
      fail(`${source.id}: git ls-remote exited ${result.status}: ${result.stderr.trim()}`);
    }

    head = result.stdout.trim().split(/\s+/)[0];
    if (!/^[0-9a-f]{40}$/.test(head)) fail(`${source.id}: could not parse remote HEAD`);

    if (source.reviewedEngineTag) {
      try {
        engineTag = readLatestEngineTag(remote);
      } catch (error) {
        fail(`${source.id}: engine tag check failed: ${error.message}`);
      }
    }
  }
  const headAdvanced = head !== source.reviewedCommit;
  const advanced = headAdvanced || engineTag !== source.reviewedEngineTag;
  const scopedDirectory = directoryScopeFor(source);
  let scopedChanges = null;
  if (headAdvanced && scopedDirectory) {
    if (assumed) {
      const scope = assumedScopes.get(source.id);
      if (scope !== 'changed' && scope !== 'unchanged') {
        fail(`${source.id}: --assume-scope changed|unchanged is required when the assumed head advances`);
      }
      scopedChanges = scope === 'changed';
    } else {
      try {
        scopedChanges = hasScopedChanges({
          remote,
          reviewedCommit: source.reviewedCommit,
          head,
          scope: scopedDirectory,
        });
      } catch (error) {
        fail(`${source.id}: scoped update check failed: ${error.message}`);
      }
    }
  }

  const status = classifyUpstreamStatus({
    advanced,
    scopedChanges,
    decision: source.decision,
    headAdvanced,
  });
  const evidence = scopedChanges === null ? (advanced ? 'unscoped' : 'same-head') :
    scopedChanges ? 'scope-changed' : 'scope-unchanged';
  const owner = source.integrationOwner ? ` owner=${source.integrationOwner}` : '';
  const details = `${source.id} ${source.repository} reviewed=${source.reviewedCommit} head=${head} scope=${source.scope} evidence=${evidence} adoption=${source.decision}${owner}`;
  const local = source.localPin ? ` local=${source.localPin}` : '';

  // SCOPE_CHANGED requires relevance review. REVIEW means the prose-only scope
  // is not machine-comparable. Neither status claims adoption is necessary.
  const label = referenceOnly ? `REFERENCE_${status}` : status;
  const engine = engineTag ? ` engineTag=${engineTag}` : '';
  const summary = status === 'DEFERRED' ? ` summary=${source.deferReason}` : '';
  console.log(`${label} ${details}${local}${engine}${summary}`);
  if (needsUpstreamAction(status)) findings += 1;
}

process.exit(findings === 0 ? 0 : 1);
