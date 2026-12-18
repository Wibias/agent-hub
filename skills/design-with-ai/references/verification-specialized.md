# Evidence for specific surfaces and behavior

Read only the sections selected by the [verification contract](verification-contract.md#read-by-applicable-section).

- [Semantic reuse and spatial evidence (conditional)](#semantic-reuse-and-spatial-evidence-conditional)
- [Dense desktop monitor quality evidence (conditional)](#dense-desktop-monitor-quality-evidence-conditional)
- [Task-first visual receipt](#task-first-visual-receipt)
- [Navigation and detail-role receipt (when applicable)](#navigation-and-detail-role-receipt-when-applicable)
- [Workflow semantics receipt (when applicable)](#workflow-semantics-receipt-when-applicable)
- [Style allocation and independent quality receipt](#style-allocation-and-independent-quality-receipt)
- [Motion verification](#motion-verification)

## Semantic reuse and spatial evidence (conditional)

For applicable changes, retain the pre-edit inventory, role-match dispositions
and shot plans defined in `scene-evidence.md`. A successful inventory check
is only a structural disposition check. Reconcile against current source and
actual before/final render evidence. Apply the paired review in
`critique-protocol.md` across the work state and consequential branch.
For applicable fitted or moving assemblies, check that the source-geometry
result from [Scene Construction](scene-construction.md#fit-and-motion)
covers the final source, required members and authored motion interval. A
picture or a successful export without those checks does not establish fit
or travel. Use transition samples for framing, occlusion, reduced motion and fallback
where applicable; verify relevant performance budgets in the runtime.
Do not treat declared anchors, a single endpoint screenshot, or EVALUATED as
proof of a working or visually accepted spatial experience. Missing inventory,
render coverage or accessible-equivalent evidence remains unverified.

## Dense desktop monitor quality evidence (conditional)

Native Windows render evidence should be captured **externally** by the
DWA agent using authorized Computer Use/PowerShell, UI Automation and Win32,
without modifying the application's startup code or adding a product-side
export switch. If an elevated native app blocks cross-integrity access,
try an authorized same-integrity external tester first; do not bypass UAC.
Unavailable custom-painted text geometry stays `NOT_VERIFIED`, not a made-up
exact rectangle. A missing measurement is **not** permission to modify
PCGuardian just to implement a test exporter. Product source repairs remain
appropriate only for independently confirmed defects within the user's
authorized improvement scope.

The full-window desktop monitor now has a concrete conditional
`DENSE_DESKTOP_MONITOR` render-evidence contract. For `COMPLETE`, bind the actual source root. With a canonical
project-local receipt and ledger in `.design-with-ai` plus a root-level
`.csproj`, the gate automatically selects the native source even without
`--source-root`. Explicit `--source-root` remains available for
nonstandard layouts; a broken ancestor `.git` is never altered.
Proof verification reports `sourceBound` separately from validity, so a
structurally valid `PARTIAL` with `projectSource: null` is visibly **not**
a source-freshness certification. When that surface is
being modified, the iteration receipt MUST name `surfaceKind:
"DENSE_DESKTOP_MONITOR"`; `COMPLETE` requires the additional
`--render-evidence` artifact. Its measured geometry (including KPI supporting-text bottom clearance against the rendered separator), screenshot bytes
and actual source SHA-256 are checked by
`scripts/desktop-render-evidence.mjs`, `desktop-viewport-matrix.mjs` and
`run-iteration-gate.mjs`. A PARTIAL desktop receipt may include a measured subset of real renders,
but may not claim visually closed findings without supported reinspection.
Repeated medium/high visual defects cannot cycle indefinitely through
observation-only PARTIAL receipts. Durable history triggers
`persistentRepairActions[]` when a defect has twice been assessed
open and is observed PERSISTS, REGRESSED or genuinely observed
IMPROVED_BUT_OPEN again. For an ongoing IMPROVED_BUT_OPEN assessment,
current `reassessment.observed` and method RENDER, MEASUREMENT or RUNTIME
plus an evidenceRef are required. Otherwise classify as UNVERIFIED. Report SOURCE_REPAIR
with source-file and before/after evidence, or a truthful BLOCKED reason
and nextStep. This checks consistency of declared evidence, not source diff
authenticity. A different defect cannot reuse a historical finding ID:
route, kind, symptom and acceptance are immutable. During IMPROVE,
older unresolved HIGH/MEDIUM issues take precedence over new cosmetic
work or solely low-priority changes. A justified exception needs
`priorityDeferrals[]` with actual explicit user scope, dependency or
blocker and an evidence reference. BLOCKED must also name the next step.
An explicitly requested RESTYLE is not silently converted into an
unrelated repair task.

**Every old open visual finding must be reconsidered before new UI work.**
For `DENSE_DESKTOP_MONITOR` with frozen `IMPROVE` baseline and
`changeSummary.kind !== "NO_CHANGE"`, supply `visualCarryoverReviews[]`
with one current review per unresolved historical VISUAL/DETAIL finding.
`OBSERVED` entries require source, evidence, viewport and issue code,
and feed the screenshot-to-repair check. `NOT_VERIFIED` needs an evidence
reference and next verification step; do not invent pixel measurements.
A task repair addressing one previous HIGH/MEDIUM issue does not excuse
all other unresolved HIGH/MEDIUM issues: each unaddressed finding needs
a specific `priorityDeferrals[]` entry with an actual justified basis.
Valid PARTIAL alone is not equivalent to visual completion. These guards
check submitted evidence accounting, not image authenticity, and they
cannot infer screenshots omitted entirely from the agent's inputs.

**Current screenshot defects must drive action, not another PARTIAL loop.**
When the latest user-provided or agent-captured screenshot visibly confirms
a defect (including crowded KPI footer text or vertically misaligned search
placeholder), inspect it and bind the original finding ID to
`currentVisualObservations[]` with `observed: true`, `reportedBy`,
`SCREENSHOT_REVIEW` or another real inspection method,
`evidenceRef`, `viewportId` and `issueCode`. Uninspected reports
must not be promoted to observed evidence. An observed defect cannot
be downgraded to UNVERIFIED/DEFERRED for lack of *other* viewports.
For an authorized IMPROVE task, the receipt validator requires targeted
SOURCE_REPAIR or an actual BLOCKED action for observed HIGH/MEDIUM or
explicitly user-observed defects. The render validator derives equivalent
observations from true `renderInspection` flags, even if the agent omits
`currentVisualObservations[]`. This is evidence-accounting, not machine
authentication of screenshot pixels. A new defect repaired in the same
iteration can appear in `changeSummary.addressedFindingIds` so long
as its ID is present in the final receipt and persisted ledger.
Custom-drawn text with no reliable glyph bounds can still be reviewed
visually and repaired; do not pretend the six-DIP gap was measured.

A `PARTIAL` desktop receipt claiming `gates.render: "PASS"` must
now include a current v2 `COMPACT:IDLE` screenshot with KPI footer/
divider geometry; a near-touching KPI line contradicts PASS. When
native capture is unavailable, `gates.render: "NOT_VERIFIED"`
retains an honest PARTIAL, not a visual pass. In a scoped PARTIAL
manifest, do not invent untested runtime checks or claim a full
viewport review.
Known two-row inspector regressions require an open linked finding,
not an all-closed summary. The version-2 desktop manifest requires COMPACT,
MEDIUM, MAXIMIZED and a different-DPI SCALED profile, with the required
idle, selected, focus and collecting states at ordinary widths. A legacy
single-window manifest cannot certify COMPLETE. Positive, newly observed
visual anomalies require `renderInspection.findingRefs` to stable open
findings in the same durable ledger and final receipt, even if the turn
only verifies earlier work. Source `.cs`, `.csproj`, `.resx` and
`.xaml` edits invalidate earlier proofs. This cannot attest the image
origin, so real rendered inspection is still required.


When `desktop-monitoring-surfaces.md` applies, completion evidence must
include a matched actual window-size/DPI render, header/KPI fit, table
readability and width allocation, list-versus-empty-inspector height use,
scoped metric controls, and chart data freshness. Record actual interaction
tests for no process selected and any destructive target action; a static
screenshot alone leaves those behaviors `NOT_VERIFIED`. Keep genuine telemetry
and functional controls even when a generic anti-slop heuristic dislikes
repeated numeric groups. If essential controls are clipped or the list is
unnecessarily squeezed by an inert pane, mark `REVISE` rather than `COMPLETE`.

## Task-first visual receipt

For applicable operator surfaces, the handoff must include a concise
render-grounded verdict in addition to source/render taste-signal reports:

```text
first-screen job: <task or scanning question>
priority: <dominant action, record, or blocker; observed verdict>
legibility/density: <normal-zoom viewport evidence or not verified>
content/containment: <subject representation and repeated-panel rationale>
status semantics: <verified against product contracts | inconsistent | unknown>
workflow semantics: <not applicable | see workflow semantics receipt>
task-first verdict: PASS | REVISE | NOT_VERIFIED
```

`REVISE` blocks a polished/production-grade quality claim until corrected.
`NOT_VERIFIED` is not a pass and must name the missing evidence. A passing
mechanical taste scan cannot override a failed task-first verdict.
Do not claim status correctness from screenshots alone; confirm state sources
or explicitly mark this part unknown. Keep read-only audit findings separate
from claims of implemented fixes.

## Navigation and detail-role receipt (when applicable)

For screens that expose repeated destinations or a gallery-to-detail
journey, include a small evidence-grounded assessment:

```text
navigation duplicates: <effective target, two placements, viewport/context>
retained repetition: <specific legal, access, or contextual task justification>
removed repetition: <which unearned control was consolidated and preserved route>
navigation verdict: PASS | REVISE | NOT_VERIFIED
overview task: <recognize, filter, choose, etc.>
detail task: <inspect, decide, supported action, or intentionally read-only>
detail capabilities: <verified data and operations; unavailable/immutable noted>
detail verdict: PASS | REVISE | NOT_VERIFIED
```

Check actual route destinations and interaction behavior for the **same
viewport and task context**. Source/render evidence must confirm whether
two links are genuinely redundant; legal header/footer duplication or a
direct blocked-state resolution route can be intentionally retained.
For detail surfaces, do not rate a speculative editor or undocumented
publishing button as an improvement. Keep existing data and permission
contracts authoritative. `NOT_VERIFIED` is not a usability pass; link
this receipt to any open finding in the iteration evidence ledger.

## Workflow semantics receipt (when applicable)

For workflow rails, status filters, staged queues, or permission-dependent
actions, record a product-state review alongside rendered evidence:

```text
semantics source: <state contracts, selectors, or test fixtures inspected>
phase vs outcome: <which values are current, historical, exclusive or overlapping>
filter selection: <what a click changes, selected-state semantics, and route>
counts: <predicate, scope, overlapping/disjoint rule, count-to-list check>
readiness and actions: <prerequisites, disabled/setup/retry behavior>
coverage: <QA passed but unauthorized; published; failed; in progress; empty filter, as applicable>
semantics verdict: PASS | REVISE | NOT_VERIFIED
```

`PASS` requires relevant product-state evidence and representative UI
interaction checks, not just visible labels. `REVISE` blocks a
production-grade claim when a filter mutates status unintentionally,
counts contradict listed items, or an action falsely appears eligible.
`NOT_VERIFIED` means the relevant state or interaction contract could
not be established; preserve that uncertainty in the final handoff.
For read-only audits, describe the mismatch but do not claim a repair.
Do not invent a canonical state machine or force a pipeline UI on products
that use independent, concurrent, or optional workflow states.

When a state-changing core workflow returns to an overview, make its state
handoff a required test in the project's existing test lane for that workflow.
Set expected values from the product contract, then assert them against both
the product state and the user-visible state before the action and after
returning. Check the affected item, representative independent state that
must survive, and unknown versus confirmed empty/zero when applicable. An
observed click or success message alone is insufficient. If the owner has
not installed a runner for that surface or the replay did not execute, keep
the workflow unverified; this repository does not enable consumer merge
protection by installing a skill.

For JavaScript test runners, [the handoff assertion](../scripts/assert-workflow-handoff.mjs)
accepts native product/view readers and action/return callbacks. The
[Chrome example](../tests/workflow-handoff-browser.test.mjs) exercises a
local fixture and rejects false zero, the wrong item and a toast with no
mutation. Its pass covers the fixture, not a consumer application.

## Style allocation and independent quality receipt

For a surface where the selected visual language or a repeated motif is
material to the work, record a small render-grounded human review after
the independent functional checks. Do not add its results to the mechanical
slop score:

```text
role-to-treatment: <key role -> dominant treatment and task rationale>
motif-displacement: <before -> after; repeated motif; justified or revised>
functional-quality: PASS | REVISE | NOT_VERIFIED
visual-direction-fit: PASS | REVISE | NOT_VERIFIED
style-allocation: PASS | REVISE | NOT_VERIFIED
evidence: <current viewport/state screenshot and relevant product constraints>
```

Functional quality addresses task discoverability, legibility, state meaning,
action/recovery clarity, and responsiveness. Direction fit addresses
product/brand specificity. Style allocation addresses the distribution of
repeated treatments across materially different component jobs. Do not
collapse the three into one aesthetic score or assume their verdicts agree.

A `REVISE` in applicable functional quality or style allocation blocks a
polished/production-grade claim. `NOT_VERIFIED` must identify missing
rendered/product evidence and cannot be reported as a pass. Preserve
legitimately repeated rules, cards, and form controls with a concise task
rationale; do not create arbitrary variation to make a receipt look better.

## Motion verification

Craft changes must satisfy the active motion standards. Runtime-performance
claims require live profiling through `motion-optimize`, with the same route/state
sampled before and after. Screenshots are not runtime performance evidence.
