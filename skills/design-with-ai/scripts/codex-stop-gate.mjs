#!/usr/bin/env node
// Read-only Codex Stop guard: one continuation for a modifying design-with-ai
// turn missing independently checked iteration-gate evidence, or a current
// change receipt when the turn stayed on the compact route.
// The hook cannot authenticate a host transcript or force other hooks to comply.
import { createReadStream, existsSync, readFileSync, statSync, lstatSync, readdirSync, realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, resolve, relative, sep, dirname, basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkProof } from "./run-iteration-gate.mjs";
import { decideRepairLoop } from "./repair-loop-controller.mjs";
import { appendStopDiagnostic } from "./stop-diagnostic-journal.mjs";
import { isGitProject, discoverProjectLedger } from "./findings-ledger.mjs";
import { discoverNativeSourceRoot, gitRoot, isNativeProjectMarker } from "./project-source-snapshot.mjs";
import { readTurnContext, classifyPrompt, gateCommand } from "./codex-turn-context.mjs";
import { inspectPhaseForStop } from "./codex-preedit-guard.mjs";
import { matchDesignScopeProof } from "./codex-design-scope.mjs";
import { defaultNativeGateIndexRoot, gateArtifactDirectories, inspectRecentNativeGateProofs } from "./native-gate-proof-index.mjs";
import { currentCompactReceipt, repositoryRoot } from "./change-receipt.mjs";
import { orderProofSources, orderStopCandidates, proofPayloadRejection } from "./proof-lookup.mjs";

const SKILL_PATH = /(?:^|[\\/])design-with-ai[\\/]SKILL\.md/i;
const EXEC_TOOL = /exec|shell|command|terminal|powershell|bash|functions\.exec/i;
const MAX_LOG_BYTES = 80 * 1024 * 1024;
// A v3 proof can carry a bounded matrix and many artifact identities.
const MAX_PROOF_BYTES = 4 * 1024 * 1024;
const MAX_PATH_LENGTH = 2048;

const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const within = (path, parent) => {
  let a=resolve(path),b=resolve(parent);
  if(process.platform==="win32"){
    // Existing artifacts and roots may use different long/short aliases.
    // Keep lexical fallback for non-existent paths used by diagnostic hints.
    try{a=realpathSync.native(a);b=realpathSync.native(b);}catch{a=resolve(path);b=resolve(parent);}
    a=a.toLowerCase();b=b.toLowerCase();
  }
  return a === b || a.startsWith(b + sep);
};
function commandValue(value) {
  if (Array.isArray(value)) {
    if (/^(?:bash|sh|pwsh|powershell)(?:\.exe)?$/i.test(String(value[0] ?? ""))) {
      return String(value.at(-1) ?? "");
    }
    return value.map((x) => String(x)).join(" ");
  }
  if (typeof value === "string") return value;
  return "";
}
function getCommand(payload) {
  const args = payload?.arguments ?? payload?.input ?? payload?.command ?? "";
  if (obj(args)) return commandValue(args.command ?? args.cmd ?? args.script);
  if (typeof args !== "string") return "";
  try {
    const json = JSON.parse(args);
    if (obj(json)) return commandValue(json.command ?? json.cmd ?? json.script);
  } catch { /* raw shell command */ }
  return args;
}
function localAllowed(path, cwd, home) {
  if (typeof path !== "string" || !path.length || path.length > MAX_PATH_LENGTH ||
      !isAbsolute(path)) return false;
  return [cwd, home, tmpdir()].some((root) => within(path, root));
}
function isValidArtifact(path) {
  try {
    const st = statSync(path);
    return st.isFile() && st.size > 0 && st.size <= MAX_PROOF_BYTES;
  } catch { return false; }
}

function sameExistingPath(a, b) {
  try { return relative(realpathSync.native(a), realpathSync.native(b)) === ""; }
  catch { return false; }
}

function boundGitWorktree(cwd, product) {
  if (!product) return null;
  try {
    const root = gitRoot(cwd);
    return root && sameExistingPath(root, gitRoot(product)) ? root : null;
  } catch { return null; }
}

function isBoundGitProof(options, worktree, cwd, home) {
  if (!worktree || options["source-root"]) return false;
  if (options["project-root"]) return sameExistingPath(options["project-root"], worktree);
  if (!localAllowed(options.proof, cwd, home) || !isValidArtifact(options.proof)) return false;
  try {
    const recorded = JSON.parse(readFileSync(options.proof, "utf8"));
    return recorded.sourceRoot === null && sameExistingPath(recorded.projectRoot, worktree);
  } catch { return false; }
}

function below(path, root) {
  const rel = relative(root, path);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}

function isBoundWorkspaceBaseline(path, cwd, scope) {
  if (!scope || path.length > MAX_PATH_LENGTH || path !== resolve(path)) return false;
  try {
    const workspace = realpathSync.native(cwd);
    const lexicalRoot = [cwd, workspace].find(root => below(path, root));
    if (!lexicalRoot || !below(realpathSync.native(path), workspace) || !lstatSync(path).isFile()) return false;
    // Permit the host's workspace spelling, but never a redirected child
    // directory or baseline file beneath it.
    for (let dir = dirname(path); relative(lexicalRoot, dir) !== ""; dir = dirname(dir)) {
      if (!lstatSync(dir).isDirectory()) return false;
    }
    return matchDesignScopeProof(scope, { baseline: path, sourceRoot: scope.task.projectRoot });
  } catch { return false; }
}

/**
 * Native proof fallback for host tools that execute Node through nested
 * functions.exec JavaScript rather than a direct Bash/exec_command call.
 * Never infer successful execution from JavaScript source or stdout prose.
 * Recover only a current, locally generated, source-bound gate artifact.
 */
function nativeArtifactOptions(proofPath, cwd, home, promptAt, trace = null, boundScope = null, boundWorktree = null) {
  const reject = (code) => { if (trace) trace.rejection = code; return null; };
  const boundProject = boundScope?.task.projectRoot ?? null;
  if (typeof proofPath !== "string" || !localAllowed(proofPath, cwd, home) ||
      !/\.json$/i.test(proofPath) || !isValidArtifact(proofPath)) {
    return reject("INDEX_PROOF_PATH_UNSAFE");
  }
  let proof;
  try {
    if (lstatSync(proofPath).isSymbolicLink()) return reject("INDEX_PROOF_PATH_UNSAFE");
    proof = JSON.parse(readFileSync(proofPath, "utf8"));
  } catch { return reject("INDEX_PROOF_UNREADABLE"); }
  const payloadRejection = proofPayloadRejection(proof, { promptAt });
  if (payloadRejection) return reject(payloadRejection);
  const gitMode = proof.sourceRoot === null;
  const rootHint = gitMode ? proof.projectRoot : proof.sourceRoot;
  if (!isAbsolute(rootHint)) return reject("INDEX_PROOF_METADATA_INVALID");
  const sourceRoot = resolve(rootHint);
  if (!localAllowed(sourceRoot, cwd, home) ||
      !(within(cwd, sourceRoot) || (!gitMode && within(sourceRoot, cwd)))) {
    return reject("INDEX_PROOF_ROOT_DISJOINT");
  }
  if (boundProject && !(gitMode ? sameExistingPath(sourceRoot, boundWorktree) :
    sameExistingPath(sourceRoot, boundProject))) return reject("INDEX_PROOF_ROOT_DISJOINT");
  const artifactDirs = gateArtifactDirectories(boundProject ?? sourceRoot, gitMode);
  const ledger = join(artifactDirs[0], "findings-ledger.json");
  if (!(within(proof.ledger.path, ledger) && within(ledger, proof.ledger.path)) &&
      !(boundProject && sameExistingPath(proof.ledger.path, ledger))) {
    return reject("INDEX_PROOF_ARTIFACT_PATH_INVALID");
  }
  // The Git fingerprint covers the whole worktree; the ledger still belongs
  // to the bound product. Indexed proofs may live in the worktree scratch.
  if (gitMode && boundProject) artifactDirs.push(...gateArtifactDirectories(sourceRoot, true));
  try {
    const realRoot = realpathSync.native(sourceRoot);
    // Keep an equivalent Windows spelling for the product artifacts and, in
    // Git mode, the worktree scratch. Still check for junctions below them.
    if (process.platform === "win32" && (gitMode || boundProject)) {
      const ledgerWorkspace = dirname(dirname(proof.ledger.path));
      const owner = boundProject ?? sourceRoot;
      if (relative(owner, ledgerWorkspace) !== "" && sameExistingPath(owner, ledgerWorkspace)) {
        artifactDirs.push(...gateArtifactDirectories(ledgerWorkspace, gitMode));
        if (gitMode && boundProject) {
          let lexicalRoot = ledgerWorkspace;
          const suffix = relative(realRoot, realpathSync.native(boundProject));
          if (suffix) for (const _part of suffix.split(sep)) lexicalRoot = dirname(lexicalRoot);
          if (sameExistingPath(sourceRoot, lexicalRoot)) artifactDirs.push(...gateArtifactDirectories(lexicalRoot, true));
        }
      }
    }
    const artifacts = { proof: proofPath, receipt: proof.receipt.path, baseline: proof.baseline.path,
      ledger: proof.ledger.path, renderEvidence: proof.renderEvidence?.path };
    for (const [kind, path] of Object.entries(artifacts)) {
      if (!path) continue;
      const artifactOwnerDir = artifactDirs.find(dir => below(path, dir));
      if (!artifactOwnerDir) {
        if (!gitMode && kind === "baseline" && isBoundWorkspaceBaseline(path, cwd, boundScope)) continue;
        return reject("INDEX_PROOF_ARTIFACT_PATH_INVALID");
      }
      const ownerDirStat = lstatSync(artifactOwnerDir);
      const fileStat = lstatSync(path);
      const realOwnerDir = realpathSync(artifactOwnerDir);
      if (ownerDirStat.isSymbolicLink() || !ownerDirStat.isDirectory() ||
          fileStat.isSymbolicLink() || !fileStat.isFile() ||
          !within(realOwnerDir, realRoot) || !within(realpathSync(path), realOwnerDir)) {
        return reject("INDEX_PROOF_FILES_UNSAFE");
      }
    }
    const discoveredRoot = gitMode ? boundWorktree ?? gitRoot(cwd) : boundProject ?? discoverNativeSourceRoot({
      receipt: proof.receipt.path, ledger: proof.ledger.path,
    });
    if (!discoveredRoot ||
        !(within(discoveredRoot, sourceRoot) && within(sourceRoot, discoveredRoot))) {
      return reject(gitMode ? "INDEX_PROOF_ROOT_DISJOINT" : "INDEX_PROOF_NATIVE_ROOT_INVALID");
    }
  } catch { return reject("INDEX_PROOF_FILES_UNSAFE"); }
  if (trace) trace.rejection = "INDEX_PROOF_ACCEPTED";
  return {
    receipt: proof.receipt.path,
    baseline: proof.baseline.path,
    ledger: proof.ledger.path,
    ...(proof.renderEvidence ? { "render-evidence": proof.renderEvidence.path } : {}),
    ...(gitMode?{"project-root":sourceRoot}:{"source-root":sourceRoot}), proof: resolve(proofPath),
  };
}
function nativeProofFilesAt(root, bound = false) {
  const artifacts = join(root, ".design-with-ai");
  try {
    if (lstatSync(root).isSymbolicLink() || !lstatSync(root).isDirectory() ||
        lstatSync(artifacts).isSymbolicLink() || !lstatSync(artifacts).isDirectory() ||
        !existsSync(join(artifacts, "findings-ledger.json")) ||
        (!bound && !readdirSync(root, { withFileTypes: true }).some(isNativeProjectMarker))) return [];
    // The proof filename is only a candidate hint. checkProof() later
    // authenticates its bound source, ledger, receipt and validator.
    const entries = readdirSync(artifacts, { withFileTypes: true });
    if (entries.length > 256) return []; // fail closed on noisy artifact dirs
    return entries.filter(x => x.isFile() && /proof.*\.json$/i.test(x.name))
      .map(x => ({ path: join(artifacts, x.name),
        time: statSync(join(artifacts, x.name)).mtimeMs }))
      .sort((a, b) => b.time - a.time).slice(0, 32).map(x => x.path);
  } catch { return []; }
}
function nativeArtifactCandidates(cwd, home, promptAt, hints = [], gateIndexRoot = defaultNativeGateIndexRoot(), diagnostic = null, boundScope = null, boundWorktree = null) {
  if (!Number.isFinite(Date.parse(promptAt))) {
    if (diagnostic) diagnostic.indexStatus = "INDEX_TURN_TIME_INVALID";
    return [];
  }
  // Explicit typed proof hints support nested functions.exec even when the
  // working directory sits above the product project. Never parse JS itself.
  const hinted = hints.filter(x => typeof x === "string").slice(-8);
  const inspected = new Map();
  const inspect = path => {
    if (!inspected.has(path)) {
      const status = {};
      const options = nativeArtifactOptions(path, cwd, home, promptAt, status, boundScope, boundWorktree);
      inspected.set(path, { options, rejection: status.rejection });
    }
    return inspected.get(path);
  };
  if (diagnostic) diagnostic.turnScopedDisjoint = hinted
    .some(path => inspect(path).rejection === "INDEX_PROOF_ROOT_DISJOINT");
  const boundProject = boundScope?.task.projectRoot ?? null;
  if (boundProject) {
    const anchored = nativeProofFilesAt(boundProject, true);
    const index = inspectRecentNativeGateProofs({ cwd: boundProject, startedAt: promptAt, indexRoot: gateIndexRoot });
    const indexed = index.proofPaths.map(inspect);
    const registered = indexed.map(x => x.options?.proof).filter(Boolean);
    if (diagnostic) diagnostic.indexStatus = registered.length ? "INDEX_PROOF_ACCEPTED" :
      (diagnostic.turnScopedDisjoint ? "INDEX_PROOF_ROOT_DISJOINT" : indexed.at(-1)?.rejection ?? index.status);
    return orderProofSources({ registered, anchored, hinted }).map(path => inspect(path).options).filter(Boolean);
  }
  const anchored = [];
  let dir = resolve(cwd);
  for (let i = 0; i < 8; i++) {
    const found = nativeProofFilesAt(dir);
    if (found.length) {
      anchored.push(...found);
      break;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  // Codex can start at the parent "work" folder while the native project
  // lives in its immediate child. Inspect *one* bounded directory level,
  // never recurse into the user's workspace or follow directory links.
  // A single unambiguous current project may supply proof candidates.
  const childCandidates = [];
  if (!anchored.some(x => inspect(x).options) &&
      !within(cwd, join(home, ".codex"))) {
    try {
      const entries = readdirSync(resolve(cwd), { withFileTypes: true });
      if (entries.length <= 128) {
        const children = entries.filter(x => x.isDirectory());
        if (children.length <= 32) {
          for (const child of children) childCandidates.push(
            ...nativeProofFilesAt(join(resolve(cwd), child.name)));
        }
      }
    } catch { /* never traverse unknown or inaccessible roots */ }
  }
  const verifiedChildHints = childCandidates.map(x => inspect(x).options).filter(Boolean);
  const distinctChildRoots = new Set(verifiedChildHints.map(x => x["source-root"]??x["project-root"]));
  const fallback = distinctChildRoots.size === 1 ? verifiedChildHints.map(x => x.proof) : [];
  // A real gate writes a private proof hint without waiting for PostToolUse.
  // Unlike folder scanning this works at arbitrary project depth. Never
  // trust the index itself, and refuse ambiguous current project candidates.
  const inspection = inspectRecentNativeGateProofs({
    cwd, startedAt: promptAt, indexRoot: gateIndexRoot,
  });
  const indexEntries = inspection.proofPaths.map(inspect);
  const indexed = indexEntries.map(x => x.options).filter(Boolean);
  const roots = new Set(indexed.map(x => x["source-root"]??x["project-root"]));
  const registered = roots.size === 1 ? indexed.map(x => x.proof) : [];
  if (diagnostic) {
    diagnostic.indexStatus = roots.size > 1 ? "INDEX_AMBIGUOUS_PROJECTS" :
      indexed.length ? "INDEX_PROOF_ACCEPTED" :
      (diagnostic.turnScopedDisjoint ? "INDEX_PROOF_ROOT_DISJOINT" : indexEntries.at(-1)?.rejection ?? inspection.status);
  }
  return orderProofSources({ registered, fallback, anchored, hinted })
    .map(x => inspect(x).options).filter(Boolean);
}

function latestUser(payload) {
  if (payload?.type === "user_message" && typeof payload.message === "string") return payload.message;
  if (payload?.type === "message" && payload.role === "user") {
    if (typeof payload.content === "string") return payload.content;
    if (Array.isArray(payload.content)) {
      return payload.content.filter((x) => x?.type === "input_text" || x?.type === "text")
        .map((x) => x.text ?? "").join("\n");
    }
  }
  return null;
}

export async function inspectTurnTranscript(file) {
  const report = { userPrompt: "", readsSkill: false, gateCommands: [], userBoundary: false, confidence: "NONE" };
  if (typeof file !== "string" || !existsSync(file) || statSync(file).size > MAX_LOG_BYTES) {
    return report;
  }
  for await (const line of createInterface({
    input: createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity,
  })) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const p = entry?.payload;
    if (entry.type === "event_msg" || entry.type === "response_item") {
      const next = latestUser(p);
      if (next !== null) {
        // Older skill mentions and gate calls cannot satisfy the latest turn.
        report.userBoundary = true;
        report.userPrompt = next;
        report.readsSkill = false;
        report.gateCommands = [];
        delete report.structuralRequired;
        continue;
      }
    }
    if (entry?.type !== "response_item" ||
        !["function_call", "custom_tool_call"].includes(p?.type)) continue;
    const command = getCommand(p);
    const tool = String(p?.name ?? p?.recipient ?? "");
    if (SKILL_PATH.test(command)) report.readsSkill = true;
    if (EXEC_TOOL.test(tool)) {
      const gate = gateCommand(command);
      if (gate) {
        report.gateCommands.push(gate.options);
        if (gate.requireStructural) report.structuralRequired = true;
      }
    }
  }
  report.confidence = report.userBoundary ? "TURN_SCOPED" : "NO_USER_BOUNDARY";
  return report;
}

export function decideStop(event, report, { home = homedir(), gateIndexRoot = defaultNativeGateIndexRoot() } = {}) {
  const allow = (reason, proofStatus = "NOT_CHECKED") => ({ continue: true, status: reason, proofStatus });
  if (!obj(event) || event.hook_event_name !== "Stop" ||
      typeof event.cwd !== "string" || typeof event.turn_id !== "string") return allow("INVALID_EVENT");
  if (!report.userBoundary) return allow("NO_TURN_BOUNDARY");
  const promptScope = classifyPrompt(report.userPrompt || "");
  const toolGate = report.gateCommands.length > 0 || report.structuralAttempt === true;
  const scope = report.designScope;
  if (scope?.decision === "pending" || (scope?.decision === "inspect" &&
      (report.projectPatched === true || report.modifying === true || promptScope.modifying || toolGate))) {
    const explanation = "design-with-ai: DESIGN_SCOPE_RECHECK_REQUIRED. Reconcile this turn with the active design scope. " +
      "Read the current verification contract; bind the actual affected routes and states before design edits. " +
      "Do not reuse a narrower baseline after a scope expansion. If the required scope or proof cannot be established, report NOT_VERIFIED.";
    const status = "DESIGN_SCOPE_RECHECK_REQUIRED";
    return event.stop_hook_active === true
      ? { continue: true, status, proofStatus: "NOT_CHECKED", systemMessage: explanation }
      : { decision: "block", status, proofStatus: "NOT_CHECKED", reason: explanation };
  }
  const boundScope = scope?.decision === "bound";
  const skillObserved = boundScope || report.explicit || promptScope.explicit || report.readsSkill;
  const modifying = boundScope || report.modifying === true || promptScope.modifying ||
    (skillObserved && report.projectPatched === true) || toolGate;
  const requireStructural = report.structuralRequired === true || promptScope.structuralRequired === true;
  const hints = Array.isArray(report.proofHints) ? report.proofHints : [];
  if (!modifying && !(skillObserved && hints.length)) return allow("READ_ONLY_OR_OUT_OF_SCOPE");
  if (!skillObserved && !toolGate) return allow("SKILL_NOT_OBSERVED");
  const cwd = resolve(event.cwd);
  const boundProject = boundScope ? scope.task.projectRoot : null;
  const boundWorktree = boundGitWorktree(cwd, boundProject);
  const nativeDiagnostic = {};
  const artifactOptions = nativeArtifactCandidates(cwd, home, report.promptAt,
    hints, gateIndexRoot, nativeDiagnostic, boundScope ? scope : null, boundWorktree);
  if (!modifying && !artifactOptions.some(x => hints.includes(x.proof)) &&
      nativeDiagnostic.turnScopedDisjoint !== true) return allow("READ_ONLY_OR_OUT_OF_SCOPE");
  const commands = orderStopCandidates(report.gateCommands, artifactOptions);
  let proofStatus = commands.length ? "NO_VALID_PROOF" : "NO_GATE_COMMAND";
  let turnScopedDisjoint = nativeDiagnostic.turnScopedDisjoint === true;
  // Any sign of a full workflow keeps its contract. Without the prompt time a
  // receipt cannot be tied to this turn. The compact route needs a Git project.
  const started = Date.parse(report.promptAt);
  const compactRoot = !boundScope && !requireStructural && !toolGate && !hints.length && !commands.length &&
    !report.fullWorkflow && !promptScope.fullWorkflow && Number.isFinite(started) ? repositoryRoot(cwd) : null;
  if (compactRoot) {
    const compact = currentCompactReceipt(compactRoot, { since: started });
    if (compact.status === "CURRENT") {
      if (compact.verdict === "COMPLETE") return allow("COMPACT_RECEIPT_CURRENT", "COMPACT_RECEIPT_CURRENT");
      if (/\bPARTIAL\b/i.test(event.last_assistant_message ?? "")) return allow("COMPACT_RECEIPT_CURRENT", "VERIFIED_INCOMPLETE");
      proofStatus = "INCOMPLETE_NOT_DISCLOSED";
    } else if (compact.status !== "MISSING") proofStatus = "COMPACT_RECEIPT_" + compact.status;
  }
  for (const options of commands) {
    const boundGit = isBoundGitProof(options, boundWorktree, cwd, home);
    const sourceRoot = boundGit ? null : options["source-root"] ??
      discoverNativeSourceRoot({ receipt: options.receipt, ledger: options.ledger });
    if (sourceRoot !== null && !(within(cwd,sourceRoot) || within(sourceRoot,cwd))) {
      if (report.gateCommands.includes(options)) turnScopedDisjoint = true;
      proofStatus = "WORKSPACE_SCOPE_MISMATCH";
      continue;
    }
    const proofCwd = boundGit && typeof options.ledger === "string" ?
      dirname(dirname(options.ledger)) : cwd;
    const canonicalLedger = boundGit ? join(boundProject, ".design-with-ai", "findings-ledger.json") :
      discoverProjectLedger(sourceRoot ?? cwd);
    const needsLedger = sourceRoot !== null || isGitProject(cwd);
    if (needsLedger && (!options.ledger ||
        (canonicalLedger && (boundGit ? !sameExistingPath(options.ledger, canonicalLedger) :
          resolve(options.ledger) !== resolve(canonicalLedger))) ||
        (sourceRoot === null && !canonicalLedger))) {
      proofStatus = "NO_VALID_PROOF";
      continue;
    }
    const raw = [options.receipt, options.baseline, options.ledger, options["render-evidence"],
      sourceRoot, options.proof].filter(Boolean);
    if (!raw.every((path) => localAllowed(path, cwd, home))) {
      proofStatus = "PATH_REJECTED";
      continue;
    }
    if (boundScope && !matchDesignScopeProof(scope, { baseline: options.baseline, sourceRoot: sourceRoot ?? (boundGit ? boundProject : cwd) })) {
      proofStatus = "DESIGN_SCOPE_BASELINE_MISMATCH";
      continue;
    }
    if (!isValidArtifact(options.proof)) {
      proofStatus = "PROOF_MISSING";
      continue;
    }
    let checked;
    try {
      checked = checkProof({
        receipt: options.receipt, baseline: options.baseline ?? null,
        ledger: options.ledger ?? null, renderEvidence: options["render-evidence"] ?? null,
        sourceRoot, checkProof: options.proof, workspaceCwd: proofCwd, requireStructural,
      });
    } catch {
      proofStatus = "PROOF_INVALID_OR_STALE";
      continue;
    }
    if (!checked.valid) {
      // The gate returns stable, privacy-safe issue codes alongside human
      // messages. Never downgrade a changed receipt/ledger/worktree to a
      // generic "invalid proof" diagnosis.
      if (checked.issueCodes?.includes('SURFACE_REVIEW_REQUIRED') && event.stop_hook_active !== true) {
        return {decision:'block',status:'SURFACE_REVIEW_REQUIRED',proofStatus:'SURFACE_REVIEW_REQUIRED',
          reason:'Inspect surfaceReview.leads in the current gate output. Follow the whole-window review in verification-contract.md. Confirm in context, record defects in receipt and ledger, repair authorized source and rerender the same state. Keep inaccessible states PARTIAL.'};
      }
      proofStatus = checked.issueCodes?.[0] ?? "PROOF_INVALID_OR_STALE";
      continue;
    }
    if (checked.processExitCode !== 0) {
      proofStatus = "VALIDATOR_NONZERO";
      continue;
    }
    // Native turn context prevents an older valid proof from being replayed
    // against a later design task. Legacy transcript-only runs lack this
    // timestamp and retain their previous conservative behavior.
    if (report.promptAt) {
      let finished;
      try {
        const proof = JSON.parse(readFileSync(options.proof, "utf8"));
        finished = Date.parse(proof.executedAt);
      } catch { finished = NaN; }
      const started = Date.parse(report.promptAt);
      if (!Number.isFinite(started) || !Number.isFinite(finished) ||
          finished < (boundScope ? Math.max(started, scope.task.at) : started - 1000)) {
        proofStatus = "PROOF_TOO_OLD";
        continue;
      }
    }
    if (checked.completionEligible) return checked.acceptanceMode==='LOCAL' ? allow('LOCAL_COMPLETE','LOCAL_COMPLETE') : allow("VERIFIED_COMPLETE", "VERIFIED_COMPLETE");
    if (["PARTIAL", "NOT_VERIFIED"].includes(checked.verdict) &&
        new RegExp("\\b" + checked.verdict + "\\b", "i").test(event.last_assistant_message ?? "")) {
      // A valid PARTIAL proof does not end an authorized IMPROVE task with
      // actionable findings. This hook requests only ONE continuation.
      if (event.stop_hook_active !== true && options.baseline) {
        try {
          const receipt = JSON.parse(readFileSync(options.receipt, "utf8"));
          const baseline = JSON.parse(readFileSync(options.baseline, "utf8"));
          const manifest = options["render-evidence"]
            ? JSON.parse(readFileSync(options["render-evidence"], "utf8")) : null;
          const attempts = Array.isArray(receipt.repairLoop?.attempts)
            ? receipt.repairLoop.attempts : [];
          const action = decideRepairLoop(receipt, baseline, {
            attempts, manifest, checkedProof: checked,
          });
          if (action.outcome === "CONTINUE" &&
              ["VERIFY_CURRENT", "REPAIR_SOURCE", "RERENDER", "RUN_GATES",
                "VERIFY_COVERAGE", "VERIFY_ACCEPTANCE"].includes(action.action)) {
            const evidenceFirst = ["VERIFY_COVERAGE", "VERIFY_ACCEPTANCE"].includes(action.action);
            return {
              decision: "block",
              status: "ACTIONABLE_PARTIAL_CONTINUATION",
              proofStatus: "VERIFIED_INCOMPLETE",
              reason: "design-with-ai: a valid PARTIAL proof does not finish this IMPROVE request. " +
                "Execute the autonomous repair loop now: " + action.action +
                (action.findingId ? " for existing finding " + action.findingId + ". " :
                  action.target ? " for evidence target " + action.target + ". " : ". ") +
                action.reason +
                (action.strategy === "REOPEN_PREMISE_IN_SCRATCH"
                  ? " Compare a revised premise in scratch before another source repair. Keep existing approval boundaries. "
                  : evidenceFirst
                  ? " Inspect current evidence first. Re-run the gate only after " +
                    "source, receipt, manifest, or other proof inputs actually change. " +
                    "Keep blocked or untestable states PARTIAL; never authorize dangerous " +
                    "process actions, elevation or DPI changes implicitly. "
                  : " Reinspect the actual UI, repair authorized source if observed, " +
                    "test and rerender the same state, then generate fresh proof when needed. ") +
                "Stop only on verified COMPLETE, real blocker, documented stall, or bounded iteration limit. " +
                "No unrelated features. This host Stop hook allows only one continuation.",
            };
          }
        } catch { /* Never infer an action from unavailable task evidence. */ }
      }
      return allow("VERIFIED_INCOMPLETE", "VERIFIED_INCOMPLETE");
    }
    proofStatus = "INCOMPLETE_NOT_DISCLOSED";
  }
  if (turnScopedDisjoint) {
    const explanation = "design-with-ai: WORKSPACE_SCOPE_MISMATCH. This turn referenced a gate artifact " +
      "outside this Codex session's workspace, so this Stop hook cannot " +
      "verify or certify it. Do not rerun the same gate, regenerate the receipt, " +
      "modify project Git metadata, or make unrelated UI edits to solve this. " +
      "Report the existing gate's own result honestly (PARTIAL remains PARTIAL " +
      "when applicable), state that the Stop hook has not independently " +
      "verified it, and open a Codex session with the target native project's " +
      "directory as its workspace before the next design iteration.";
    if (event.stop_hook_active === true) {
      return {
        continue: true,
        status: "WORKSPACE_SCOPE_MISMATCH",
        proofStatus,
        gateIndexStatus: nativeDiagnostic.indexStatus,
        systemMessage: explanation,
      };
    }
    return {
      decision: "block",
      status: "WORKSPACE_SCOPE_MISMATCH",
      proofStatus,
      gateIndexStatus: nativeDiagnostic.indexStatus,
      reason: explanation + " This host Stop hook allows only one guidance continuation.",
    };
  }
  if (event.stop_hook_active === true) {
    return {
      continue: true,
      status: "RETRY_LIMIT_NOT_VERIFIED",
      proofStatus,
      gateIndexStatus: nativeDiagnostic.indexStatus,
      systemMessage: "design-with-ai: the one automatic correction did not produce a current verified gate proof (" + proofStatus +
        "; native index: " + nativeDiagnostic.indexStatus + "). The result remains NOT_VERIFIED; do not treat a completion claim as tested.",
    };
  }
  return {
    decision: "block",
    status: "MISSING_VERIFIED_GATE_PROOF",
    proofStatus,
    gateIndexStatus: nativeDiagnostic.indexStatus,
    reason: "The current modifying design-with-ai turn has no verified iteration-gate proof (" + proofStatus +
      "; native index: " + nativeDiagnostic.indexStatus + "). " +
      (compactRoot ? "If this was a LOW or MEDIUM edit on the compact route, do not start a full workflow: " +
        "look at the running result, record it with scripts/change-receipt.mjs record and workflow compact as described in " +
        "references/change-receipt.md, and say PARTIAL in the final message if the receipt does. If that is not possible, " +
        "report NOT_VERIFIED. HIGH risk, a redesign or a new surface needs the full proof instead: " : "") +
      "Before finishing, write the iteration receipt and independent pre-edit baseline (if applicable), " +
      "initialize or locate the canonical .design-with-ai/findings-ledger.json in this project, import available earlier findings, then freeze a pre-edit snapshot. " +
      "Reconcile all old in-scope findings against the current receipt. " +
    (boundScope ? "Use the baseline and product root bound for this turn; any other scope cannot complete this task. " : "") +
      "For a native desktop project, use --source-root with the directory containing the canonical project-local ledger and .csproj or package.blood marker. Keep the ancestor .git untouched. " +
      "Any newly observed visual anomaly requires a stable open finding in the receipt and durable ledger, including in verification-only passes. " +
      "Run scripts/run-iteration-gate.mjs with --receipt, --baseline, --ledger, and a new --proof path. " +
      (requireStructural ? 'The observed structural route requires a v2 receipt and --require-structural; do not use a legacy proof. ' : '') +
      "Check the proof with --check-proof, inspect issueCodes, and report the actual exit code. " +
      "If UI source, receipt, baseline or ledger changed after that proof, rerun the gate with a NEW proof path after the final edit. " +
      "Do not invent a missing baseline. " +
      "If the work cannot be fully verified, use a truthful PARTIAL or NOT_VERIFIED receipt and final verdict. " +
      "Do not repeat unrelated UI edits. This hook allows only one automatic continuation.",
  };
}

export async function handleStop(event, { onDiagnostic, turnRoot, gateIndexRoot, preEditRoot } = {}) {
  let report = null;
  let result = { continue: true, status: "NOT_STOP" };
  let transcriptState = "NOT_CHECKED";
  try {
    if (!obj(event) || event.hook_event_name !== "Stop") return result;
    const phase = inspectPhaseForStop(event,preEditRoot?{root:preEditRoot}:{});
    if (phase) {
      const expected = phase.status;
      if(expected==="PRE_EDIT_OWNER_TURN_PENDING"||expected==="PRE_EDIT_OWNER_TURN_APPROVED"){
        const reason=expected==="PRE_EDIT_OWNER_TURN_PENDING"?"The trusted user prompt already approved the reviewed concept and requested implementation. Run dwa-handoff, prepare the exact owner record, run dwa-continue, then implement and verify in this turn. Do not ask the user to repeat the request.":"The exact user-approved concept is technically approved. Continue implementation and verification in this turn; do not ask for another prompt.";
        result=event.stop_hook_active===true?{continue:true,status:expected,proofStatus:"NOT_CHECKED",systemMessage:reason+" If blocked, disclose the actual incomplete state."}:{decision:"block",status:expected,proofStatus:"NOT_CHECKED",reason};
        return result;
      }
      const explanation = "design-with-ai: " + expected +
        ". This is a pre-implementation phase, not a completed design. Do not write production source or invent a final receipt. " +
        (expected === "PRE_EDIT_SOURCE_CHANGED" || expected === "PRE_EDIT_STATE_UNVERIFIED"
          ? "The external operator must inspect the source/phase blocker before continuing."
          : "Report actual concept evidence or concrete exploration blockers; the external operator reviews and approves before the implementation turn.");
      const message = event.last_assistant_message ?? "";
      const disclosed = message.includes(expected) || (expected === "PRE_EDIT_AWAITING_APPROVAL" && message.includes("PRE_EDIT_BLOCKED"));
      result = disclosed || event.stop_hook_active === true
        ? {continue:true,status:expected,proofStatus:"NOT_CHECKED",systemMessage:explanation}
        : {decision:"block",status:expected,proofStatus:"NOT_CHECKED",reason:explanation};
      return result;
    }
    // Prefer official UserPromptSubmit/PostToolUse turn records. The Codex
    // transcript_path is explicitly nullable and its format is not stable.
    report = readTurnContext(event, turnRoot === undefined ? {} : { root: turnRoot });
    if (report) {
      transcriptState = "NATIVE_TURN_EVENTS";
      result = decideStop(event, report, gateIndexRoot ? { gateIndexRoot } : {});
      return result;
    }
    const path = event.transcript_path;
    if (typeof path !== "string" || !isAbsolute(path) ||
        !localAllowed(path, resolve(event.cwd || process.cwd()), homedir())) {
      transcriptState = "UNAVAILABLE";
      result = { continue: true, status: "TRANSCRIPT_UNAVAILABLE" };
      return result;
    }
    try {
      report = await inspectTurnTranscript(path);
      transcriptState = report.userBoundary || report.confidence === "NO_USER_BOUNDARY"
        ? "SCANNED" : "UNAVAILABLE";
      result = decideStop(event, report, gateIndexRoot ? { gateIndexRoot } : {});
      return result;
    } catch {
      transcriptState = "SCAN_ERROR";
      result = { continue: true, status: "TRANSCRIPT_SCAN_ERROR" };
      return result;
    }
  } finally {
    // Diagnostic failures must never change a Stop decision or leak content.
    if (typeof onDiagnostic === "function") {
      try { onDiagnostic({ event, report, result, transcriptState }); } catch { /* best effort */ }
    }
  }
}

async function main() {
  try {
    let input = "";
    for await (const part of process.stdin) {
      input += part;
      if (input.length > 128 * 1024) throw new Error("Stop event input too large");
    }
    const event = JSON.parse(input);
    const output = await handleStop(event, { onDiagnostic: appendStopDiagnostic });
    // Only documented Codex hook response fields are sent to stdout.
    const result = output.decision === "block"
      ? { decision: "block", reason: output.reason }
      : { continue: true, ...(output.systemMessage ? { systemMessage: output.systemMessage } : {}) };
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch {
    // Fail open for malformed input rather than interrupting unrelated work.
    process.stdout.write('{"continue":true}\n');
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
