# Unified quality stack

Use this for `improve-existing` and for final polish inside redesign/new-surface
work. It replaces the retired cross-skill polish chain.

## Iteration acceptance

On modifying existing UI, start from the project-owned history and freeze a
snapshot with `durable-findings-ledger.md`. Never rebuild history solely
from the current agent's selected findings. The existing finding-to-outcome
receipt remains a separate single-run artifact.

On modifying non-motion work, run the finding-to-outcome ledger from
`critique-protocol.md`. Record the in-scope routes, baseline evidence,
priority findings, and acceptance conditions **before changing the UI**.
Freeze the pre-edit review as a separate evidence source for iterative
standard/deep work; the final report cannot define what previously existed.
Prioritize critical defects within repair work; the ledger does not choose
the visual direction. Judge the intended experience on the actual brief.
Mark blocked high-impact fixes accurately rather than polishing around them.
After the rendered candidate, reconcile every carried-forward finding
against matched evidence. An unchanged screen may be correct, but it
requires an explicit `KEEP_JUSTIFIED` determination; unresolved or
uninspected screens cannot be silently counted as improved.

## 1. Direction

Load `taste-workflow.md`. Set purpose, genre, macrostructure, visual posture,
colour/type strategy, signature move, and explicit refusals. Preserve incumbent
brand/product truth unless the active workflow authorizes replacement.

### Role allocation check

Before applying a visual preset across the screen, use the role-to-treatment
map from `taste-workflow.md`. Compare the primary work object, supporting
information, configuration, and any sequential/actionable region actually
present. Record where visual grammar should be shared and where the
different task warrants distinct layout, typography, density, or containment.
Do not force components into novel shapes when the original repetition serves
real comparison or scanning.

### Composition decision before editing

Apply `premise-challenge.md` for the risk-driven pre-edit decision contract.
When feedback or the baseline shows a weak visual hierarchy, awkward
proportions, unnecessary containment, or a recurring symptom of the same
layout choice, inspect the full rendered surface in the states that matter.
Identify what should draw attention first in each state and which element
or design decision competes with it. Treat the current grouping, container,
and placement as choices to evaluate within the authorized scope.

When the composition is the problem, explore at its scale before
polishing. Use the smallest sketch or reversible render that makes the
trade-off visible. Apply the existing decision requirements before
production edits, not before rough exploration.
Judge the options by task focus, proportions in context, treatment of state
changes, responsive fit, and the project's visual language. Choose the most
convincing in-scope option and record the reason in the existing pre-edit
review. Follow the existing approval rules. When direct implementation is
authorized, make the design decision and proceed without asking the user
to supply the alternative. An isolated mechanical defect with a sound
composition follows the targeted repair path.

## 2. Baseline

Load `baseline-ui.md`. Correct hierarchy, spacing, typography, primitives,
interaction fundamentals, responsive layout, accessibility, loading/error
behaviour, and obvious performance footguns. For broad module or flow work,
include the rendered relationship between task UI, assets, backgrounds and
scenes. In the existing candidate review, compare affected renders for
legibility and continuity with adjacent states; keep intentional variation
and do not treat cleaner UI alone as proof that the visual world is coherent.

Do not add decorative motion in this phase.

### Duplicate-destination and detail-role review

When inspecting a real product surface, apply `core-design-workflow.md`'s
destination/intent audit. If two visible controls reach the same destination
for the same user task, remove or consolidate the unearned duplicate within
the authorized scope; otherwise document the specific legal, contextual,
responsive, or accessibility purpose for retaining both. Do not treat
same-looking labels or breakpoint-exclusive variants as proof of duplication.

For media galleries, queues, and other overview/detail pairs, assess the
detail route against its own task. Preserve full media inspection and surface
available source/configuration/QA/next-step information when useful; do not
manufacture editable controls, data, or publishing rights. A deliberately
read-only detail surface can pass when appropriate.

### Task-first acceptance before Craft

For an operator surface found in the inspected target, apply the task-first
check in `baseline-ui.md` to a real render before spending time on micro-craft.
Report the following as observed, failed, or unverified:

- first-screen task and the action/record that should dominate;
- whether the highest-consequence state, blocker, or next step is discoverable;
- whether real item content is represented more meaningfully than raw system metadata;
- whether essential labels and controls remain readable at normal zoom;
- whether repeated same-weight containers represent genuinely comparable items;
- whether status/readiness claims agree with known product semantics.

For a full desktop monitor with charts, a process table, and an inspector,
run `desktop-monitoring-surfaces.md` before Craft. An agent must not mark
`COMPLETE` without a final-version native **multi-viewport** (compact, medium,
maximized, scaled-DPI) render manifest and matching source/screenshots; missing or stale focus/stalled/selected-state evidence
is not a finished visual review. Inspect matched actual
window geometry, KPI supporting-line clipping, table column width vs header
legibility, competing empty panels, distinct tab scopes, and action-state
prerequisites. These are observed product issues, not a generic score for
having a dark dashboard or many metrics. Record untested destructive behavior
as `NOT_VERIFIED` and keep it outside any visual-only PASS.

A visual pattern scan does not replace this check. If a substantive defect
remains, revise the design or expose the product-model/authority gap before
Craft. Do not use color or decoration to conceal a failed task-first verdict.

### Workflow-semantics gate before Craft

For a UI mixing process stages, results/status, selectable filters, and
guarded actions, apply `baseline-ui.md`'s workflow semantics acceptance.
Trace each label and count to its real state/predicate, distinguish current
phase from completed milestones, and test whether selection changes only
the list or actually invokes a transition. Check readiness and permissions
separately from QA or completion, including blocked publish/retry cases.
A good-looking rail or a green taste scan cannot establish these facts.

If a consequential action is visually enabled while its prerequisites
are absent, or filters/counts disagree with the underlying items, mark
the design `REVISE` until corrected. If source/runtime evidence is missing,
mark semantics `NOT_VERIFIED`, not `PASS`. Do not invent backend behavior
or silently expand the active workflow's authority.

### Style overcorrection check before Craft

Inspect the integrated render. Check that an attempt to remove slop did not
replace one all-over motif with another. If semantically different regions
look interchangeable (e.g. every section is a thin-lined ledger), revise
the role-to-treatment distribution first. A chosen brand system may justify
repetition; the issue is unearned sameness, not a particular aesthetic.

Record independent `FUNCTIONAL_QUALITY` and `VISUAL_DIRECTION_FIT` judgments
using `critique-protocol.md`. Do not promote a failed functional verdict
because the art direction is consistent or fashionable.

## 3. Craft

Load `micro-craft.md`. Refine optical alignment, concentric radius, surface depth,
hit areas, dynamic numerals, text wrapping, press feedback, and other small
interaction details. Motion details here refine already-approved motion; they do
not create a new motion language by default.

### Work the chosen direction in the actual frame

At normal desktop scale, look at the whole first-use and principal working
states before zooming into details. Start with the one thing the user came to
see or do: does your eye find it, and can you act without hunting, scrolling
inside a prop, or reading distorted text? Follow through selection, feedback
and the busiest relevant state. Inspect far edges, long real labels and open
controls with actual capture or interaction; layout metrics can miss a masked
or projected control. Use matching frames to name a specific defect, change
its cause, and look again. A visible defect is not closed by a passing probe.

Before revising, try what already feels good in the incumbent. Keep the
place, gesture and immediacy of an effective interaction, not merely its
result: editing the thing in front of you is not equivalent to editing it
through another panel. If that path changes, try both actual interactions;
keep the new one only when the experience earns the trade-off.

Give the main task or subject room to win. Let empty space provide focus,
breathing room or useful anticipation; use it differently when it merely
shrinks the subject or scatters the working area. Keep thematic cues that
earn their role. Fix the most consequential visible weakness in scope and
reinspect the affected state and the strongest incumbent interaction in the
same loop; a diagnosis alone is not the requested improvement. For scenes,
review the whole working frame before using `scene-construction.md` and its
same-frame diagnostic to trace a specific cause.

Read the working UI aloud without its decorative frame. Keep the world
expressive; make action labels and status plain enough to use without
interpreting the theme. Remove a heading, number or instruction that repeats
the same job without helping orientation. Let expressive type establish
voice where it can be read; working labels and feedback should stay easy to
scan. Use `typography.md` when family or hierarchy shapes the direction,
and `ux-copy-research-evidence.md` for actual wording and edge states.

### Post-render iteration reconciliation

After each completed candidate, reconcile the durable ledger with the
receipt (findings-ledger.mjs sync). Retain every old and new finding,
disposition, uncovered route and observed regression. Prefer the highest-impact
remaining improvement; do not score subjective taste numerically.
For standard/deep work use the executed gate and independent proof check
in [iteration verification](verification-iteration.md#executed-gate-evidence-standarddeep-modifying-work) with its frozen baseline and project ledger.
A stale or invalid proof blocks COMPLETE; it cannot establish real UI quality.

For authorized `improve-existing` modifications, the Gate is an **iteration
checkpoint**, not automatically the end of work. After each reconciliation,
run `scripts/repair-loop-controller.mjs` with the frozen baseline, latest
receipt, actual attempts and current proof. Execute its CONTINUE action
(repair, collect current evidence, rerender, or finish the missing gates)
within the same request. A verified COMPLETE closes the current iteration,
not unfulfilled deliverables or uninspected portions of the design request. Apply the requested-scope
and design-opportunity contract in `existing-ui-workflows.md` before final
handoff. Stop on fulfilled scope or a truthful blocked, stalled, or bounded-limit
result; do not ask for another prompt just because the receipt says PARTIAL.

## 4. Gate

### Provider evidence supplement (profile-aware)

Use [Mechanical checks](verification-contract.md#mechanical-checks) and
[Profile-aware provider execution](verification-web.md#profile-aware-provider-execution) for the affected scope. The required provider
check for local web UI already runs the native taste gate. Do not repeat
identical scans, and do not skip uncovered checks. Native HOLD remains
blocking; REVIEW/REVIEW_CLUSTER require rendered adjudication. Pass the
applicable design-intent exceptions through the selected command; never
suppress a hard gate. Optional providers and missing evidence retain their
existing policy and verdicts.

Check representative desktop and mobile sizes, interaction states, focus,
contrast, reduced motion, clipping/overflow, and incumbent design contracts.
For a composition change, finish the rendered Craft review above at the
representative matched viewports and affected states. Record the visual
verdict separately from mechanical results in the existing evidence.
For web surfaces with browser evaluation, use
[Rendered web detector evidence](verification-web.md#rendered-web-detector-evidence) for snapshots and the existing
`scripts/taste-evidence-receipt.mjs` (or its manual diagnostic path).
Let the receipt run its own source/render/fusion steps; semantic families are counted once across channels.
Use `--route` or the multi-route manifest described in that contract.
Keep render `not_measured` or `partial` when measurement is incomplete.
Cross-surface comparison applies only to actual multiple routes and its
exact route-bound rendered candidate set; G02 stays contextual.

## Canonical rules

- Content is visible by default. Never depend on entrance JS to reveal core UI.
- Never use `transition: all`; name intended properties.
- Prefer compositor-friendly motion. Layout-property animation needs a justified
  workflow-specific reason, not habit.
- Use `will-change` only around active motion where it is proven useful.
- Do not enter from `scale(0)` for ordinary UI.
- Respect `prefers-reduced-motion` and pointer capability.
- Use tabular numbers for changing numeric data.
- Hit targets must fit the product density while remaining accessible.
- Fix structure before decorative styling when the surface looks generic.
- Browser/rendered evidence is the visual completion gate when available.
- A passing pattern scan does not replace independent functional-quality and style-distribution review.
- Workflow-state semantics and action eligibility require verified product contracts, not screenshots or design taste.
- Navigation repetition needs a justified second user purpose; detail workspaces need a distinct task rather than an invented control set.
- Every resolved iteration finding needs matched evidence; carry unresolved findings forward instead of silently declaring success.

## Motion opt-in

Consider framing and motion in an open scene design alongside composition and
controls. If selected within scope, use the existing motion workflow for
orientation, feedback, continuity, explanation or deliberately budgeted delight.
An ordinary polish or a successful static direction does not need new motion.
