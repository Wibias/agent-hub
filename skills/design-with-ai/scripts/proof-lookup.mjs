import { isAbsolute, resolve } from 'node:path';

const MAX_INPUT = 128 * 1024;
const GENERATOR = 'design-with-ai/run-iteration-gate.mjs';
const NESTED_KEYS = ['result', 'output', 'content', 'data', 'text'];
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);

function absolutePath(value) {
  return typeof value === 'string' && value.length > 0 && isAbsolute(value);
}

export function resolveNestedProofPath(value, depth = 0) {
  if (depth > 5 || value == null) return null;
  if (typeof value === 'string') {
    if (value.length > MAX_INPUT) return null;
    try { return resolveNestedProofPath(JSON.parse(value), depth + 1); }
    catch { return null; }
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 20)) {
      const proof = resolveNestedProofPath(item, depth + 1);
      if (proof) return proof;
    }
    return null;
  }
  if (!object(value)) return null;
  if (typeof value.proofPath === 'string' && value.proofPath.length > 0 &&
      value.proofPath.length <= 2048 && isAbsolute(value.proofPath)) return value.proofPath;
  for (const key of NESTED_KEYS) {
    const proof = resolveNestedProofPath(value[key], depth + 1);
    if (proof) return proof;
  }
  return null;
}

export function proofPayloadRejection(proof, { promptAt, now = Date.now() } = {}) {
  if (!object(proof) || proof.generator !== GENERATOR ||
      !object(proof.receipt) || !object(proof.baseline) || !object(proof.ledger) ||
      !(typeof proof.sourceRoot === 'string' || (proof.sourceRoot === null && typeof proof.projectRoot === 'string')) ||
      ![proof.receipt.path, proof.baseline.path, proof.ledger.path].every(absolutePath) ||
      (proof.renderEvidence && !absolutePath(proof.renderEvidence.path))) {
    return 'INDEX_PROOF_METADATA_INVALID';
  }
  const started = Date.parse(promptAt);
  const executed = Date.parse(proof.executedAt);
  if (!Number.isFinite(started) || !Number.isFinite(executed) ||
      executed < started - 1000 || executed > now + 60000) {
    return 'INDEX_PROOF_OUTSIDE_TURN_TIME';
  }
  return null;
}

export function orderProofSources({ registered = [], fallback = [], anchored = [], hinted = [] } = {}) {
  const unique = [];
  const seen = new Set();
  // Hints are recorded oldest first; scans and index entries arrive newest first.
  // Deduplicate only after ranking so a hint cannot lose its priority.
  for (const path of [...[...hinted].reverse(), ...anchored, ...fallback, ...registered]) {
    if (typeof path !== 'string' || path.length === 0) continue;
    const key = resolve(path);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(key);
  }
  return unique;
}

export function orderStopCandidates(gateCommands = [], artifactTryOrder = []) {
  return [...artifactTryOrder, ...[...gateCommands].reverse()];
}
