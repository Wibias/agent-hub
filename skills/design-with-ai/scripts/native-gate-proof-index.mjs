#!/usr/bin/env node
// Process-produced native gate proof index. It is only a location hint; the
// Stop hook must fully verify any referenced proof and its current source.
// This removes reliance on PostToolUse forwarding nested functions.exec calls
// and avoids recursive searches across the user's workspace.
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  renameSync, rmSync, statSync, writeFileSync, realpathSync,
} from "node:fs";
import { designSessionRoot } from "./codex-state-paths.mjs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";

const MAX_INDEX_ENTRIES = 128;
const MAX_ENTRY_BYTES = 4096;
const MAX_AGE_MS = 48 * 60 * 60 * 1000;
const INDEX_NAME = /^[0-9a-f]{64}\.json$/;
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const at = v => typeof v === "string" && Number.isFinite(Date.parse(v));
const within = (file, root) => {
  let f=resolve(file),r=resolve(root);
  if(process.platform==="win32"){
    // The index is only an untrusted hint, including for stale/missing proofs.
    // Preserve lexical comparison for missing files; actual Stop validation
    // still checks existence, links, containment and every bound input.
    try{f=realpathSync.native(f);r=realpathSync.native(r);}catch{f=resolve(file);r=resolve(root);}
    f=f.toLowerCase();r=r.toLowerCase();
  }
  return f === r || f.startsWith(r + sep);
};
export const defaultNativeGateIndexRoot = () =>
  join(designSessionRoot(), "gate-index");

function safeDirectory(path) {
  try {
    const st = lstatSync(path);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch { return false; }
}
export function gateArtifactDirectories(sourceRoot, gitMode) {
  const canonical = join(sourceRoot, ".design-with-ai");
  return gitMode ? [canonical, join(sourceRoot, ".codex-scratch")] : [canonical];
}

function validRecord(record) {
  return object(record) && record.schemaVersion === 1 &&
    typeof record.proofPath === "string" && isAbsolute(record.proofPath) &&
    typeof record.sourceRoot === "string" && isAbsolute(record.sourceRoot) &&
    at(record.executedAt) &&
    (record.sourceMode === undefined || record.sourceMode === "GIT_WORKTREE") &&
    gateArtifactDirectories(record.sourceRoot, record.sourceMode === "GIT_WORKTREE")
      .some(root => within(record.proofPath, root));
}

/**
 * Call ONLY after the real gate wrote its immutable proof.
 * Sidecar failure must never rewrite gate outcomes or the proof itself.
 */
export function recordNativeGateProof({
  proofPath, sourceRoot, executedAt, sourceMode,
}, { indexRoot = defaultNativeGateIndexRoot() } = {}) {
  const record = { schemaVersion: 1, proofPath, sourceRoot, executedAt, sourceMode };
  if (!validRecord(record)) return { recorded: false, reason: "NOT_NATIVE" };
  const dir = resolve(indexRoot);
  let temporary = null;
  try {
    if (existsSync(dir) && !safeDirectory(dir)) return { recorded: false, reason: "UNSAFE_INDEX" };
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (!safeDirectory(dir)) return { recorded: false, reason: "UNSAFE_INDEX" };
    // Keep the index small and avoid retaining obsolete project paths.
    // Only clean old, regular index entries in this dedicated directory.
    for (const name of readdirSync(dir).filter(x => INDEX_NAME.test(x)).slice(0, MAX_INDEX_ENTRIES + 1)) {
      const path = join(dir, name);
      try {
        const st = lstatSync(path);
        if (st.isFile() && !st.isSymbolicLink() &&
            Date.now() - st.mtimeMs > MAX_AGE_MS) rmSync(path, { force: true });
      } catch { /* do not affect gate outcomes */ }
    }
    const hash = createHash("sha256").update(resolve(sourceRoot).toLowerCase()).digest("hex");
    const target = join(dir, hash + ".json");
    if (!existsSync(target) && readdirSync(dir).length >= MAX_INDEX_ENTRIES) {
      return { recorded: false, reason: "INDEX_CAPACITY" };
    }
    if (existsSync(target) && (lstatSync(target).isSymbolicLink() ||
        !lstatSync(target).isFile())) return { recorded: false, reason: "UNSAFE_ENTRY" };
    const payload = JSON.stringify(record) + "\n";
    if (Buffer.byteLength(payload) > MAX_ENTRY_BYTES) return { recorded: false, reason: "ENTRY_TOO_LARGE" };
    temporary = join(dir, hash + "." + randomUUID() + ".tmp");
    writeFileSync(temporary, payload, { encoding: "utf8", mode: 0o600, flag: "wx" });
    renameSync(temporary, target);
    return { recorded: true };
  } catch {
    return { recorded: false, reason: "INDEX_IO_ERROR" };
  } finally {
    if (temporary) {
      try { rmSync(temporary, { force: true }); } catch { /* best effort */ }
    }
  }
}

/**
 * Read a bounded, flat per-user index. The output is UNTRUSTED hints.
 * Stop validates each proof against its current source and full gate inputs.
 */
/**
 * A privacy-preserving diagnosis of index discovery. No filesystem paths,
 * prompt text, source hashes or project identifiers are returned in status.
 * This can explain why a registered proof did not become a Stop candidate.
 */
export function inspectRecentNativeGateProofs({
  cwd, startedAt, indexRoot = defaultNativeGateIndexRoot(), now = Date.now(),
} = {}) {
  const output = (proofPaths, status) => ({ proofPaths, status });
  if (typeof cwd !== "string" || !isAbsolute(cwd)) return output([], "INDEX_CWD_INVALID");
  if (!at(startedAt)) return output([], "INDEX_TURN_TIME_INVALID");
  if (!safeDirectory(indexRoot)) return output([], "INDEX_UNAVAILABLE");
  let files;
  try { files = readdirSync(indexRoot); }
  catch { return output([], "INDEX_UNAVAILABLE"); }
  if (files.length > MAX_INDEX_ENTRIES) return output([], "INDEX_TOO_MANY_ENTRIES");
  const records = [];
  let seenCurrentDisjoint = false;
  let seenOldProof = false;
  let seenUnsafeRecord = false;
  for (const name of files) {
    if (!INDEX_NAME.test(name)) continue;
    const path = join(indexRoot, name);
    try {
      const st = lstatSync(path);
      if (!st.isFile() || st.isSymbolicLink() ||
          st.size <= 0 || st.size > MAX_ENTRY_BYTES) {
        seenUnsafeRecord = true;
        continue;
      }
      const record = JSON.parse(readFileSync(path, "utf8"));
      if (!validRecord(record)) { seenUnsafeRecord = true; continue; }
      const matching = within(cwd, record.sourceRoot) ||
        (record.sourceMode !== "GIT_WORKTREE" && within(record.sourceRoot, cwd));
      const executed = Date.parse(record.executedAt);
      if (executed < Date.parse(startedAt) - 1000 ||
          executed > now + 60000 || now - executed > MAX_AGE_MS) {
        if (matching) seenOldProof = true;
        continue;
      }
      if (!matching) {
        seenCurrentDisjoint = true;
        continue;
      }
      // Still only an untrusted location hint, never proof of a valid gate.
      records.push(record);
    } catch { seenUnsafeRecord = true; }
  }
  if (records.length) return output(records
    .sort((a, b) => Date.parse(b.executedAt) - Date.parse(a.executedAt))
    .map(record => record.proofPath), "INDEX_CURRENT_CANDIDATE");
  if (seenOldProof) return output([], "INDEX_OUTSIDE_TURN_TIME");
  if (seenCurrentDisjoint) return output([], "INDEX_CWD_DISJOINT");
  if (seenUnsafeRecord) return output([], "INDEX_RECORD_INVALID");
  return output([], "INDEX_EMPTY");
}

export function listRecentNativeGateProofs(options = {}) {
  return inspectRecentNativeGateProofs(options).proofPaths;
}
