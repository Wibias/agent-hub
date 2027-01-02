# Autonomous improvement execution loop

Applies to authorized **improve-existing** work in design-with-ai, regardless of
web, native desktop, or mobile UI. The agent runs this loop **inside the current
task**, without asking the user to say "continue" after each PARTIAL. Do not use
it to override a deep-redesign direction approval, access control, deployment
authorization, or the user's explicit scope. A read-only audit never edits code.

## Control is distinct from gate validation

The receipt, ledger and final gate answer **what was proved**; they do not
decide **what to do next**. The script
"scripts/repair-loop-controller.mjs" is the platform-independent,
deterministic **next-action selector**. It does not run an LLM, invoke GUI tools,
edit applications, authenticate screenshots, or invent measurements. The
**executing DWA agent** owns those actions. Calling the controller but never
following its CONTINUE decision is not completion. Do not describe the
controller alone as a fully autonomous runtime.

## Reusable capture sessions

For repeated repairs, wire the existing project test driver to
`scripts/repair-session.mjs` once. Patch product sources directly. Avoid a new
edit script, capture harness or retrospective receipt generator per attempt.

```js
import {runRound} from './scripts/repair-session.mjs';

const result = await runRound({
  dir, source, views: ['chat', 'story', 'settings'],
  suite: {picker: ['chat', 'story']}, changed, final,
  tests: {reaction: verifyReaction}, capture: captureViews
});
console.log(result.summary);
```

Use a fresh private directory outside the measured source for each session.
Keep the view IDs (including sizes and states) and dependency map stable.
Supply the actual source SHA-256 for each candidate and all affected keys.
First, final, unknown or empty impact and recovery after failure request all
views. For shared or uncertain changes pass an empty list. Include indirect
consumers and required controls. A missed change invalidates that mapping,
so widen it and repeat. Keep mandatory functional checks even when captures
are selective. Each named test must return true on success or throw.

The trusted project callback receives the selected IDs before capture. Drive
the real states and return an object keyed by ID with fresh PNG Buffer
`bytes` and an immutable evidence `ref` per view. Use `replay:true` in a
separate session for historical inputs only. Never run commands from evidence.
Read the compact summary first. Inspect changed frames, unresolved findings
and required final states. Equal decoded pixels only suppress duplicate
intermediate context, never a required review or a failed interaction.

Each invocation saves a numbered JSON record and rebuilds `report.md` from
observed results, including failures. Keep all evidence local. On interruption
preserve the directory and start a fresh full session. Use the records for
the mechanical part of handoff. Still record actual observations, decisions
and remaining findings in the receipt. This report grants no acceptance and
does not replace the controller, ledger, independent review or final gate.

### Before each source repair

Use the same session for the entire authorized loop. For live edits pass
a stable list of explicit source paths as `files` instead of a supplied hash.
Batch reads of those files and locate all shared consumers once. Reopen
only invalidated ranges. Start with a reviewed full capture. Use the same
driver options and call `runRound({...options, prepare})` BEFORE editing.
Pass the current receipt without imported attempts, frozen baseline, target
view ID, stable strategy slug and measured usage in `prepare`. For example:

```js
const prepare = {receipt, baseline, view:'chat', strategy:'outline',
  usage:{tokens,context,budget}};
const decision = await runRound({...options, prepare});
```

Follow the controller. Only CONTINUE with REPAIR_SOURCE for the intended
finding permits that repair. The numbered plan binds its source and prior
round. Never reconstruct missing history. These local ordering checks detect
unplanned edits, not hostile rewriting of all files. After the edit, run
the same driver without prepare, with affected keys, tests and a fresh
review callback. A failed round requires diagnosis and a full recapture.
Report the best reviewed source from its journal entry. Never restore files
automatically or equate that ranking to a passed gate.

Use cumulative task tokens, current context size and a fixed task token
budget in the same units. If telemetry is unavailable omit usage from the
start and report it as unavailable. Inspect growth in the report. At the
budget stop, preserve the best evidence and report unfinished work.

The trusted `review(frames, source)` adapter returns independent results
bound to that source with a fresh reviewer ID and evidenceRef, stable scope,
ordered per-view scores, improvedIds and counts critical, regressions, high,
medium and low. Require matching evidence for every rating. Use a fixed
ordered comparison set. Reinspect changed views and affected neighbors,
retain justified unaffected observations and run the complete final review.
Give every blind reviewer the same examples and anchors: 0 unusable,
5 task possible with material friction, 8 clear with minor defects, 10 no
observable defect on the agreed checks. Withhold targets and previous scores.
Prefer fewer serious defects, then stronger weakest view and mean. A repeated
approach with no verified gain is ineligible for that finding.

## Single-request loop

A short user request is enough when the previous target and unfinished
acceptance conditions are unambiguous. Resume from the actual project ledger
and latest evidence; do not require the user to enumerate the findings or
author a detailed verification plan.

1. Resolve authority, target and accepted product behavior. For local Codex
   source edits, ensure the host session's workspace contains the target
   product root (or vice versa) **before making the first change**. A
   disjoint native proof is not valid Stop evidence for the unrelated host
   workspace, even if the target project's independent `--check-proof`
   reports `valid: true`. Stop this task with `WORKSPACE_SCOPE_MISMATCH`
   rather than mutating across the workspace boundary. Do not try to fix a
   host-workspace mismatch by issuing more receipts or proof files.
   Then load the normal workflow, freeze the canonical findings ledger and
   independent pre-edit baseline ONCE. The baseline remains immutable across
   repairs.
2. Inspect actual available UI pixels and interaction states, including current
   user screenshots. Collect external-first native evidence when applicable.
   Reconcile **every** in-scope old finding, preserving IDs and original
   acceptance conditions. Write distinct findings for newly observed defects.
3. Include current experience-review findings in the existing receipt and
   ledger. An unconfirmed shadow finding is UNVERIFIED and calls for actual
   inspection, not speculative repair. Once observed, repair it at its real
   priority; never replace older HIGH/MEDIUM issues with cosmetic work.
   Prioritize confirmed faults by severity and risk, then implement the
   relevant authorized repairs and visual improvements within the original
   requested scope using the design-opportunity contract in
   `existing-ui-workflows.md`. Severity orders repairs; it does not replace
   the design deliverable. Use the least work that delivers the intended
   experience, not the smallest diff or easiest proof.
4. Build/test, run the affected route or native app, and render exactly the
   same viewport and state. Compare before/after and check for clipping,
   interaction regressions, inaccessible focus and introduced defects.
5. After each completed candidate that changes source or evidence,
   reconcile the receipt and ledger before the next gate/stop decision.
   Batch coherent edits within that candidate; do not produce proofs for
   intermediate edits or repeat unchanged checks. Follow Mechanical checks
   in `verification-contract.md` for affected tests and evidence reuse.
   For structural work, obtain fresh independent acceptance of the changed
   subject; reuse exact unchanged observations where the existing review
   contract permits it. An unchanged prior reviewer receipt cannot certify
   a different subject. If state evidence is matched but
   acceptance is missing, VERIFY_ACCEPTANCE requests actual independent review
   and missing current evidence, not service enrollment for ordinary work;
   a documented unavailable reviewer can end only as honest PARTIAL, not
   an infinite loop of identical proofs.
   A new proof alone cannot rehabilitate an old receipt: native source file
   changes newer than the receipt produce NATIVE_RECEIPT_STALE. Re-run
   affected states and keep the before/after evidence. When the source or
   any proof input changes, issue a **new** gate-proof path and check it
   independently as usual. Never reuse an old assessment from a different
   candidate simply because the JSON still validates.
6. Ask the controller for the **next action**, then **execute it in this
   task**. Repeat 2-6 until a truthful stopping condition below is reached,
   without requesting user confirmation after each internal pass:

       node <skill-root>/scripts/repair-loop-controller.mjs --receipt <current-receipt.json> --baseline <frozen-baseline.json> --attempts <iteration-attempts.json> [--render-evidence <actual-manifest.json>] [--proof <current-proof.json> --ledger <project-ledger.json> --source-root <project-root>]

   The optional JSON attempts file is an array (or an object with an
   "attempts" array) of completed actual actions; if omitted, the controller
   accepts the current receipt's "repairLoop.attempts" array. Keep it
   consistent with the separate task artifacts used by the gate. For example:

       { "findingId":"UX-04", "action":"REPAIR_SOURCE",
         "sourceBefore":"real-sha-before", "sourceAfter":"real-sha-after",
         "renderBefore":"real-before-ref", "renderAfter":"real-after-ref",
         "result":"REVISE" }

   Record real evidence identifiers, not synthetic values; omission of a
   newly attempted action or a false PASS violates the evidence contract.
   Use the selector's JSON outcome and action, never an assumed exit code.

   - **VERIFY_CURRENT**: obtain/inspect available current evidence first.
     Do not edit source from a guessed or stale defect.
   - **REPAIR_SOURCE**: make a targeted source fix, test, then render the same
     view/state. Address the selected finding before new unrelated work.
     If the controller returns `REOPEN_PREMISE_IN_SCRATCH`, treat the finding
     as a symptom: try a different construction or interaction in scratch
     against the same hard task state. A matched review with multiple
     material concerns, repeated failed repairs, or an observed regression
     after repairs of different findings on the same route is a lead, not
     proof of a shared cause. Inspect whether the repairs interact; if not,
     repair the independent issues normally. Keep valid observations and
     the frozen baseline. No approval or protected write is implied. Resume
     repair on a direction that addresses the cause without losing what worked.
   - **RERENDER**: the edited source lacks a distinct post-edit render.
     Capture/review the final application candidate before further edits.
   - **VERIFY_COVERAGE**: for a dense native monitor with incomplete
     desktop evidence, use `target` and `missingCoverage` to acquire the
     next actual missing viewport/state or functional check before another
     gate run. The controller prioritizes missing COMPACT and different-DPI
     SCALED evidence, then missing selected/focus/collecting/stalled and
     supported functional checks. A manifest entry is only a candidate;
     compare it to real app screenshots, DPI, process state and runtime
     behavior. NEVER generate placeholder images, fake a DPI change, or
     perform an unauthorized destructive process action.
     Record an actual completed verification attempt as
     `{ "action":"VERIFY_COVERAGE", "target":"COMPACT:IDLE",
     "result":"PASS", "evidenceRef":"real-evidence-ref" }`.
     If the state is genuinely inaccessible, record the exact observed
     blocker as `result:"BLOCKED"` with `blocker`, `evidenceRef`
     and `nextStep`. Only an evidence-backed blocked attempt lets the
     controller move to the next target and eventually `STOP_BLOCKED`.
     A bare narrative claim of UIPI failure is not a substitute for the
     attempted state. Newly gained evidence updates the existing manifest
     and receipt before any new proof.
   - **VERIFY_ACCEPTANCE**: a structural task has no remaining repairable
     findings but a valid checked proof remains PARTIAL. Diagnose the
     remaining product/receipt/interaction gap instead of generating a
     second identical proof. A completed attempt uses
     `{ "action":"VERIFY_ACCEPTANCE", "target":"ACCEPTANCE:FINAL",
     "result":"PASS"|"BLOCKED", ... }`; a blocked attempt requires
     the same concrete blocker/evidence/next-step fields. A PASS review
     followed by an unchanged PARTIAL check is a `STOP_STALLED` signal,
     not permission for infinite proof regeneration.
   - **RUN_GATES**: validate **changed** source and actual new evidence,
     or produce the first independent proof. Do not invoke it just because
     an existing current valid PARTIAL proof has an expected nonzero
     `--check-proof` completion status.
     If a local capture/export/test process crashes, inspect its actual
     exception/stack trace, create or reuse a stable in-scope runtime finding,
     and record its current evidence in "currentRuntimeFailures" with
     "findingId", "observed: true", "evidenceRef" and an error code.
     A repairable exception in the project's own code is not an external
     access blocker. Repair the local source, rerun the same test and collect
     independent fresh captures before any publish step.

   Generic control decisions are not desktop-only KPI heuristics. The
   selected finding's original acceptance is the next repair's target.

## Do not confuse a valid incomplete gate with a missing gate

A native `run-iteration-gate.mjs` invocation can have process exit **0**
and write a structurally valid `PARTIAL` proof while the independent
`--check-proof` returns exit **1** with `valid: true`,
`sourceBound: true`, `completionEligible: false` and no issue codes.
That is **incomplete product acceptance**, not proof corruption or a
missing gate command.

Before issuing another gate proof, compare the source identity, receipt,
frozen baseline, ledger, render inputs and validator versions against the
latest independently checked proof. If **none changed**, do not generate
another `--proof` merely to respond to a Stop-hook message or to change an
expected incomplete exit code. First pursue the *specific missing real UI
state* through a permitted verification path. If the path is unavailable,
record the actual failed attempt, affected state, evidence reference and
specific blocker in the existing receipt/ledger, then use a truthful
`PARTIAL`/`NOT_VERIFIED` stopping outcome. Never claim that source-level
`EnsureVisible`, ellipsis or tooltip code proves the final selected process,
scroll position, hover disclosure or keyboard interaction worked.

A failed external native click due to process integrity/UIPI does not
authorize replacing real interaction evidence with a synthetic screenshot.
Use available, **already authorized** read-only app/test evidence and the
desktop-monitoring reference's integrity-level rules, distinguishing
display-state proof from live input proof. Do not implement a new product
instrumentation/export mode as a verification shortcut.

## Actual stopping conditions

- **COMPLETE** only with a matching, current, independently checked
  COMPLETE proof, actual applicable functional and rendered acceptance, no
  unresolved in-scope findings and necessary final candidate verification.
  This is the verified iteration verdict, not a substitute for assessing
  the user's full requested scope. Apply Completion in
  `existing-ui-workflows.md`; continue remaining authorized work within the
  same bounded budget, or report the exact unresolved deliverable as PARTIAL.
- **STOP_BLOCKED** if remaining findings each have a specific real access,
  capability or evidence blocker with a referenced observation and next step.
  The user need not repeat the entire improve request; report the concrete
  missing authorization/capability. Missing DPI evidence alone cannot prevent
  a repair of an already observed compact defect.
- **STOP_STALLED** when only stalled work remains. Preserve all open IDs.
- **STOP_LIMIT** before a thirteenth repair. Finish pending checks, report
  PARTIAL with remaining findings and never reset the history to gain time.
- **OUT_OF_SCOPE/INVALID** must not be treated as product completion.

Be careful about destructive operations, credential changes, elevation,
third-party publication and unsafe tests: these still need real permissions.
A repair loop cannot authorize them.

## Optional host continuation, not the main loop

When the trusted Codex Stop hook is installed, it can request **one**
automatic continuation when a valid PARTIAL IMPROVE proof still has an
actionable visual repair. The hook is a guard against premature termination,
**not** an unbounded background agent and not a substitute for steps 1-6
inside the main turn. A host without the hook still uses this mandatory
skill-level procedure. If tools/context are unavailable, end truthfully
BLOCKED/PARTIAL with evidence rather than claiming execution.

## Adaptive rounds

Start with three rounds while repairable work remains. Stop early on real
completion or blockers. One round begins with one REPAIR_SOURCE for a scoped
change set and includes diagnosis, matched rerender, tests and independent
review. Keep all events, including the final assessment. Never abbreviate
history. The controller reserves the slot on edit to prevent bypass, allowing
the last render and acceptance even at the ceiling. Continue while progress
or another actionable issue remains, up to 12 rounds. A separate 120-event
watchdog bounds repeated verification with no edits.

Before editing, save a private, immutable copy of only the relevant source
files outside the product, preserving user changes. Keep each tested revision
and its actual proof, scans and raw independent response. Attach assessment to
the repair or its matching VERIFY_ACCEPTANCE after verification. Use a stable
scope (same views, viewport and task), unique evidenceRef, fresh reviewer ID,
checkpoint path and improvedIds backed by the matched observations. Include
nonnegative integer counts critical, regressions, high, medium, low for the
whole scope and 0–10 ratings consistency, spacing, usability, clarity, peerFit
and weakestScore. Use the lowest blind view score for weakestScore. Record
concrete reasons in the linked review. Never pass coordinator policy to the
reviewer. Without comparable evidence do not claim a score improvement.

Compare against the best verified checkpoint. After two no-gain rounds on an
ID change diagnosis, strategy and reviewer. After three leave the ID open and
work on other eligible findings. Investigate regressions immediately. If worse,
compare the best source with the current one and selectively reverse only
your own deteriorating hunks after checking for intervening edits. Rebuild,
rerender and obtain a fresh proof. Do not reset the working tree or restore
user files wholesale. Checkpoint metadata guides repair and never qualifies
a result for completion. Never average away a critical defect.

Save each authorized edit set with
`node scripts/repair-checkpoint.mjs save ROOT EXTERNAL_FILE SOURCE...`
using a new private path and only the source files in scope, never credentials
or user data. Set assessment.checkpoint to this path. To compare a candidate,
use `node scripts/repair-checkpoint.mjs preview ROOT NEW_FILE SOURCE BEST LAST`
with the best and latest saved files. Use an external scratch path for NEW_FILE.
The preview refuses intervening edits and never overwrites existing files.
