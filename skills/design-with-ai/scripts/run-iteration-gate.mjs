#!/usr/bin/env node
// Process-generated evidence that the existing iteration validator was run.
// Not a cryptographic attestation or proof that the browser behavior is correct.
import { MAX_ROUNDS, MAX_EVENTS } from './adaptive-rounds.mjs';
import { decideRepairLoop } from './repair-loop-controller.mjs';
import { inspectSurface } from './surface-review.mjs';
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { discoverProjectLedger, readLedger, verifyLedgerCoverage } from "./findings-ledger.mjs";
import { validateIterationReceipt } from './verify-iteration-receipt.mjs';
import { verifyStructuralAuthority } from './structural-authority.mjs';
import { snapshotProjectSource, snapshotRootedSource, discoverNativeSourceRoot, nativeReceiptFreshness, gitRoot } from "./project-source-snapshot.mjs";
import { snapshotDesktopCaptureFiles } from "./desktop-render-evidence.mjs";
import { recordNativeGateProof } from "./native-gate-proof-index.mjs";
import { inspectStateEvidence } from './state-render-evidence.mjs';

const structuralValidators = ['concept-png.mjs', 'concept-exploration.mjs', 'scene-concept-contract.mjs', 'concept-state-consistency.mjs', 'state-render-evidence.mjs', 'validate-design-decision.mjs', 'classify-design-risk.mjs', 'design-inventory.mjs', 'experience-review.mjs', 'structural-authority.mjs', 'reconcile-design-scope.mjs', 'run-iteration-gate.mjs'];

const here = dirname(fileURLToPath(import.meta.url));
const validator = resolve(here, "verify-iteration-receipt.mjs");
const ledgerValidator = resolve(here, "findings-ledger.mjs");
const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const populated = (v) => typeof v === "string" && v.trim().length > 0;
// Git on Windows can return the long name while the caller uses an 8.3 alias.
// Resolve both existing paths to the same filesystem identity, never a subtree.
function samePath(a,b){
  if(typeof a!=='string'||typeof b!=='string')return false;
  if(process.platform!=='win32')return resolve(a)===resolve(b);
  try{return realpathSync.native(a).toLowerCase()===realpathSync.native(b).toLowerCase();}catch{return false;}
}
function structuralGitRoot(receipt, effectiveRoot, cwd) {
  if(receipt?.schemaVersion!==2||receipt.surfaceKind==='DENSE_DESKTOP_MONITOR')return null;
  const root=gitRoot(effectiveRoot??cwd);
  if(root&&effectiveRoot&&!samePath(root,effectiveRoot))throw new Error('STRUCTURAL_SOURCE_SCOPE_INCOMPLETE: use the whole Git project, not a source subtree');
  if(root&&!samePath(gitRoot(cwd),root))throw new Error('WORKSPACE_SCOPE_MISMATCH: structural Git proof must run in its actual workspace');
  return root;
}
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function argsOf(argv) {
  if (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h")) return { help: true };
  const options = new Map();
  let requireStructural = false;
  for (let i = 0; i < argv.length; i += 2) {
    if (argv[i] === '--require-structural' && !requireStructural) { requireStructural = true; i--; continue; }
    if (!["--receipt", "--baseline", "--ledger", "--render-evidence", "--source-root", "--proof", "--check-proof"].includes(argv[i]) ||
        !populated(argv[i + 1]) || argv[i + 1].startsWith("--") ||
        options.has(argv[i])) {
      throw new Error("Usage: node run-iteration-gate.mjs --receipt <json> [--baseline <json>] [--ledger <project-ledger.json>] [--render-evidence <desktop-render.json>] [--source-root <project-dir>] --proof <out.json> OR --receipt <json> [--baseline <json>] [--ledger <project-ledger.json>] [--render-evidence <desktop-render.json>] [--source-root <project-dir>] --check-proof <proof.json>");
    }
    options.set(argv[i], resolve(argv[i + 1]));
  }
  if (!options.has("--receipt") || options.has("--proof") === options.has("--check-proof")) {
    throw new Error("Specify --receipt and exactly one of --proof or --check-proof");
  }
  return {
    requireStructural,
    receipt: options.get("--receipt"),
    baseline: options.get("--baseline") ?? null,
    ledger: options.get("--ledger") ?? null,
    renderEvidence: options.get("--render-evidence") ?? null,
    sourceRoot: options.get("--source-root") ?? null,
    proof: options.get("--proof") ?? null,
    checkProof: options.get("--check-proof") ?? null,
  };
}

function inputHash(path) {
  return path === null ? null : { path, sha256: hash(path) };
}

// A trusted protected caller supplies the pinned context; no author CLI flag grants it.
function authorityInputs(receipt,baseline,ledger,renderEvidence,renderScreens) {
  return {receiptSha256:receipt?.sha256??null,baselineSha256:baseline?.sha256??null,ledgerSha256:ledger?.sha256??null,
    renderEvidenceSha256:renderEvidence?.sha256??null,renderScreens:renderScreens??null};
}
function validateReviewedReceipt(receipt, baseline, ledger, renderEvidence, {authorityVerified=false,localEvidenceVerified=false}={}) {
  const data=JSON.parse(readFileSync(receipt,'utf8'));
  const prior=JSON.parse(readFileSync(baseline,'utf8'));
  const desktop=renderEvidence===null?null:JSON.parse(readFileSync(renderEvidence,'utf8'));
  const result=validateIterationReceipt(data,prior,desktop,{authorityVerified,localEvidenceVerified});
  const coverage=verifyLedgerCoverage(readLedger(ledger),prior,data);
  result.ledgerChecked=true;
  if(!coverage.valid){result.valid=false;result.problems.push(...coverage.problems);}
  return result;
}

function localReviewMatched(state,baselineHash,sourceRoot,ledger){
  return !!sourceRoot && !!ledger && !!baselineHash && state?.valid===true && state.status==='MATCHED' &&
    state.files.some(f=>f.kind==='FINDINGS_BASELINE'&&f.sha256===baselineHash) &&
    state.experienceReview?.status==='MATCHED' && state.experienceReview.verdict==='PASS' &&
    ['INDEPENDENT_REVIEW','HUMAN_REVIEW'].includes(state.experienceReview.mode) &&
    state.experienceReview.findings.length===0 && state.productTestEvidence?.status==='MATCHED';
}

export function runGate({ receipt, baseline = null, ledger = null, renderEvidence = null, sourceRoot = null, proof, workspaceCwd = process.cwd(), nativeGateIndexRoot = undefined, requireStructural = false, authorityContext = null }) {
  if (!populated(proof)) throw new Error("--proof output path is required");
  const receiptData = JSON.parse(readFileSync(resolve(receipt), "utf8"));
  if (requireStructural && receiptData?.schemaVersion !== 2) throw new Error('STRUCTURAL_RECEIPT_REQUIRED: structural receipt schemaVersion 2 required by caller');
  const autoRoot = sourceRoot === null && receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR"
    ? discoverNativeSourceRoot({ receipt, ledger }) : null;
  const effectiveRoot = sourceRoot !== null ? resolve(sourceRoot) : autoRoot;
  const projectRoot=structuralGitRoot(receiptData,effectiveRoot,workspaceCwd);
  const discovered = discoverProjectLedger(effectiveRoot ?? workspaceCwd);
  if (discovered && ledger === null) throw new Error("Project findings ledger exists; pass --ledger for durable coverage");
  if (discovered && ledger !== null && resolve(discovered) !== resolve(ledger)) {
    throw new Error("--ledger must select the canonical project findings ledger");
  }
  if (ledger !== null && baseline === null) throw new Error("Durable findings ledger requires --baseline");
  const outputPath = resolve(proof);
  const protectedPaths = [receipt, baseline, ledger, renderEvidence, validator, ledgerValidator].filter(Boolean).map((item) => resolve(item));
  if (protectedPaths.includes(outputPath)) throw new Error("Proof output must not overwrite the receipt, baseline, or validator");
  if (existsSync(outputPath)) throw new Error("Proof file already exists; use a fresh path per execution");
  if (receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" &&
      receiptData?.iterationVerdict === "COMPLETE" && effectiveRoot === null) {
    throw new Error("Desktop COMPLETE requires a trustworthy project source root (automatic .csproj detection or --source-root)");
  }
  const receiptInput = inputHash(resolve(receipt));
  const baselineInput = inputHash(baseline === null ? null : resolve(baseline));
  const scriptInput = inputHash(validator);
  const ledgerInput = inputHash(ledger === null ? null : resolve(ledger));
  const ledgerScriptInput = inputHash(ledgerInput ? ledgerValidator : null);
  const renderEvidenceInput = inputHash(renderEvidence === null ? null : resolve(renderEvidence));
  const desktopValidatorInput = inputHash(renderEvidenceInput ? resolve(here, "desktop-render-evidence.mjs") : null);
  const snapshotScriptInput = inputHash(resolve(here, "project-source-snapshot.mjs"));
  const ignored = [receipt, baseline, ledger, renderEvidence, proof].filter(Boolean);
  const projectSource = effectiveRoot === null
    ? snapshotProjectSource(workspaceCwd, { ignorePaths: ignored })
    : snapshotRootedSource(effectiveRoot, { ignorePaths: ignored });
  const structural = receiptData?.schemaVersion === 2;
  const stateEvidence = structural && receiptData.stateEvidence !== undefined
    ? inspectStateEvidence(resolve(receipt), receiptData, projectSource?.sha256,{findingsBaselineSha256:baselineInput?.sha256??null,ledgerPath:ledger}) : null;
  const structuralInputs = structural ? structuralValidators.map(name => inputHash(resolve(here,name))) : null;
  let renderScreens = null;
  if (renderEvidenceInput) {
    const evidence = JSON.parse(readFileSync(renderEvidenceInput.path, "utf8"));
    if (!projectSource || evidence.candidateSourceSha256 !== projectSource.sha256) {
      throw new Error("Desktop final render is not bound to the current Git source fingerprint");
    }
    const captures = snapshotDesktopCaptureFiles(renderEvidenceInput.path);
    if (!captures.valid) throw new Error("Desktop screenshot artifacts invalid: " + captures.problems.join("; "));
    renderScreens = captures.files;
  }
  const trustedMode = structural && receiptData.iterationVerdict === 'COMPLETE' && receiptData.gates?.experience === 'PASS' && authorityContext !== null;
  let authority = null;
  if(trustedMode){
    if(effectiveRoot===null || ledger===null || baseline===null) throw new Error('Authenticated structural COMPLETE requires explicit source, ledger and baseline');
    authority=verifyStructuralAuthority(authorityContext,authorityInputs(receiptInput,baselineInput,ledgerInput,renderEvidenceInput,renderScreens),stateEvidence);
    if(!authority.valid)throw new Error('Structural authority invalid: '+authority.problems.join('; '));
  }
  const localMode = structural && authorityContext===null && receiptData.gates?.experience==='PASS' && localReviewMatched(stateEvidence,baselineInput?.sha256,effectiveRoot??projectRoot,ledger);
  const inProcess = trustedMode || localMode;
  const command = inProcess ? null : [process.execPath, validator, "--receipt", receiptInput.path,
    ...(baselineInput ? ["--baseline", baselineInput.path] : []),
    ...(ledgerInput ? ["--ledger", ledgerInput.path] : []),
    ...(renderEvidenceInput ? ["--render-evidence", renderEvidenceInput.path] : [])];
  let result=null,validatorExitCode=null;
  if(inProcess) result=validateReviewedReceipt(receiptInput.path,baselineInput.path,ledgerInput.path,renderEvidenceInput?.path??null,{authorityVerified:trustedMode,localEvidenceVerified:localMode});
  else {
    const child=spawnSync(command[0],command.slice(1),{encoding:'utf8',shell:false,maxBuffer:4*1024*1024,timeout:30000,windowsHide:true});
    try{result=JSON.parse(child.stdout);}catch{/* CLI failure may not return JSON */}
    validatorExitCode=Number.isInteger(child.status)?child.status:2;
  }
  // A new proof cannot legitimize an old receipt written before the latest
  // native source change. This is a gate-level constraint, not a change to
  // the raw child validator's exit code.
  const nativeFreshness = receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" && effectiveRoot !== null
    ? nativeReceiptFreshness(receipt, effectiveRoot) : { valid: true };
  const staleReceipt = !nativeFreshness.valid;
  if (staleReceipt) {
    result = object(result) ? result : {};
    result.valid = false;
    result.problems = [
      ...(Array.isArray(result.problems) ? result.problems : []),
      "NATIVE_RECEIPT_STALE: current native source is newer than the final iteration receipt; reconcile findings after the last edit",
    ];
  }
  const reviewLedgerMissing = structural && stateEvidence?.experienceReview?.findings.length > 0 && ledger === null;
  if (reviewLedgerMissing) {
    result = object(result) ? result : {};
    result.valid = false;
    result.problems = [...(Array.isArray(result.problems) ? result.problems : []), 'REVIEW_FINDINGS_LEDGER_REQUIRED: reconcile review findings in the existing durable ledger'];
  }
  if (stateEvidence && !stateEvidence.valid) {
    result = object(result) ? result : {};
    result.valid = false;
    result.problems = [...(Array.isArray(result.problems) ? result.problems : []), ...stateEvidence.problems];
  }
  const surfaceReview = inspectSurface(receiptData, effectiveRoot ?? projectRoot);
  const reviewRequired = (surfaceReview.leads.length || surfaceReview.review?.issues.length) && receiptData.iterationVerdict === 'COMPLETE';
  if (reviewRequired && object(result)) {
    result.valid = false;
    result.problems = [...(result.problems ?? []), 'SURFACE_REVIEW_REQUIRED: inspect flagged captures and rerender before COMPLETE'];
  }
  const exitCode = reviewRequired || staleReceipt || reviewLedgerMissing || (stateEvidence && !stateEvidence.valid) ? 1 : inProcess ? (result?.valid===true?0:1) : validatorExitCode;
  const sourceAfterValidation = effectiveRoot === null
    ? snapshotProjectSource(workspaceCwd, { ignorePaths: ignored })
    : snapshotRootedSource(effectiveRoot, { ignorePaths: ignored });
  if (projectSource?.sha256 !== sourceAfterValidation?.sha256) {
    throw new Error("Project sources changed during gate execution; rerun after edits stop");
  }
  if (structural) {
    if (hash(receiptInput.path) !== receiptInput.sha256) throw new Error('Structural receipt changed during gate execution');
    if (stateEvidence?.valid) {
      const again = inspectStateEvidence(resolve(receipt), receiptData, sourceAfterValidation?.sha256,{findingsBaselineSha256:baselineInput?.sha256??null,ledgerPath:ledger});
      if (!again.valid || JSON.stringify(again) !== JSON.stringify(stateEvidence)) throw new Error('State evidence changed during gate execution');
    }
    if (structuralInputs.some(input => hash(input.path) !== input.sha256)) throw new Error('Structural validators changed during gate execution');
    if(inProcess){
      for(const input of [receiptInput,baselineInput,ledgerInput,renderEvidenceInput,scriptInput,ledgerScriptInput,desktopValidatorInput,snapshotScriptInput].filter(Boolean)) if(hash(input.path)!==input.sha256)throw new Error('Trusted validation input changed');
      if(renderEvidenceInput && JSON.stringify(snapshotDesktopCaptureFiles(renderEvidenceInput.path).files)!==JSON.stringify(renderScreens)) throw new Error('Trusted desktop captures changed');
      if(trustedMode){
        const again=verifyStructuralAuthority(authorityContext,authorityInputs(receiptInput,baselineInput,ledgerInput,renderEvidenceInput,renderScreens),stateEvidence);
        if(!again.valid || JSON.stringify(again)!==JSON.stringify(authority))throw new Error('Structural authority expired or changed during validation');
      }
    }
  }
  const sourceBoundWorktree = effectiveRoot === null && projectSource !== null
    ? projectRoot ?? gitRoot(workspaceCwd) : null;
  const proofProjectRoot = projectRoot ?? sourceBoundWorktree;
  const proofData = {
    schemaVersion: structural ? 3 : ledgerInput ? 2 : 1,
    ...(structural ? {stateEvidence, structuralValidators: structuralInputs} : {}),
    ...(trustedMode ? {validationMode:'TRUSTED_HOST_IN_PROCESS',authority} : localMode ? {validationMode:'LOCAL_EVIDENCE_IN_PROCESS'} : {}),
    generator: "design-with-ai/run-iteration-gate.mjs",
    executedAt: new Date().toISOString(),
    command,
    receipt: receiptInput,
    baseline: baselineInput,
    ledger: ledgerInput,
    renderEvidence: renderEvidenceInput,
    renderScreens,
    desktopValidator: desktopValidatorInput,
    validator: scriptInput,
    ledgerValidator: ledgerScriptInput,
    projectSource,
    surfaceReview,
    sourceRoot: effectiveRoot,
    ...(proofProjectRoot ? { projectRoot: proofProjectRoot } : {}),
    sourceRootMode: autoRoot !== null ? "AUTO_NATIVE" : effectiveRoot !== null ? "EXPLICIT" : "GIT_OR_UNBOUND",
    sourceSnapshotValidator: snapshotScriptInput,
    processExitCode: exitCode,
    validatorProcessExitCode: validatorExitCode,
    result: object(result) ? {
      valid: result.valid === true,
      verdict: result.verdict ?? null,
      baselineChecked: result.baselineChecked === true,
      ledgerChecked: result.ledgerChecked === true,
      desktopEvidenceChecked: result.desktopEvidenceChecked === true,
      problems: Array.isArray(result.problems) ? result.problems : [],
    } : null,
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(proofData, null, 2) + "\n", { flag: "wx" });
  // A private, bounded discovery hint is emitted by the actual gate process.
  // This works even when Code Mode does not forward its nested invocation to
  // Codex PostToolUse. It is NOT trusted as proof; Stop calls checkProof().
  const indexProjectRoot = effectiveRoot ?? sourceBoundWorktree;
  const canIndex = effectiveRoot === null || receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" ||
    samePath(effectiveRoot, discoverNativeSourceRoot({ receipt }));
  if (canIndex && indexProjectRoot !== null && ledgerInput && baselineInput) {
    recordNativeGateProof({ proofPath: outputPath, sourceRoot: indexProjectRoot,
      sourceMode: effectiveRoot === null ? "GIT_WORKTREE" : undefined, executedAt: proofData.executedAt },
      nativeGateIndexRoot === undefined ? {} : { indexRoot: nativeGateIndexRoot });
  }
  return { proofPath: outputPath, exitCode, proof: proofData };
}

export function checkProof({ receipt, baseline = null, ledger = null, renderEvidence = null, sourceRoot = null, checkProof: proofPath, workspaceCwd = process.cwd(), requireStructural = false, authorityContext = null }) {
  const issues = [];
  const fail = (x) => issues.push(x);
  const receiptData = (() => {
    try { return JSON.parse(readFileSync(resolve(receipt), "utf8")); }
    catch { return null; }
  })();
  const autoRoot = sourceRoot === null && receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR"
    ? discoverNativeSourceRoot({ receipt, ledger }) : null;
  const effectiveRoot = sourceRoot !== null ? resolve(sourceRoot) : autoRoot;
  let projectRoot=null;
  try { projectRoot=structuralGitRoot(receiptData,effectiveRoot,workspaceCwd); } catch(error) { fail(error.message); }
  const discovered = discoverProjectLedger(effectiveRoot ?? workspaceCwd);
  if (receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" && effectiveRoot !== null) {
    try {
      if (!nativeReceiptFreshness(receipt, effectiveRoot).valid) {
        fail("Native source is newer than the final iteration receipt");
      }
    } catch {
      fail("Native source-to-receipt chronology cannot be checked");
    }
  }
  if (discovered && ledger === null) fail("Project findings ledger present but not selected for proof verification");
  if (discovered && ledger !== null && resolve(discovered) !== resolve(ledger)) {
    fail("Proof selected a noncanonical findings ledger for the current project");
  }
  let evidence;
  try { evidence = JSON.parse(readFileSync(resolve(proofPath), "utf8")); }
  catch { return { valid: false, completionEligible: false, issues: ["Proof is missing or invalid JSON"], issueCodes: ["PROOF_MISSING"] }; }
  const structural = receiptData?.schemaVersion === 2;
  if (requireStructural && !structural) fail('STRUCTURAL_RECEIPT_REQUIRED: structural receipt schemaVersion 2 required by caller');
  const trustedMode = structural && receiptData.iterationVerdict==='COMPLETE' && receiptData.gates?.experience==='PASS' && authorityContext!==null;
  let authority=null;
  if(trustedMode && (effectiveRoot===null||ledger===null||baseline===null||evidence?.validationMode!=='TRUSTED_HOST_IN_PROCESS'))fail('Structural COMPLETE missing trusted source, ledger, baseline or validation mode');
  const localMode=structural && authorityContext===null && receiptData.gates?.experience==='PASS' && evidence?.validationMode==='LOCAL_EVIDENCE_IN_PROCESS';
  const inProcess=trustedMode||localMode;
  if(!trustedMode && (evidence?.authority!==undefined || (!localMode && evidence?.validationMode!==undefined)))fail('Structural COMPLETE cannot use author-selected authority');
  if (!object(evidence) || !(structural ? [3] : [1, 2]).includes(evidence.schemaVersion) ||
      evidence.generator !== "design-with-ai/run-iteration-gate.mjs") {
    fail("Unsupported proof format");
  }
  if (structural) {
    try {
      const currentValidators = structuralValidators.map(name => inputHash(resolve(here,name)));
      if (JSON.stringify(currentValidators) !== JSON.stringify(evidence?.structuralValidators)) fail('Structural validator inputs changed or missing');
    } catch { fail('Structural validator inputs unavailable'); }
    if (!inProcess && (receiptData.iterationVerdict === 'COMPLETE' || !['NOT_VERIFIED','REVISE'].includes(receiptData.gates?.experience))) fail('Structural COMPLETE or experience PASS requires current independent review and product evidence');
    if (receiptData.gates?.render === 'PASS' && !receiptData.stateEvidence) fail('Structural render PASS is missing state evidence');
  }
  if (!structural && (receiptData?.stateEvidence !== undefined || receiptData?.gates?.experience !== undefined)) fail('Structural claims require receipt schemaVersion 2');
  if (receiptData?.iterationVerdict !== evidence?.result?.verdict) fail('Recorded verdict differs from receipt');
  if(projectRoot!==null&&!samePath(evidence?.projectRoot??null,projectRoot)) fail("STRUCTURAL_SOURCE_SCOPE_INCOMPLETE: project root differs from proof");
  if (!structural && effectiveRoot === null && evidence?.projectRoot !== undefined) {
    try {
      if (!samePath(evidence.projectRoot, gitRoot(workspaceCwd))) fail("Git worktree root differs from proof");
    } catch { fail("Git worktree root unavailable"); }
  }
  if (effectiveRoot !== (evidence?.sourceRoot ?? null)) {
    fail("Source root differs from the recorded execution");
  }
  const expectedInputs = [
    ["receipt", resolve(receipt)],
    ["baseline", baseline === null ? null : resolve(baseline)],
    ["ledger", ledger === null ? null : resolve(ledger)],
    ["renderEvidence", renderEvidence === null ? null : resolve(renderEvidence)],
    ["desktopValidator", renderEvidence === null ? null : resolve(here, "desktop-render-evidence.mjs")],
    ["validator", validator],
    ["ledgerValidator", ledger === null ? null : ledgerValidator],
    ["sourceSnapshotValidator", resolve(here, "project-source-snapshot.mjs")],
  ];
  for (const [key, path] of expectedInputs) {
    const stored = evidence?.[key];
    if (path === null) {
      if (stored !== null && stored !== undefined) fail("Proof " + key + " does not match the selected run");
      continue;
    }
    if (!object(stored) || stored.path !== path) {
      fail(key + " path differs from proof");
      continue;
    }
    let actualHash;
    try { actualHash = hash(path); }
    catch { fail(key + " input is not readable"); continue; }
    if (stored.sha256 !== actualHash) fail(key + " changed after the recorded execution");
  }
  if (renderEvidence !== null) {
    try {
      const currentScreens = snapshotDesktopCaptureFiles(renderEvidence);
      if (!currentScreens.valid ||
          JSON.stringify(currentScreens.files) !== JSON.stringify(evidence?.renderScreens)) {
        fail("Desktop screenshots changed or are missing after the recorded execution");
      }
    } catch { fail("Desktop screenshots changed or are missing after the recorded execution"); }
  }
  // The worktree snapshot is checked after the validator and again on every
  // --check-proof / Stop. It captures changes after a previous green PARTIAL.
  try {
    const ignorePaths = [receipt, baseline, ledger, renderEvidence, proofPath].filter(Boolean);
    const current = effectiveRoot === null
      ? snapshotProjectSource(workspaceCwd, { ignorePaths })
      : snapshotRootedSource(effectiveRoot, { ignorePaths });
    const saved = evidence?.projectSource;
    if (structural) {
      const state = receiptData.stateEvidence !== undefined ? inspectStateEvidence(resolve(receipt), receiptData, current?.sha256,{findingsBaselineSha256:baseline===null?null:hash(resolve(baseline)),ledgerPath:ledger}) : null;
      if ((state && !state.valid) || JSON.stringify(state) !== JSON.stringify(evidence?.stateEvidence)) fail('State evidence changed, missing or invalid after recorded execution');
      if (state?.experienceReview?.findings.length > 0 && ledger === null) fail('Review findings require the durable ledger');
      if(localMode&&!localReviewMatched(state,baseline===null?null:hash(resolve(baseline)),effectiveRoot??projectRoot,ledger))fail('Structural COMPLETE local review, frozen baseline, source or product evidence missing');
      if(trustedMode){
        authority=verifyStructuralAuthority(authorityContext,authorityInputs(inputHash(resolve(receipt)),inputHash(baseline===null?null:resolve(baseline)),inputHash(ledger===null?null:resolve(ledger)),inputHash(renderEvidence===null?null:resolve(renderEvidence)),renderEvidence===null?null:snapshotDesktopCaptureFiles(renderEvidence).files),state);
        if(!authority.valid || JSON.stringify(authority)!==JSON.stringify(evidence?.authority))fail('Structural COMPLETE authority invalid, stale or not enrolled');
      }
    }
    if (renderEvidence !== null) {
      try {
        const render = JSON.parse(readFileSync(resolve(renderEvidence), "utf8"));
        if (!current || render.candidateSourceSha256 !== current.sha256) {
          fail("Desktop render is stale against the current project source");
        }
      } catch { fail("Desktop render manifest cannot be verified"); }
    }
    if (current === null && saved !== null && saved !== undefined) {
      fail("Project source fingerprint unavailable");
    } else if (current !== null && (!object(saved) ||
        saved.schemaVersion !== 1 || typeof saved.sha256 !== "string")) {
      fail("Project source snapshot missing");
    } else if (current !== null && (saved.sha256 !== current.sha256 ||
        saved.fileCount !== current.fileCount)) {
      fail("Project source changed after the recorded execution");
    }
  } catch {
    fail("Project source fingerprint unavailable");
  }
  const cmd = evidence?.command;
  const expected = [process.execPath, validator, "--receipt", resolve(receipt),
    ...(baseline ? ["--baseline", resolve(baseline)] : []),
    ...(ledger ? ["--ledger", resolve(ledger)] : []),
    ...(renderEvidence ? ["--render-evidence", resolve(renderEvidence)] : [])];
  if (inProcess ? cmd!==null || evidence?.validatorProcessExitCode!==null : !Array.isArray(cmd) || cmd.length!==expected.length || cmd.some((v,i)=>v!==expected[i])) fail('Validator command differs from recorded inputs');
  if (!Number.isInteger(evidence?.processExitCode) ||
      ![0, 1, 2].includes(evidence.processExitCode)) fail("Missing or invalid process exit code");
  if (!object(evidence?.result)) fail("No validator JSON result recorded");
  if (evidence?.processExitCode === 0 && evidence?.result?.valid !== true) {
    fail("Recorded successful process exit contradicts validator result");
  }
  if (evidence?.processExitCode !== 0 && evidence?.result?.valid === true) {
    fail("Recorded nonzero process exit contradicts passing result");
  }
  if (baseline !== null && evidence?.result?.baselineChecked !== true) {
    fail("Baseline verification was not confirmed");
  }
  if (receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" &&
      evidence?.result?.verdict === "COMPLETE" && effectiveRoot === null) {
    fail("Desktop COMPLETE missing trusted source root");
  }
  if (receiptData?.surfaceKind === "DENSE_DESKTOP_MONITOR" &&
      evidence?.result?.verdict === "COMPLETE" &&
      (renderEvidence === null || evidence?.result?.desktopEvidenceChecked !== true)) {
    fail("Dense desktop monitor COMPLETE is missing final render validation");
  }
  if (ledger !== null && (![2, 3].includes(evidence?.schemaVersion) || evidence?.result?.ledgerChecked !== true)) {
    fail("Durable ledger verification was not confirmed");
  }
  // Re-run the actual validator for a claimed successful execution. A
  // recorded exit code and freshly edited hashes cannot waive receipt/ledger
  // semantics. This is not a trusted observation of runtime behavior.
  if (issues.length === 0 && evidence?.processExitCode === 0) {
    let actual,validationFailed=false;
    try{
      if(inProcess)actual=validateReviewedReceipt(resolve(receipt),resolve(baseline),resolve(ledger),renderEvidence===null?null:resolve(renderEvidence),{authorityVerified:trustedMode,localEvidenceVerified:localMode});
      else{
        const child=spawnSync(expected[0],expected.slice(1),{encoding:'utf8',shell:false,windowsHide:true,timeout:30000,maxBuffer:4*1024*1024});
        validationFailed=!!child.error||child.status!==0;
        actual=JSON.parse(child.stdout);
      }
    }catch{validationFailed=true;}
    if (validationFailed || actual?.valid !== true || actual.verdict !== evidence.result.verdict ||
        ['baselineChecked','ledgerChecked','desktopEvidenceChecked'].some(k => (actual[k]===true) !== (evidence.result[k]===true))) {
      fail('Independent receipt validation failed or differs from recorded success');
    }
    for (const [key,path] of expectedInputs) if (path !== null) {
      try { if (hash(path)!==evidence[key]?.sha256) fail(key+' changed during independent receipt validation'); }
      catch { fail(key+' input is not readable'); }
    }
    try {
      const ignorePaths=[receipt,baseline,ledger,renderEvidence,proofPath].filter(Boolean);
      const current=effectiveRoot===null?snapshotProjectSource(workspaceCwd,{ignorePaths}):snapshotRootedSource(effectiveRoot,{ignorePaths});
      if ((current?.sha256??null)!==(evidence.projectSource?.sha256??null)) fail('Project source changed during independent receipt validation');
      if (structural && JSON.stringify(structuralValidators.map(name=>inputHash(resolve(here,name))))!==JSON.stringify(evidence.structuralValidators)) fail('Structural validator inputs changed during independent receipt validation');
      if (structural && receiptData.stateEvidence !== undefined) {
        const state=inspectStateEvidence(resolve(receipt),receiptData,current?.sha256,{findingsBaselineSha256:baseline===null?null:hash(resolve(baseline)),ledgerPath:ledger});
        if (!state.valid || JSON.stringify(state)!==JSON.stringify(evidence.stateEvidence)) fail('State evidence changed during independent receipt validation');
        if(trustedMode){
          const again=verifyStructuralAuthority(authorityContext,authorityInputs(inputHash(resolve(receipt)),inputHash(resolve(baseline)),inputHash(resolve(ledger)),inputHash(renderEvidence===null?null:resolve(renderEvidence)),renderEvidence===null?null:snapshotDesktopCaptureFiles(renderEvidence).files),state);
          if(!again.valid || JSON.stringify(again)!==JSON.stringify(authority))fail('Structural COMPLETE authority changed or expired during independent validation');
        }
      }
      if (renderEvidence!==null) {
        const screenshots=snapshotDesktopCaptureFiles(renderEvidence);
        if (!screenshots.valid || JSON.stringify(screenshots.files)!==JSON.stringify(evidence.renderScreens)) fail('Desktop screenshots changed during independent receipt validation');
      }
    } catch { fail('Independent receipt validation input recheck failed'); }
  }
  const surfaceReview = inspectSurface(receiptData, effectiveRoot ?? projectRoot);
  if (JSON.stringify(surfaceReview) !== JSON.stringify(evidence?.surfaceReview ?? {scans:[],leads:[]})) {
    fail('Desktop screenshots changed or surface review missing');
  }
  if ((surfaceReview.leads.length || surfaceReview.review?.issues.length) && evidence?.result?.verdict === 'COMPLETE') fail('SURFACE_REVIEW_REQUIRED');
  if (evidence?.result?.verdict === 'COMPLETE') {
    for (const code of surfaceReview.review?.issues ?? []) fail(code);
  }
  const completionEligible = issues.length === 0 &&
    evidence.processExitCode === 0 &&
    evidence.result?.valid === true &&
    evidence.result?.verdict === "COMPLETE";
  const issueCodes = [...new Set(issues.map((message) => {
    if (surfaceReview.review?.issues.includes(message)) return message;
    if (message === 'SURFACE_REVIEW_REQUIRED') return message;
    if (/^Native source is newer/.test(message)) return "NATIVE_RECEIPT_STALE";
    if (/^Native source-to-receipt/.test(message)) return "SOURCE_CHRONOLOGY_UNAVAILABLE";
    if (/^receipt changed after/.test(message)) return "RECEIPT_CHANGED";
    if (/^renderEvidence changed after/.test(message)) return "RENDER_EVIDENCE_CHANGED";
    if (/^baseline changed after/.test(message)) return "BASELINE_CHANGED";
    if (/^ledger changed after/.test(message)) return "LEDGER_CHANGED";
    if (/^Project source changed after/.test(message)) return "WORKTREE_CHANGED";
    if (/^Source root differs/.test(message)) return "PATH_MISMATCH";
    if (/^Desktop COMPLETE missing trusted source root/.test(message)) return "WORKTREE_UNBOUND";
    if (/^Desktop screenshots changed|^State evidence changed/.test(message)) return "RENDER_ARTIFACT_CHANGED";
    if (/^STRUCTURAL_RECEIPT_REQUIRED/.test(message)) return 'STRUCTURAL_RECEIPT_REQUIRED';
    if (/^Independent receipt validation/.test(message)) return 'RECEIPT_REVALIDATION_FAILED';
    if (/^Structural validator/.test(message)) return 'VALIDATOR_CHANGED';
    if (/^Structural COMPLETE/.test(message)) return 'REVIEW_REQUIRED';
    if (/^Structural render PASS/.test(message)) return 'MISSING_STATE';
    if (/^Desktop render/.test(message)) return "RENDER_SOURCE_STALE";
    if (/^Project source snapshot missing/.test(message)) return "WORKTREE_UNBOUND";
    if (/^Project source fingerprint unavailable/.test(message)) return "WORKTREE_UNAVAILABLE";
    if (/^(validator|ledgerValidator|sourceSnapshotValidator) changed after/.test(message)) {
      return "VALIDATOR_CHANGED";
    }
    if (/not readable/.test(message)) return "INPUT_UNREADABLE";
    if (/path differs|does not match|noncanonical/.test(message)) return "PATH_MISMATCH";
    return "PROOF_INVALID";
  }))];
  const report = {
    valid: issues.length === 0,
    completionEligible,
    ...(structural?{acceptanceMode:trustedMode?'PROTECTED': 'LOCAL',protectedAcceptance:issues.length===0&&authority?.valid&&completionEligible?'VERIFIED':'NOT_VERIFIED'}:{}),
    sourceBound: object(evidence?.projectSource) && typeof evidence.projectSource.sha256 === "string",
    issueCodes,
    surfaceReview,
    ...(structural ? {stateEvidenceStatus: evidence?.stateEvidence?.status ?? 'NOT_VERIFIED', preEditAuthority: issues.length===0&&authority?.valid?'VERIFIED_BY_PINNED_SIGNERS':'UNVERIFIED', experienceReview: issues.length===0 ? (authority?.valid ? {...evidence.stateEvidence.experienceReview,authority:'VERIFIED_BY_PINNED_SIGNERS'} : evidence?.stateEvidence?.experienceReview ?? null) : null, ...(issues.length===0&&authority?.valid?{authority}:{})} : {}),
    processExitCode: evidence?.processExitCode ?? null,
    verdict: evidence?.result?.verdict ?? null,
    issues,
    limitation: "This verifies process-output consistency and input freshness, not proof integrity against a malicious author, actual agent adoption, or runtime UI correctness.",
  };
  if(report.valid && baseline && receiptData) {
    const load=p=>JSON.parse(readFileSync(p,'utf8'));
    const prior=load(baseline);
    if(prior.intent==='IMPROVE') report.repairLoop=decideRepairLoop(receiptData,prior,{
      attempts:receiptData.repairLoop?.attempts ?? [], manifest:renderEvidence?load(renderEvidence):null,checkedProof:report
    });
  }
  return report;
}

// The agent supplies the next verified build. No project-provided command
// or reviewer text is ever executed. The baseline stays pinned across rounds.
export async function driveRepairLoop(initial, advance, limit=MAX_ROUNDS) {
  if(!Number.isInteger(limit)||limit<1||limit>MAX_ROUNDS) throw Error('Invalid loop budget');
  let report=initial, repairs=0;
  for(let i=0;;i++) {
    if(!report?.valid) return {outcome:'INVALID',reason:'Proof missing, invalid or stale'};
    if(report.completionEligible && report.verdict==='COMPLETE') return {outcome:'COMPLETE'};
    const next=report.repairLoop;
    if(!next || next.outcome==='COMPLETE') return {outcome:'INVALID',reason:'Missing eligible repair decision'};
    if(next.outcome!=='CONTINUE') return next;
    if(i>=MAX_EVENTS) return {outcome:'STOP_STALLED',attempts:i,reason:'Repeated proof actions without completion'};
    repairs=Math.max(repairs,next.rounds ?? 0);
    if(next.action==='REPAIR_SOURCE' && repairs++>=limit)
      return {outcome:'STOP_LIMIT',attempts:i,reason:'Report PARTIAL with unresolved IDs'};
    report=await advance(next,i+1);
  }
}

async function follow(options) {
  if(!options.checkProof || !options.baseline) throw Error('--follow requires --baseline and --check-proof');
  const {createInterface}=await import('node:readline');
  const input=createInterface({input:process.stdin,terminal:false});
  const lines=input[Symbol.asyncIterator]();
  const baselineHash=hash(options.baseline), seen=new Set([resolve(options.checkProof)]);
  const emit=x=>process.stdout.write(JSON.stringify(x)+'\n');
  try {
    const result=await driveRepairLoop(checkProof(options),async (action,cycle)=>{
      emit({cycle,...action});
      const line=await lines.next();
      if(line.done || !line.value.trim()) return null;
      const path=resolve(line.value.trim());
      if(seen.has(path)||hash(options.baseline)!==baselineHash) return null;
      seen.add(path);
      return checkProof({...options,checkProof:path});
    });
    emit(result);
    process.exitCode=result.outcome==='COMPLETE'?0:result.outcome==='INVALID'?2:1;
  } finally {input.close();}
}

async function main() {
  try {
    const argv=process.argv.slice(2);
    const loop=argv[0]==='--follow';
    const options=argsOf(loop?argv.slice(1):argv);
    if(loop) return await follow(options);
    if (options.help) {
      process.stdout.write("Usage: node run-iteration-gate.mjs --receipt <json> [--baseline <json>] [--ledger <json>] [--source-root <native-project-dir>] [--require-structural] --proof <out.json>\n   or: node run-iteration-gate.mjs --receipt <json> [--baseline <json>] [--ledger <json>] [--source-root <native-project-dir>] --check-proof <proof.json>\n");
      return;
    }
    if (options.checkProof !== null) {
      const report = checkProof(options);
      process.stdout.write(JSON.stringify(report, null, 2) + "\n");
      if (!report.valid || !report.completionEligible) process.exitCode = 1;
      return;
    }
    const result = runGate(options);
    if(result.exitCode===0 && options.baseline && result.proof.result?.verdict!=='COMPLETE') {
      const decision=checkProof({...options,checkProof:result.proofPath}).repairLoop;
      if(decision?.outcome==='CONTINUE') process.stderr.write('DWA CONTINUE in this turn: '+decision.action+' '+(decision.findingId??decision.target??'')+'; do not hand off. Run --check-proof for details.\n');
    }
    process.stdout.write(JSON.stringify({
      proofPath: result.proofPath,
      surfaceReview: result.proof.surfaceReview,
      processExitCode: result.exitCode,
      verdict: result.proof.result?.verdict ?? null,
      valid: result.proof.result?.valid === true,
      ...(result.proof.schemaVersion === 3 ? {acceptanceMode:'LOCAL',protectedAcceptance:'NOT_VERIFIED',stateEvidenceStatus: result.proof.stateEvidence?.status ?? 'NOT_VERIFIED', preEditAuthority: 'UNVERIFIED', experienceReviewStatus: result.proof.stateEvidence?.experienceReview?.status ?? 'MISSING'} : {}),
    }, null, 2) + "\n");
    process.exitCode = result.exitCode;
  } catch (error) {
    process.stderr.write("Cannot run design iteration gate: " + error.message + "\n");
    process.exitCode = 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
