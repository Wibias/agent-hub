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
