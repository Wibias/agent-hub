#!/usr/bin/env node
// An actionable, platform-neutral DWA next-step controller.
// This decides what the executing agent must DO next. It does not edit the
// target, authenticate pixels, invent source evidence, or launch unapproved tools.
import { MAX_ROUNDS, MAX_EVENTS, assessRounds } from './adaptive-rounds.mjs';
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { isDesktopCoverageTarget, planDesktopCoverage } from "./desktop-coverage-plan.mjs";

const open = new Set(["PERSISTS", "REGRESSED", "IMPROVED_BUT_OPEN", "UNVERIFIED", "DEFERRED"]);
const observedStates = new Set(["PERSISTS", "REGRESSED", "IMPROVED_BUT_OPEN"]);
const priority = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const filled = x => typeof x === "string" && x.trim().length > 0;
const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
const items = x => Array.isArray(x) ? x : [];
const validAction = new Set(["REPAIR_SOURCE", "VERIFY_CURRENT", "RERENDER", "RUN_GATES",
  "VERIFY_COVERAGE", "VERIFY_ACCEPTANCE"]);

function isObserved(id, receipt, manifest) {
  return items(receipt.currentRuntimeFailures).some(x => x?.findingId === id && x?.observed === true && filled(x?.evidenceRef)) ||
    items(receipt.currentVisualObservations).some(x => x?.findingId === id && x?.observed === true) ||
    items(receipt.visualCarryoverReviews).some(x => x?.findingId === id && x?.status === "OBSERVED") ||
    items(receipt.findings).some(x => x?.id === id && x.reassessment?.observed === true) ||
    items(manifest?.captures).some(c =>
      Object.entries(c?.renderInspection?.findingRefs ?? {}).some(([flag, ref]) =>
        ref === id && c.renderInspection[flag] === true));
}
function blockedAction(id, receipt) {
  return items(receipt.persistentRepairActions).find(x =>
    x?.findingId === id && x.action === "BLOCKED" &&
    filled(x.blocker) && filled(x.nextStep) && filled(x.evidenceRef));
}
function recentUnverifiedBlock(id, receipt) {
  return items(receipt.visualCarryoverReviews).find(x =>
    x?.findingId === id && x?.status === "NOT_VERIFIED" &&
    filled(x.reason) && filled(x.evidenceRef) && filled(x.nextStep));
}
const conceptLenses = new Set(["PURPOSE", "COMPOSITION", "SPECIFICITY", "MOTION_SPATIAL", "PRODUCT_FIT", "ASSET_CRAFT"]);
const useLenses = new Set(["HIERARCHY", "CONTAINMENT", "DENSITY", "TYPOGRAPHY", "INTERACTION", "ACCESSIBILITY"]);
function reviewSuggestsPremiseProblem(issue, pending, proof) {
  const review = proof?.experienceReview;
  if (proof?.valid !== true || review?.status !== "MATCHED" ||
      !["INDEPENDENT_REVIEW", "HUMAN_REVIEW"].includes(review.mode)) return false;
  const actionable = new Set(pending.filter(f => f.seen && f.severity <= 1).map(f => f.id));
  const findings = items(review.findings).filter(f => actionable.has(f.id));
  const current = findings.find(f => f.id === issue.id);
  if (!current || !filled(current.stateId)) return false;
  return findings.some(f => f.id !== current.id && f.stateId === current.stateId &&
    ((conceptLenses.has(current.lens) && useLenses.has(f.lens)) ||
     (useLenses.has(current.lens) && conceptLenses.has(f.lens))));
}

function changedSourceAndRender(a) {
  return ["PASS", "REVISE"].includes(a.result) &&
    filled(a.sourceBefore) && filled(a.sourceAfter) && a.sourceBefore !== a.sourceAfter &&
    filled(a.renderBefore) && filled(a.renderAfter) && a.renderBefore !== a.renderAfter;
}

function repeatedRealRevision(id, attempts) {
  const last = passesFor(id, attempts).filter(a => a.action === "REPAIR_SOURCE").slice(-2);
  return last.length === 2 && last.every(a => a.result === "REVISE" && changedSourceAndRender(a)) &&
    last[0].sourceAfter !== last[1].sourceAfter && last[0].renderAfter !== last[1].renderAfter;
}

function alternatingMaterialRegression(issue, receipt, old, attempts) {
  if (issue.disposition !== "REGRESSED") return false;
  const route = old.get(issue.id)?.route ?? issue.route;
  if (!filled(route)) return false;
  const last = attempts.filter(a => a.action === "REPAIR_SOURCE").slice(-2);
  if (last.length !== 2 || !last.every(changedSourceAndRender) ||
      last[0].findingId === last[1].findingId ||
      last[1].findingId === issue.id ||
      last[0].sourceAfter !== last[1].sourceBefore ||
      last[0].sourceAfter === last[1].sourceAfter ||
      last[0].renderAfter === last[1].renderAfter) return false;
  return last.every(a => {
    const finding = receipt.findings.find(f => f?.id === a.findingId);
    const prior = old.get(a.findingId);
    return finding && (prior?.route ?? finding.route) === route &&
      (priority[prior?.priority ?? finding.priority] ?? 2) <= 1;
  });
}

function passesFor(id, attempts) {
  return attempts.filter(x => x.findingId === id);
}
function next(phase, finding, why, extra = {}) {
  return {
    outcome: "CONTINUE", action: phase,
    findingId: finding?.id ?? null,
    acceptance: finding?.acceptance ?? null,
    reason: why,
    ...extra,
  };
}

/**
 * Pure decision function. The agent executes the action, appends an honest
 * attempt and re-invokes this function after re-render/testing; the function
 * does not replace Codex or any other host agent.
 *
 * Each attempt is {findingId, action, sourceBefore, sourceAfter,
 * renderBefore, renderAfter, result}, where result is PASS|REVISE|BLOCKED.
 * Source/render identities are actual evidence fingerprints, not fabricated.
 * The history is advisory for boundedness, never a proof of source repair.
 */
export function decideRepairLoop(receipt, baseline, {
  attempts = [], manifest = null, checkedProof = null, maxCycles = MAX_ROUNDS,
} = {}) {
  if (!object(receipt) || !Array.isArray(receipt.findings) ||
      !object(baseline) || !Array.isArray(baseline.findings) ||
      !Array.isArray(attempts) || !Number.isInteger(maxCycles) ||
      maxCycles < 1 || maxCycles > MAX_ROUNDS ||
      attempts.some(a => !object(a) || !validAction.has(a.action) ||
        !["PASS", "REVISE", "BLOCKED"].includes(a.result) ||
        (a.action === "VERIFY_COVERAGE" ? !isDesktopCoverageTarget(a.target) :
          a.action === "VERIFY_ACCEPTANCE" ? a.target !== "ACCEPTANCE:FINAL" :
            !filled(a.findingId)))) {
    return { outcome: "INVALID", reason: "Need actual receipt, frozen baseline, and structured bounded attempts" };
  }
  if (baseline.intent !== "IMPROVE") {
    return { outcome: "OUT_OF_SCOPE", reason: "Only authorized improve-existing runs use the automatic repair loop" };
  }
  if (receipt.iterationVerdict === "COMPLETE" && checkedProof?.completionEligible === true) {
    return { outcome: "COMPLETE", reason: "All required product gates passed with a verified final proof" };
  }
  const state = assessRounds(attempts,receipt.findings);
  const meta = { rounds:state.rounds, attempts:attempts.length, best:state.best,
    deferred:[...state.deferred], regression:state.regression };
  if (attempts.length >= MAX_EVENTS) return { ...meta, outcome:'STOP_STALLED',
    reason:'Evidence action safeguard reached. Diagnose repeated checks and report PARTIAL.' };
  const decision = selectAction(receipt,baseline,attempts,manifest,checkedProof,state);
  if (decision.action === 'REPAIR_SOURCE' && state.rounds >= maxCycles)
    return {...meta,outcome:'STOP_LIMIT',remaining:receipt.findings.filter(f=>open.has(f.disposition)).map(f=>f.id),
      reason:'Repair round budget exhausted. Preserve best verified state and report PARTIAL.'};
  if (decision.action === 'REPAIR_SOURCE' &&
      (state.streak.get(decision.findingId) >= 2 || state.regression ||
       receipt.findings.some(f=>f.id===decision.findingId && f.disposition==='REGRESSED'))) {
    if (state.streak.get(decision.findingId) >= 2) decision.strategy ??= 'CHANGE_STRATEGY';
    decision.freshReviewer = true;
    decision.reason = 'Diagnose regression or stagnation against the best matched checkpoint. Change approach and obtain a fresh blind review. '+decision.reason;
  }
  return {...meta,...decision};
}

function selectAction(receipt,baseline,attempts,manifest,checkedProof,state) {
  const old = new Map(baseline.findings.map((x, i) => [x.id, { ...x, order: i }]));
  const issues = receipt.findings.filter(f => object(f) && filled(f.id) &&
    open.has(f.disposition));
  const ranked = issues.map((f, i) => {
    const prev = old.get(f.id);
    return { ...f, severity: priority[prev?.priority ?? f.priority] ?? 2,
      order: prev?.order ?? baseline.findings.length + i,
      seen: isObserved(f.id, receipt, manifest) };
  }).sort((a, b) => a.severity - b.severity || Number(b.seen) - Number(a.seen) || a.order - b.order);

  const pending = [];
  for (const issue of ranked) {
    if (blockedAction(issue.id, receipt)) continue;
    if (!issue.seen && recentUnverifiedBlock(issue.id, receipt)) continue;
    const last = passesFor(issue.id,attempts).at(-1);
    if (!state.deferred.has(issue.id) || (last?.action === 'REPAIR_SOURCE' &&
        (!last.renderAfter || last.renderAfter === last.renderBefore))) pending.push(issue);
  }
  const lead = items(checkedProof?.surfaceReview?.leads).find(l => !l.repairId);
  const repairIds = new Set(items(checkedProof?.surfaceReview?.leads).map(l => l.repairId).filter(Boolean));
  pending.sort((a,b) => Number(repairIds.has(b.id))-Number(repairIds.has(a.id)));
  const critique = checkedProof?.surfaceReview?.review;
  // Follow the actual blind critique to an OPEN, inspected view. Old resolved
  // entries often precede it in addressedFindingIds (historical regression).
  if (!lead && !repairIds.size && critique?.issues?.includes('DESIGN_REWORK_REQUIRED')) {
    const peer=receipt.designReview?.independent;
    const target=pending.find(f=>f.kind==='VISUAL' && observedStates.has(f.disposition) &&
      filled(f.after?.ref) && f.after.ref===peer?.weakestRef &&
      receipt.changeSummary?.addressedFindingIds?.includes(f.id) &&
      items(peer.views).some(v=>v.ref===f.after.ref && items(v.blockers).length));
    if(target) {
      pending.splice(pending.indexOf(target),1);
      pending.unshift(target);
      target.seen=true;
    }
  }
  if (!lead && !pending.length && ranked.some(f=>state.deferred.has(f.id))) {
    return {outcome:'STOP_STALLED',findingId:ranked.find(f=>state.deferred.has(f.id)).id,
      remaining:ranked.map(f=>f.id),reason:'Three unsuccessful rounds. Keep deferred issues open and report PARTIAL.'};
  }
  if (!lead && critique?.issues?.length && !pending.some(i=>i.seen || repairIds.has(i.id))) {
    const target = receipt.findings.find(f => receipt.changeSummary?.addressedFindingIds?.includes(f.id));
    if (target) return next('VERIFY_CURRENT',target,
      'Whole-design review outstanding: ' + critique.issues.join(', ') +
      '. Read verification-contract.md. Compare peer products, inspect the weakest state and record independent objections as stable findings. Repair confirmed defects and request fresh review. Never self-approve.');
  }
  if (!lead && !pending.length && ranked.length > 0) {
    return { outcome: "STOP_BLOCKED", reason: "Every open finding has a documented current blocker or inaccessible evidence",
      remaining: ranked.map(f => f.id) };
  }

  // The changed UI is not accepted just because its finding was prematurely
  // marked RESOLVED. Every last source repair still needs an after render.
  const latestAttempt = attempts.at(-1);
  if (latestAttempt?.action === "REPAIR_SOURCE" &&
      latestAttempt.result !== "BLOCKED" &&
      (!filled(latestAttempt.renderAfter) ||
       latestAttempt.renderAfter === latestAttempt.renderBefore)) {
    const target = receipt.findings.find(x => x?.id === latestAttempt.findingId) ??
      baseline.findings.find(x => x?.id === latestAttempt.findingId);
    if (target) return next("RERENDER", target,
      "Last source change has no independently distinguishable post-edit render, even if its finding was marked resolved",
      { verifyAtSameViewport: true });
  }

  // Do not silently move to another feature while an attempted fix lacks a
  // matched rerender, or the current render has introduced a fresh regression.
  for (const issue of pending) {
    const history = passesFor(issue.id, attempts);
    const last = history.at(-1);
    if (last?.action === "REPAIR_SOURCE" && last.result !== "BLOCKED" &&
        (!filled(last.renderAfter) || last.renderAfter === last.renderBefore)) {
      return next("RERENDER", issue, "Source was edited but no distinct, current post-edit render was recorded",
        { verifyAtSameViewport: true });
    }

  }

  if (lead && !repairIds.has(pending[0]?.id)) {
    const target = receipt.findings.find(f => f.id === lead.findingId);
    if (target) return next('VERIFY_CURRENT', target, lead.code === 'CAPTURE_UNAVAILABLE'
      ? 'Recapture the unavailable in-scope PNG. Keep unverified evidence explicit.'
      : 'Check ' + lead.code + ' at y=' + lead.band.top + '..' + lead.band.bottom +
        '. Inspect hierarchy, labels, adjacent content and edge clearance. Record surfaceReviews. For a confirmed defect add a stable open finding to receipt and ledger, repair authorized source, rerender the same state and rerun the gate. Preserve intentional lists.',
      { inspectExistingEvidenceFirst:true });
  }
  if (pending.length) {
    const issue = pending[0];
    if (!issue.seen && !repairIds.has(issue.id)) {
      return next("VERIFY_CURRENT", issue,
        "Inspect existing screenshots or capture the actual current UI state before editing; unavailable evidence must be recorded, not guessed",
        { inspectExistingEvidenceFirst: true });
    }
    if (issue.severity <= 1 && receipt.schemaVersion === 2 && receipt.surfaceKind !== "DENSE_DESKTOP_MONITOR" &&
        (reviewSuggestsPremiseProblem(issue, pending, checkedProof) || (state.streak.get(issue.id) >= 2 && repeatedRealRevision(issue.id, attempts)) ||
         alternatingMaterialRegression(issue, receipt, old, attempts))) {
      return next("REPAIR_SOURCE", issue,
        "Reassess the affected design decision in scratch before another local patch. Treat the observed pattern as a lead, not proof of a shared cause. " +
        "Compare the weakest real task state and preserve established strengths and bindings. If the issues are independent, repair them separately; " +
        "if the construction or interaction causes the regression, change that premise. " +
        "Do not replace an approved production direction without its existing authorization.",
        { strategy: "REOPEN_PREMISE_IN_SCRATCH", requireMatchedBeforeAfter: true });
    }
    // A current screenshot can confirm a defect even if the agent incorrectly
    // wrote UNVERIFIED/DEFERRED in the receipt. Repair it, and reconcile that
    // contradictory status before the next gate; do not keep recapturing it.
    return next("REPAIR_SOURCE", issue,
      "Confirmed open defect has priority over new features: inspect source, repair the actual cause within the authorized scope, build/test and rerender the identical state",
      { requireMatchedBeforeAfter: true,
        ...(observedStates.has(issue.disposition) ? {} : { reconcileDisposition: true }) });
  }
  if (receipt.iterationVerdict === "COMPLETE" && checkedProof?.completionEligible !== true) {
    return next("RUN_GATES", null, "Claimed COMPLETE still requires a real, fresh final gate proof");
  }
  if (receipt.schemaVersion === 2 && receipt.surfaceKind !== 'DENSE_DESKTOP_MONITOR' && checkedProof?.valid === true && checkedProof.processExitCode === 0 && checkedProof.completionEligible === false) {
    const prior = attempts.filter(a => a.action === 'VERIFY_ACCEPTANCE' && a.target === 'ACCEPTANCE:FINAL').at(-1);
    if (prior?.result === 'BLOCKED' && filled(prior.blocker) && filled(prior.nextStep) && filled(prior.evidenceRef)) return {outcome:'STOP_BLOCKED',reason:'Independent experience review or required evidence remains unavailable; preserve PARTIAL',remaining:['ACCEPTANCE:FINAL']};
    if (prior?.result === 'PASS') return {outcome:'STOP_STALLED',reason:'Acceptance attempt did not produce a new eligible proof; obtain actual independent evidence, do not repeat the same gate'};
    return next('VERIFY_ACCEPTANCE', null, checkedProof.stateEvidenceStatus !== 'MATCHED' ? 'No recorded open product findings remain. Diagnose the exact missing or mismatched state evidence or failed product check, reuse verified scope reconciliation and valid existing observations, and repair the evidence binding in this task. Do not edit the UI merely for paperwork or ask the owner to continue just to obtain a new proof.' : checkedProof.experienceReview?.status === 'MATCHED' ? 'Check the actual independent review channel, reconcile findings and complete the current product evidence; no signer enrollment required for local acceptance' : 'Obtain independent visual review of the current states and alternatives before another completion attempt', {target:'ACCEPTANCE:FINAL'});
  }
  if (receipt.surfaceKind === "DENSE_DESKTOP_MONITOR") {
    const coverage = planDesktopCoverage(manifest, attempts);
    if (coverage.nextTarget) {
      return next("VERIFY_COVERAGE", null,
        "Obtain independently inspectable actual desktop evidence for " +
        coverage.nextTarget + " before running another proof. Use existing authorized " +
        "read-only test/capture tools; never fake DPI, UI actions or screenshots. " +
        "If access is denied, record the real blocker with evidence and next step, " +
        "then continue to the next uncovered target.",
        { target: coverage.nextTarget, missingCoverage: coverage.missing,
          blockedCoverage: coverage.blocked });
    }
    if (coverage.blocked.length) {
      return { outcome: "STOP_BLOCKED",
        reason: "All remaining desktop evidence targets have individually documented blockers; " +
          "finish PARTIAL without generating another identical gate proof",
        remaining: coverage.missing, blockedCoverage: coverage.blocked };
    }
    if (checkedProof?.valid === true && checkedProof.completionEligible === false &&
        receipt.iterationVerdict !== "COMPLETE") {
      const prior = attempts.filter(a => a.action === "VERIFY_ACCEPTANCE" &&
        a.target === "ACCEPTANCE:FINAL").at(-1);
      if (prior?.result === "BLOCKED" && filled(prior.blocker) &&
          filled(prior.nextStep) && filled(prior.evidenceRef)) {
        return { outcome: "STOP_BLOCKED",
          reason: "Final acceptance remains blocked by an evidence-backed limitation; " +
            "do not repeat a valid PARTIAL proof with unchanged inputs",
          remaining: ["ACCEPTANCE:FINAL"] };
      }
      if (prior?.result === "PASS") {
        return { outcome: "STOP_STALLED",
          reason: "A final acceptance review was recorded, but the current checked proof " +
            "is still PARTIAL. Inspect whether its inputs changed; do not issue another " +
            "identical proof without new evidence." };
      }
      return next("VERIFY_ACCEPTANCE", null,
        "Desktop capture checklist is present but the independently checked proof " +
        "is still PARTIAL. Identify the exact remaining source/render/functional acceptance " +
        "gap and collect the missing real evidence; do not rerun an unchanged gate.",
        { target: "ACCEPTANCE:FINAL" });
    }
  }
  return next("RUN_GATES", null,
    "No repairable findings remain in the submitted evidence, but acceptance is incomplete: run the missing render, functional, source and release checks; diagnose and record any local test/export failure before stopping");
}

async function cli(argv) {
  const {checkProof}=await import("./run-iteration-gate.mjs");
  const args = new Map();
  for (let i = 0; i < argv.length; i += 2) {
    if (!/^--(?:receipt|baseline|attempts|render-evidence|proof|ledger|source-root)$/.test(argv[i]) ||
        !filled(argv[i + 1]) || args.has(argv[i])) throw new Error("Invalid or duplicate option");
    args.set(argv[i], resolve(argv[i + 1]));
  }
  if (!args.has("--receipt") || !args.has("--baseline")) {
    throw new Error("Usage: repair-loop-controller.mjs --receipt <json> --baseline <json> [--attempts <json>] [--render-evidence <json>] [--proof <json> --ledger <json> --source-root <dir>]");
  }
  const load = k => args.has(k) ? JSON.parse(readFileSync(args.get(k), "utf8")) : null;
  let proof = null;
  if (args.has("--proof")) {
    try {
      proof = checkProof({
        receipt: args.get("--receipt"), baseline: args.get("--baseline"),
        ledger: args.get("--ledger") ?? null,
        renderEvidence: args.get("--render-evidence") ?? null,
        sourceRoot: args.get("--source-root") ?? null,
        checkProof: args.get("--proof"),
      });
    } catch { proof = { valid: false, completionEligible: false }; }
  }
  const currentReceipt = load("--receipt");
  const history = load("--attempts");
  const attempts = history === null ? currentReceipt?.repairLoop?.attempts ?? []
    : Array.isArray(history) ? history : history?.attempts;
  const result = decideRepairLoop(currentReceipt, load("--baseline"), {
    attempts, manifest: load("--render-evidence"), checkedProof: proof,
  });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  if (result.outcome === "INVALID") process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  cli(process.argv.slice(2)).catch(error=>{
    process.stderr.write("DWA repair controller: " + error.message + "\n");
    process.exitCode = 2;
  });
}
