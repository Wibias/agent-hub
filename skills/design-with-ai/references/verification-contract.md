# Verification contract

Use before claiming a modifying `design-with-ai` workflow complete.

## Read by applicable section

Read the required sections in full at their phase; do not preload the linked files.

1. Before editing existing UI, use [Before/after iteration evidence](#beforeafter-iteration-evidence).
   For standard/deep work, also prepare any applicable frozen baseline using
   [Machine-checkable iteration closure](verification-iteration.md#machine-checkable-iteration-closure-standarddeep-modifying-work).
2. On the candidate, run [Mechanical checks](#mechanical-checks) and
   [Rendered verification](#rendered-verification). Select the detector and
   receipt sections they link only when their stated conditions apply.
3. Before handoff, apply [Before/after iteration evidence](#beforeafter-iteration-evidence)
   if not read earlier. Standard/deep modifying work must apply
   [Machine-checkable iteration closure](verification-iteration.md#machine-checkable-iteration-closure-standarddeep-modifying-work)
   and [Executed gate evidence](verification-iteration.md#executed-gate-evidence-standarddeep-modifying-work)
   to the final candidate. All modifying work must apply [Completion](#completion).
   Quick or narrowly cosmetic work still needs truthful evidence; for a
   consequential stateful action, follow the applicable workflow and formal
   closure evidence instead of narrative-only closure.

Use the [sample receipt](verification-iteration.md#example-partial-iteration-receipt) only to check its shape.

| Trigger | Open the matching evidence section |
| --- | --- |
| Source detector, web provider, product polish, or rendered web evidence | [Source and web verification](verification-web.md): apply the detector, provider, quality-stack and rendered sections for the actual surface. Multi-route work reads the [multi-route section](verification-web.md#multi-route-web-evidence); single-route work skips it. |
| Repeated ineffective repair or modifying improve-existing work | [Execution provenance](verification-iteration.md#execution-provenance-when-a-repeated-fix-has-not-landed) for repeated/missing fixes; [repair before handoff](verification-iteration.md#autonomous-repair-before-handoff-for-improve-existing) for modifying improve-existing. |
| Spatial or asset reuse, dense desktop monitor, task-first operator work, navigation/detail, consequential state, material style choice or motion | [Specialized evidence](verification-specialized.md): use the matching sections. For state-changing core work, open [workflow semantics](verification-specialized.md#workflow-semantics-receipt-when-applicable) at first real use. |
| MEDIUM/HIGH structural choice or applicable approved-design/v2 work | [Structural proof and approved identity](verification-structural.md#structural-state-evidence-and-current-proof-v2-receipt) before the affected pre-edit decision or final evidence. |
| Releasing or maintaining the canonical skill | [Release governance](verification-structural.md#release-governance). |

If applicability is uncertain, read the potentially applicable section.
Reassess if scope or risk changes and reuse complete unchanged reads under
hard invariants. A summary is not a substitute for any required section.

## Mechanical checks

Run required repository-native format/lint/type/build/test gates. Choose
affected tests from changed behavior, shared consumers and project rules;
use the project's affected-test runner when suitable. During repairs, run the
smallest reproducer and batch coherent edits before rerendering. Run required
broader regressions on the stable candidate, not on every intermediate edit.
Repeat only checks invalidated by a new change, missing coverage or actual
failure; if impact is uncertain, broaden. Combine viewport/state assertions
in one valid setup when practical, retaining individual failures and coverage.

For pre-existing unrelated failures, reuse a recorded baseline comparison
only when the failed test identities, failure signatures, relevant inputs,
dependencies, runtime and command remain comparable. Recheck if they change
or the affected scope is uncertain. Report existing red checks as red;
do not treat them as new defects or as passed. Required relevant failures
still block completion; project-wide red is never project-wide PASS.
Never weaken assertions, change fixtures to hide failures, or reuse tests
as proof of changed behavior.

For native source coverage not already measured by a provider or receipt,
use [Native source evidence](verification-web.md#native-source-evidence). A non-zero required
gate blocks completion; contextual detector leads require adjudication.

## Rendered verification

Before relying on a visual path, apply the actual-image capability check in
[critique-protocol.md](critique-protocol.md#image-capability-and-early-critique).
A missing visual path is not a render PASS.

When suitable tooling exists, inspect representative desktop and mobile states.
Check hierarchy, overflow/clipping, interactive states, focus, contrast,
responsive transposition, and any affected loading/error/empty state. Screenshots
must correspond to the current candidate, not a stale earlier build.
Where behavior determines acceptance, check real interaction and status
changes as well as appearance.

**Shared layout anchors:** When new or visually affected peer sections are
meant to read as one row or grid, compare their rendered heading baselines or
content start edges at the relevant sizes and states. Include a state where an
action, badge, or wrapped header can change just one side, if applicable.
Repair unintended drift in the shared layout; do not equalize bottom edges
merely because independently sized sections share a start. Intentional
asymmetry or a responsive stack is not a failed alignment check.

**Single-line input text:** For new or visually affected single-line fields,
inspect the empty placeholder (when present) and a representative entered
value in the current rendered build, at relevant sizes and focus states.
Check optical vertical centering and clearance above and below the visible
glyphs inside the field, not just the control rectangle, line box, CSS, or
accessibility bounds. Cover each distinct affected field treatment; do not
apply this check to intentionally top-aligned multiline editors. Fix a
visible offset or clipping and replay the same states before signing off.
Record any unavailable state as `NOT_VERIFIED`, not a visual pass.

For web targets with browser evaluation, use
[Rendered web detector evidence](verification-web.md#rendered-web-detector-evidence).
Otherwise continue with screenshots/live renders and mark DOM-derived
evidence not measured; never fabricate it or mark a missing render PASS.

## Before/after iteration evidence

**Final-edit freshness:** A gate proof must be generated only after all UI
source changes and receipt/baseline/ledger reconciliation are complete.
In a Git project, the gate hashes eligible tracked and untracked source
files at execution. A later edit to `ui/index.html`, TS/TSX, CSS or other
source invalidates the proof even if the receipt text is unchanged. Re-run
with a new proof path after any late hook-driven fix; always use --check-proof
on the final state. PARTIAL is allowed only as a valid, explicitly disclosed
incomplete result, not as COMPLETE. Diagnostics distinguish changed receipt,
baseline, ledger, source worktree or too-old proof rather than treating every
staleness as one generic error. This is not a runtime screenshot attestation.

For modifying existing UI, use the persistent, project-owned history in
`durable-findings-ledger.md` before assembling the per-run receipt. The
independent pre-edit manifest comes from its frozen snapshot, not a newly
reconstructed selection. After editing run findings-ledger.mjs sync, then
run-iteration-gate with --ledger. When the project ledger exists the runner
rejects proof generation/checking that omits it. This closes silent
omission of old in-scope findings once they were imported; it cannot
recover an older issue that was never recorded.

### Whole-window review after local repairs

Inspect the complete rendered task, including the surrounding controls, at
normal scale. Check type hierarchy, grouping, icon clarity, text clearance
at sticky edges and popup overlap with the task. Compare the weakest state
with its sibling and record a concrete observation for each applicable check.
Do this even on TASK_REPAIR and PARTIAL. A functional pass cannot close a
visual defect. A clean pixel scan cannot establish good design.

For rooted projects attach current RGB/RGBA PNGs under .design-with-ai/
as after.ref and sibling paths in after.additionalRefs on addressed findings.
Read surfaceReview.leads on both gate and proof check. Inspect each region
in context. DENSE_FILLED_ROWS suggests a wall of equally weighted actions.
Try a flat list with grouped actions and one hover state if confirmed.
FOOTER_INK_CLEARANCE suggests text against a footer. Check actual clipping,
reserve the footer inset and verify the last item at both scroll extremes.
Preserve existing behavior, focus order and authorized design direction.

For each confirmed lead copy code, ref and pixelSha256 to a surfaceReviews
entry with findingId pointing to a stable open finding on that route.
Sync the ledger, run the repair loop, edit authorized source, build and
rerender the same state and viewport. Replace the after capture, check
siblings and rerun with a fresh proof. For intentional patterns instead
record decision INTENTIONAL, observation and taskReason (distinct, specific,
at least 32 characters each). Never excuse a real defect to clear the gate.
For CAPTURE_UNAVAILABLE recapture or disclose PARTIAL and the blocker.

For modifying non-motion product UI, include an issue-to-outcome ledger
as defined in `critique-protocol.md`. A release receipt must account for
each in-scope route or material component and each carried-forward issue.

```text
scope: <routes/components and priority user tasks>
baseline: <artifact/route/viewport/state or MISSING>
candidate: <artifact/route/viewport/state>
finding: <stable ID, severity, observed defect, acceptance condition>
decision: <change | KEEP | DEFER and rationale>
result: <actual visual/runtime delta with matched evidence>
disposition: RESOLVED | IMPROVED_BUT_OPEN | PERSISTS | REGRESSED | KEEP_JUSTIFIED | DEFERRED | UNVERIFIED
coverage: <inspected unchanged screens; deferred and not-inspected routes>
open carryover: <IDs, impact, next evidence/action>
iteration verdict: COMPLETE | PARTIAL | NOT_VERIFIED
```

`COMPLETE` is allowed only when required functional/visual gates pass,
material in-scope findings have evidenced resolution or a justified
no-change result, and there are no unapproved critical open issues.
An iteration proof does not certify an unmet user deliverable; apply
Completion in `existing-ui-workflows.md` to the final task verdict.
`PARTIAL` acknowledges implemented progress but cannot be marketed as
a fully resolved multi-screen redesign. `NOT_VERIFIED` means required
evidence is missing; it is never a visual pass. No matched before/after
artifact means no comparative improvement claim. Baseline screenshots
cannot prove runtime behavior; verify interaction and status contracts
separately when they determine acceptance.

Keep the same route, viewport band, meaningful state, and data where
possible; when conditions differ, document the limitation. Preserve
unresolved IDs for the next iteration. A screen that did not need editing
may pass `KEEP_JUSTIFIED` after inspection; a skipped screen is not
automatically correct. This is a contextual human review, not a new
mechanical anti-slop score.

## Completion

Ordinary acceptance is local: applicable owner decision, actual risk-required
independent read-only review, current product tests, matched renders and
closed findings. It does not require enrollment, protected signatures or
Windows permission changes unless explicitly requested or independently
required. Do not downgrade an existing protected policy; report local
COMPLETE and protected acceptance separately. A PARTIAL or nonzero exit
requires diagnosing the actual cause and finishing any in-scope repair or
evidence work without requiring another prompt for an unchanged task. If
evidence is unavailable, state the verified outcome and exact outstanding
limitation. On Penpot writes, read back affected objects before claiming
completion; code-side changes still require normal rendered verification.

Report changed files and material checks. State blocked or unavailable evidence
plainly. Mechanical green does not convert missing rendered/runtime evidence into
a pass when that evidence is required by the active workflow.

### Whole-design acceptance

For product redesigns always include the main task and its weakest sibling
as addressed PNG evidence. Two or more scanned views automatically require
designReview, even when every pixel detector is quiet. For a single view
include designReview explicitly. Run PARTIAL first for surfaceReview.review.digest.
Record author and comparisons with two distinct professional peer products.
Each comparison needs product, url, candidate ref, visible difference and
decision grounded in the same user task. Inspect the actual reference images.
Record critique entries hierarchy, proportions, typography and density with
a scanned ref and a distinct visible observation each. Use at least 32
characters for observations, differences, decisions and review reasons.

Use scripts/blind-review.mjs blindPacket(scans) in the coordinator.
For each round use a new independent reviewer without inherited history.
Send only the packet prompt, neutral view aliases, screenshot pixels and
peer images. Never pass this contract, scoring policy, prior critiques,
scores, filenames, implementation context or a release question. Prohibit
tools and workspace reads. Save the raw response before assessing it.
Use recordBlindReview to map aliases to captures and bind the digest.
The coordinator alone evaluates the scores. Route any failure back to
repair, then use a fresh reviewer. If isolation is unavailable stay PARTIAL.
The gate checks protocol consistency, not reviewer identity or isolation.

### Automatic within-turn execution

For IMPROVE read repairLoop on every checked proof, including a valid PARTIAL.
CONTINUE requires the executing agent to perform the indicated authorized action
in this same turn. Do not send a final reply, ask the user to continue or rely
on a Stop retry. Keep the loop open with run-iteration-gate.mjs --follow followed
by the normal --check-proof arguments. Feed one fresh proof path per line after
repair, matched render, new independent review and ledger sync. Keep receipt and
ledger paths fixed. Start receipt.repairLoop.revision at 0. Increment once per changed assessment after a successful sync, retaining the attempts and all earlier findings. The controller automatically checks each proof and advances.
If stdin is unavailable, consume repairLoop from each --check-proof in turn.
Record the actual actions with source/render identities in receipt.repairLoop.attempts.
Keep history across compaction. Never count rechecking a proof as a repair.
Exit only on eligible COMPLETE, documented blocker, evidenced stall or the
twelve-round limit. Follow references/autonomous-repair-loop.md (Adaptive rounds)
for assessment, snapshots and deferral. No individual action consumes a full
round by itself. Each blind view needs at least 9/10 with no blockers. INVALID requires fixing evidence, never completion.

### Visual quality floor
Also critique icons (consistent weight, size, legibility), composition
(grouping, whitespace, media and metadata) and interaction (visible actions,
focus and narrow layouts). Ask the reviewer for independent.views, one
{ref,score,reason,blockers} per scanned image. Require a distinct visible
reason of 32+ characters per view and an array of blockers. Grade against
both references and the actual user task. 6 means functional but unfinished,
8 means polished with a material weakness, 8.5 means production quality
with minor polish left, 10 means exemplary. Every view must reach 9/10
and have no blockers. Never round up or coach a pass. Log weak states,
repair and repeat independently. A score is reviewer judgement, not a
pixel measurement. If evidence or independent review is missing stay PARTIAL.
