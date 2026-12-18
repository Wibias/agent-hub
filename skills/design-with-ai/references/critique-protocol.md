# Critique protocol - never ship the first draft

## Core sequence

```
Read brief -> Build -> Critique with fresh eyes -> Revise -> Gate -> Ship
```

The first version is evidence to judge, not proof that the design is finished.

## Evidence-linked iteration loop

Separate the **prior finding source** from the final evaluation. Known issues
reported in user feedback and earlier reviewed screens must survive into the
next iteration unless the user explicitly narrows the task. The candidate
cannot rewrite the original acceptance condition to justify a cosmetic-only
fix. Use the pre-edit baseline and comparison gate in
[iteration closure](verification-iteration.md#machine-checkable-iteration-closure-standarddeep-modifying-work) for standard/deep iterative changes. For the same
route, a previous high-impact navigation or functional blocker takes priority
over another palette, accent, radius, or typography pass in an improvement
request; do not force that priority onto an explicitly requested restyle.

For modifying non-motion product UI, establish a **finding-to-outcome ledger**
before the first edit and reconcile it after each rendered iteration. Work at
the requested surface/route scope; the ledger tracks quality, not the number
of changed files. Use existing user feedback and prior findings when available.
Do not invent a past review or treat an assistant's suggestion as verified.

1. **Scope and baseline:** List the routes, flows, or material components
   actually in scope and their first-screen task. Capture the incumbent
   state (or the first rendered candidate for a new surface), viewport,
   representative data, and any relevant permission/interaction state.
   An untouched, out-of-scope route is not an unverified in-scope success.
2. **Findings before edits:** Assign stable IDs to material issues. Record
   severity, observed symptom with evidence, user impact, and the intended
   **observable acceptance condition**. Separate observation from inference
   or suspected product-model problems.
3. **Decision per finding:** Propose the smallest authorized change, or
   mark `KEEP` with evidence that the current behavior already serves the
   task. `DEFER` needs a reason, owner, and next verification step. A user
   request to preserve the UI is a valid constraint, not an excuse to ignore
   accessibility or functional defects.
4. **Paired review:** Compare *the same route, viewport band, state and
   task* before and after. On a broad or structural review, inspect the
   ordinary work state and a consequential, denser or recovery branch,
   not just the repaired control or ideal frame. Follow entry through
   outcome and return; compare the whole frame at that branch as well as
   whether it works. Keep material direction regressions open even if the
   targeted action now passes. A bounded repair need not expand its scope.
5. **Disposition:** Mark each finding `RESOLVED`, `IMPROVED_BUT_OPEN`,
   `PERSISTS`, `REGRESSED`, `KEEP_JUSTIFIED`, `DEFERRED`, or `UNVERIFIED`.
   `RESOLVED` requires supporting evidence for the stated acceptance
   condition; partial improvement must stay open. Track newly introduced
   regressions as new findings, not footnotes.
6. **Carry forward:** Keep open, regressed, deferred, and unverified finding
   IDs visible in the next iteration's input. Do not silently drop an issue
   because the page looks cleaner or another screen improved. Prefer
   high-impact unresolved issues over another palette/radius pass.

For a versioned representative slice in a decision-lineage deep workflow,
record `sourceArtifactRef`, `resultArtifactRef`, and `causedByFindingIds` in
its critique/refinement receipt. Reconcile each carried finding against its
actual source and result; a changed identifier alone is not a verified repair.
This extends, but never replaces, the existing finding-to-outcome ledger.
For structured deep-work critique, bind `sourceArtifactHash` and
`resultArtifactHash` and connect actual change descriptions with
`causedByFindingIds`. `RESOLVED` or `IMPROVED_BUT_OPEN` without a causal
delta is invalid; even a changed hash and a claimed delta still require
matched rendered and runtime evidence for acceptance.

For work spanning separate sessions or agents, keep the non-sensitive ledger in
the authorized task/PR record or existing design handoff, if one is available;
otherwise include it in the completion report so the next iteration can reuse
it. Do not create a new repository file or tracking system solely for this
record without scope/authority, and do not record credentials or private data.

Compact example (replace with real findings and evidence):

| ID / route | Problem and user impact | Acceptance condition | Decision / change | Paired evidence | Disposition |
|---|---|---|---|---|---|
| UX-01 / jobs | Queue buried below passive KPIs | Primary queue visible before secondary reporting | Promote queue | Before/after at matched desktop state | IMPROVED_BUT_OPEN |
| UX-02 / setup | Next setup step not clear | Current blocker and next action obvious | No verified repair yet | Before captured; after unchanged | PERSISTS |
| UX-03 / settings | Comparable fields are already readable | Preserve accurate form grouping | KEEP | Matched normal-zoom inspection | KEEP_JUSTIFIED |

**Comparison integrity:** When the baseline is missing, stale, or not paired
with the after candidate, mark comparative claims `UNVERIFIED`; review the
current state on its own. Never manufacture a screenshot or claim a route
improved because its source changed. If screenshot evidence cannot prove
interaction or publishing behavior, distinguish visual observation from
runtime/contract verification. For first-build work, the first rendered
candidate can seed the next iteration; do not invent a pre-existing UI.

**Scope integrity:** A route intentionally left unchanged can be
`KEEP_JUSTIFIED` only after relevant inspection, or `DEFERRED` when known
issues remain with a documented reason. `NOT_INSPECTED` is a coverage gap,
not a pass or a failure of that route's design. If a requested multi-route
pass changes one screen and leaves other known issues open, the correct
verdict is *partial progress*, not product-wide completion.

## Pre-emit self-critique

Use these axes as an implementer self-check, not as independent acceptance.
The historical 1-5 self-rating can identify where to revise; when used, any
axis below 3 triggers revision. Never aggregate it into a global aesthetic
score or use a numeric rating as a PASS.
For structural work the evidence-linked independent review below is required.

| Axis | Question |
|---|---|
| **P Philosophy** | Is there a clear why / position, or just a layout? |
| **H Hierarchy** | In 2 seconds, is primary / secondary / tertiary obvious? |
| **E Execution** | Are focus, contrast, wrapping, spacing, and state details covered? |
| **S Specificity** | Does this belong to this brief rather than any generic page? |
| **R Restraint** | Can anything be removed without losing meaning? |
| **V Variety** | Is structure justified rather than copied from a default template? |

Receipt example: `critique: P5 H4 E5 S4 R5 V5`.

Repeated critique is normal. If revisions keep adding decoration without fixing a
weak axis, re-read the brief and structural contract instead.

## Independent quality and style-distribution critique

Do not let visual novelty, consistent tokens, or the absence of known slop
signals raise the rating of an unclear interface. Record two separate
verdicts against rendered, representative states:

1. **FUNCTIONAL_QUALITY:** Can users identify the first-screen job, read
   essential content, find the next action, understand states, and recover
   from errors? Judge this without giving a style bonus for dark, light,
   editorial, brutalist, or any other visual genre.
2. **VISUAL_DIRECTION_FIT:** Does the chosen art direction serve the product
   and accepted brand? Is its vocabulary applied selectively enough that
   components with different jobs retain meaningful differences?

Then run the **motif-displacement challenge**: identify the two most repeated
styling devices (for example boxed cards, hairline dividers, tiny tracked
labels, gradient panels, or badges). For each, name what it communicates.
Compare a representative actionable area with a reference-only area. If
both use the same visual grammar despite different user tasks, revise the
distribution before repainting the UI. Conversely, do not introduce
variation into genuinely comparable rows or measurements merely to appear
less generic.

A different palette, a signature accent, or replacing cards with rules is
not a structural UX improvement by itself. A user-approved design system
may intentionally repeat its visual language; require concrete evidence
of harm or a mismatch before challenging that repetition.

## Image capability and early critique

Before committing effort to a method that depends on seeing renders, confirm
that the active review path can receive and interpret one real image, unless
that path already worked in this session. A tool name, successful screenshot
export or catalog declaration is not that proof. If denied, carry the limit
forward; retry only if the path changes. DOM, geometry and pixel metrics can
diagnose measurable defects, not replace visual critique. A separate reviewer
counts only when their own path actually sees the image. Keep the existing
visual verification limits; do not broaden access or require a model switch.

For an open study, a fresh read-only reviewer who did not author any compared
candidate can inspect the decisive working moment before a material choice
hardens. Inspect the actual working view in the state most likely to expose
a trade-off. Name what the user cannot see, understand or do, including where
the action's consequence is actually visible. For a spatial design, ask what
still gives the place and work object their character with controls and real
data in use; light, scale or orientation can matter without being interactive.
Would better execution with the same roles and relationships recover what is
missing? A clearer overflow cue can reveal hidden entries, not make them
comparable in the same view.
If the limitation follows from the organization itself, return
to the relationship test in [scene composition](scene-composition.md#before-the-direction-settles)
rather than polishing it. If the medium cannot answer, report the uncertainty,
not a verdict. A self-check is not independent; report unavailable independent
visual criticism as NOT_VERIFIED. This early use adds no approval and does not
replace any required review.

## Evidence-linked independent experience review

Apply the image-capability boundary above to each real reviewer. Keep early
critique distinct from the formal selection and final reviews below.

For LOW risk, inspect the actual scoped render and record the implementer's
critique without claiming independent certification. For MEDIUM/HIGH risk,
arrange a fresh read-only reviewer (a separate session/agent or actual human)
before structural selection and again on the current final candidate. Preserve
existing human locks. A fresh same-model context reduces anchoring but is not
equivalent to a different model or a human. No model or reviewer is assumed
available merely because the workflow requests one.

Once a candidate and its required visual inputs are stable, start the
read-only final reviewer while independent functional checks run where safe.
Do not share mutable test state or change the reviewed candidate during
those checks. Provide the actual applicable test results before final
acceptance, and rebind/review changed subjects. Reuse eligible exact
unchanged observations; do not repeat already completed independent reads.

Provide the original user request, locked constraints, representative
baseline/current images, transition samples and frozen state matrix first.
Do not provide the implementer's preferred option or claimed PASS at that stage.
Judge the experience against that brief before reading the implementer's
rationale: what is clearer, more usable, or more distinctive in the actual
render? Does it hold up at a realistic pace and size? Identify visual or
interaction weaknesses even if the artifacts are mechanically valid.
Effort, new assets, unusual geometry and checklist completion are not
quality. Mark an unmet brief REVISE and a claim without evidence
NOT_VERIFIED. Then examine the rationale and existing evidence. The reviewer
must inspect pixels and applicable actual interaction/performance evidence,
not just source, summaries, screenshots' filenames or a mechanical report.
A reviewer may abstain when evidence is unavailable. Keep reviewer execution
read-only and separate from implementation and evidence-writing authority.
For a new cross-product art direction, major spatial experience, brand
deviation or unresolved material taste disagreement obtain attributable
human resolution within the existing decision authority. Human aesthetic
approval cannot waive broken functionality or accessibility.

Use both FUNCTIONAL_QUALITY and VISUAL_DIRECTION_FIT per state, not a single
taste number. Inspect whole affected surfaces, adjacent chrome, component
and asset relationships, repeated motifs and shared-consumer examples.
For scene-facing work, scan the whole work view and the scene without UI
before opening previous findings. Apply the relevant
[room quality checks](scene-construction.md#room-quality-in-the-working-view)
to the actual working states, not just the authored view.
When rendered geometry carries text, apply the
[visible-carrier typography check](scene-construction.md#check-text-against-its-visible-carrier)
in the actual working view. Inspect glyph edges and optical alignment in a
state where the text or carrier changes; a passing hit test or centered layout
box is not evidence that the letterforms fit the visible material. If that
carrier moves, compare the frame where its text disappears with the next
frame: is the text's place on the surface hidden, or just suddenly blank?

For each materially different scene or task situation in scope, run the real
action or transition and watch once at normal speed. Compare the last old
view, the first visible change, and the first usable result. Trace the same
task-relevant object, information or control across those views: what changed,
what stayed the same, and when should each become visible? Judge what the
user can tell from the result without replaying it. A cue that disappears
while it still matters, implies a change that did not happen, or arrives
too late to explain the result is a finding, even when the end state is
correct. Prefer the smallest cue that makes the change clear; no animation
is needed if an immediate update already communicates it. Use representative
ways the task can change, not every combination. If only a recording is
available, judge what is visible and leave actual operation unverified.

When the brief calls for a distinct setup-to-use scene, judge the setup and
the first actionable destination as stills before watching the transition.
If the destination is just the setup backdrop shifted sideways, recropped,
or zoomed, mark the scene brief unmet even if the animation, hit areas and
state handoff work.
Then inspect the passage in motion and [follow the outgoing cues through their disappearance and align apparent readiness with the first processed action](scene-construction.md#compose-for-the-actual-cadence), not just the settled shot.
If the brief requires a spatial transition, verify that the normal entry
shows the reveal; a bare cut fails even if the two stills are distinct.
If the camera travels laterally, give a separate verdict on the
[lateral-travel exception](scene-construction.md#compose-for-the-actual-cadence).
Name a feasible reveal without lateral travel and what specific requirement
it would fail. If no such need is established, flag the lateral move for
revision even when the destination and the handoff work.
When a visible fixture materially lights the scene, apply the
[fixture and light checks](scene-construction.md#check-the-fixture-and-its-light).
Distinguish the fixture itself, the footprint on a named surface, and a
concrete cast-shadow check (or why no distinct edge should appear). In the
existing critique, do not infer plausible shadows from a brighter surface or
substitute a successful on/off probe for inspecting the fixture.
A bare render diagnoses construction;
an interaction test verifies behavior. Neither substitutes for judging the
integrated work view. If a camera preference rests on legibility, use or
attention, compare the relevant objects, information and equivalent working
states in the actual views. Cover consequential stationary joins as
well as the moving assembly and task transitions, including untouched parts
that could invalidate the result. A clear travel path says nothing about a
support or mounting elsewhere. Use the image when it settles the claim;
choose the smallest side, section, pose or driven task for each remaining
material doubt, not a fixed inventory of checks. Then reconcile old findings:
a repair retest closes that finding, not the whole scene. Distinguish
NOT_VERIFIED from clear. See `scene-construction.md` for probe selection.
Call out competing surfaces, invented behavior or spectacle that harms
clarity, whichever technique produced it. A simpler presentation can win.
Evaluate actual interaction and fallback, not the presence of 3D.
When desktop is primary, judge desktop on its own merits: do framing,
objects, UI and any movement express the same idea from anticipation through
action and feedback, or were familiar controls only dressed as props? Judge
what becomes easier to see, understand or do, and whether the whole
composition works as design. Compare against what already worked. Name the
first visible failure in the actual frame and the state where it matters:
for example an obstructed subject, a floating prop, cropped control, broken
word or a generic recurring motif that distracts from this world. A strong
premise is not a pass for its execution. Then judge mobile separately.
The versioned DWA-EXPERIENCE-1 rubric covers PURPOSE, HIERARCHY,
COMPOSITION, CONTAINMENT, REUSE, DENSITY, TYPOGRAPHY, RHYTHM, ASSET_CRAFT,
INTERACTION, STATE_COMPLETENESS, SPECIFICITY, MOTION_SPATIAL, ACCESSIBILITY,
PERFORMANCE, RESPONSIVE and PRODUCT_FIT. Assess each as INSPECTED,
NOT_APPLICABLE with real scope rationale, or NOT_VERIFIED. Core experience
lenses and applicable spatial/asset lenses cannot be omitted. Distinguish
mechanically measured defects, observed usability issues, context-dependent
craft and taste; a simple justified modal, dense control or intentional
repetition can be good. Do not reward novelty for its own sake.

For every actionable REVISE, record a stable ID, affected state/region,
dimension, lens, severity, symptom, impact, observable acceptance, concrete
next step and current artifact reference. The selected concept must be
reviewed, and a material objection to it cannot disappear behind a final
state PASS. Review rejected alternatives too, without requiring that every
rejected concept is acceptable. Keep a negative review separate from a
positive technical gate.

### Portable review request and response

The existing state-evidence gate derives a reviewRequest from the exact
decision record, before/final captures and current source. The generated
proof exposes it under stateEvidence.reviewRequest. Its canonical hash
binds the review response to that subject, including all concept and state
artifacts. A trusted orchestrator must supply only the appropriate first-
and second-stage inputs described above and correlate actual reviewer
identity, read-only execution and visible artifacts outside author-writable
project evidence. Use the existing validator; do not install a reviewer
provider or grant new permissions merely to satisfy the record.

The optional bundle experienceReview reference uses the same relative
artifact path and SHA-256 shape as other state evidence. The response has
schemaVersion 1, rubricVersion DWA-EXPERIENCE-1, requestHash, reviewer,
inspection, stateReviews, conceptReviews and findings. See
`scripts/experience-review.mjs` for the closed contract and
`tests/experience-review.test.mjs` for synthetic examples. The reviewer
declares kind AGENT/HUMAN, distinct runId and implementerRunId, channelRef,
mode SHADOW/INDEPENDENT_REVIEW/HUMAN_REVIEW and context FRESH_SAME_MODEL/DIFFERENT_MODEL/HUMAN.
For ordinary completion, use INDEPENDENT_REVIEW for an actual separate fresh
read-only reviewer agent that inspects the full required evidence and returns
its own disposition. A genuine human review uses HUMAN_REVIEW. Do not relabel
a SHADOW critic response; retain the actual reviewer transcript/channel.
Inspection declares ACTUAL_IMAGES, RENDERS_THEN_RATIONALE and readOnly true.
State reviews name every requested state, exact artifact refs, both dimension
verdicts and every rubric lens; concept reviews name every candidate, its
artifact refs, assessment and verdict. All findings point to current
artifacts of the named state. These are declarations, not trusted host
records. A fabricated channelRef or a matching review hash is not authority.

The proof reports review MATCHED/MISSING/INVALID separately from the review's
PASS/REVISE/NOT_VERIFIED and declared authority UNVERIFIED. Only the protected
consumer adapter with independently enrolled base-policy signers can establish
outer authority VERIFIED_BY_PINNED_SIGNERS for a current human review and
corroborated pre-edit/runtime evidence. See `codex-stop-enforcement.md`.
That configuration is optional and is never required for ordinary local
completion. A genuine separate INDEPENDENT_REVIEW or HUMAN_REVIEW can qualify
local experience PASS with all current product evidence and closed findings.
The local gate cannot authenticate the reviewer or source chronology.
Signatures authenticate pinned signers' assertions, not chronology or pixels
by themselves. An actual review can guide repair now; do not
write a synthetic review just to advance the gate. If no independent
reviewer or actual render access exists, record the blocker and next step.

### Calibration before automated blocking

Automated aesthetic scoring and uncorroborated critic output stay SHADOW. Treat findings as leads to inspect,
not established observations merely because the critic named a defect.
Once observed, use the existing ledger and repair workflow. A shadow PASS
never grants release authority or local completion; obtain an actual separate
reviewer disposition for the applicable experience acceptance.

Use independently human-labeled holdout cases from multiple product
surfaces, including legitimate simple UI, justified repetition, subtle
negative examples, controls, motion/spatial states and clear defects.
Keep tuning/training cases separate; randomize presentation order to
test anchoring and retain unseen challenge cases. Report disagreement,
abstention, cost and per-category false positives/negatives. The pure
`evaluateCriticCalibration(cases)` helper measures precision, recall,
coverage and missed critical examples on declared labels. Proposed pilot
criteria: 24 distinct cases overall, at least six positive and six negative
examples per category, precision >= 0.85, recall >= 0.80, coverage >= 0.80,
and no missed agreed critical example. Abstaining on a real defect counts
against recall; all abstentions reduce coverage. These are initial pilot
thresholds, not established statistical guarantees. Keep sparse/disputed
categories advisory and examine uncertainty and actual label provenance
before any owner-authorized promotion. The helper never authorizes promotion,
even when pilotEligible is true. Actual holdout qualification is separate
from deterministic contract tests.

## Navigation purpose and adjacent-surface challenge

On an inspected viewport, ask: does each repeated route/action offer a
meaningfully different user purpose, or is generic shell navigation duplicated
inside a nearby toolbar? Compare effective targets and actual behavior.
Header/footer legal repetition, contextual recovery, and responsive-only
navigation may be justified; two simultaneous generic Settings links usually
are not. Do not demand arbitrary one-link-per-route uniqueness.

For an overview with rich item previews, judge the linked detail screen
against a *different* task: focused inspection and only the decisions/actions
that exist in the product. A big media player plus passive metadata may be
sufficient for a read-only final artifact; when useful supported script,
caption, QA, or output inspection is hidden elsewhere, a purpose-built
inspector can improve the workflow. Do not pretend speculative controls
are working features.

## Senior designer filter

Check the applicable questions:

1. One clear focal point and readable eye path?
2. Colour roles are intentional and required contrast holds?
3. Spacing relationships and density are coherent?
4. Values come from project/system tokens or documented local decisions?
5. Can non-essential decoration be removed?
6. Applicable states and failure paths are covered?
7. Representative mobile/tablet/desktop layouts preserve content priority?
8. Would a compact utility look at home beside native browser controls, or is it cosplaying a SaaS dashboard?

## Investment gates

Use when design direction is high-stakes and the user has not delegated that
decision. Resolve only the uncertainty needed for the next irreversible design
choice:

1. **Project understanding** - right surface and job?
2. **Taste direction** - compare a small set of product-fit directions with trade-offs when direction is genuinely unresolved.
3. **Design brief** - specific enough to implement without inventing product truth?

When the user explicitly grants design autonomy, record assumptions and proceed.
Do not reopen settled direction during later polish.

## Deep critique with Impeccable

Impeccable is an optional internal DWA critique capability, not a second skill or a hidden prerequisite.

- If the user explicitly invokes an Impeccable command, select its canonical DWA route in [impeccable-routes.md](impeccable-routes.md).
- For a bounded internal deep critique, use the DWA-owned Impeccable critique route and pass the delegation receipt defined in design-methods.md.
- The receipt must include owner, target, profile, locked constraints, completed steps, requested output, and return gate.
- Do not let the internal critique pass rerun method selection or already-completed quality-stack work.

After the internal critique returns, `design-with-ai` retains ownership and runs
its applicable quality/verification gates. Do not duplicate the internal review framework here.

## pols.dev pass

For brand/marketing work that selected the anti-slop forensic pass, use
`pols-slop.md` plus `anti-slop-gates.md`. External taste guidance remains subject
to the local applicability rule.

## Ship / Hold verdict

Lead with the verdict. Do not bury blocking evidence.

```markdown
# HOLD - 2 blockers
What passed: <scope>
Ship blockers: <gate IDs and evidence>
Fastest path: <smallest fixes and rerun>
```

Use **SHIP** only when all applicable blocking gates and required verification
have real evidence. Files existing is not evidence. Intentions are not evidence.

## Review output for audit mode

Use a Before / After / Why table:

| Before | After | Why |
|---|---|---|
| 3 equal feature cards used without product reason | restructure around unequal content weight | generic macrostructure hides hierarchy |

## Deslop repair order

1. **Structure**: macro, section topology, hero/nav/footer fingerprints.
2. **Surface**: type, colour, radius, elevation.
3. **Verbal**: copy clichés, unsupported claims, fake metrics.

When the skeleton is generic, at least one repair must address structure. Surface
polish alone does not fix a template problem. If the original was fixed by
applying a new motif everywhere, test for **style overcorrection** and repair
component-role allocation rather than swinging to another full-page preset.

## Pushback protocol

Follow the router and project instructions. Preserve locked product truth,
security, accessibility, and other higher-authority constraints while proposing
the smallest viable alternative.
