# Design decision lineage (conditional, structural UI decisions)

Use this reference when a structural design decision requires a pre-edit checkpoint or must survive a review, session, agent, or implementation handoff. This extends DWA's existing workflow, findings ledger, and design authority; it is **not** another skill, event store, approval system, or substitute for rendered evaluation.

## Activation and authority

The [early working study](scene-composition.md#before-the-direction-settles)
can inform this decision from scratch or State Studio. It is not the
formal packet, a recorded selection or production authority.

For a `design-spec handoff` based on an approved deep design, load this
reference directly from [design-first prompting](design-first-prompting.md)
alongside [developer handoff](developer-handoff.md), even when the accepted
version and owner decision are known. Carry those references into the
[handoff](#critique-refinement-and-handoff). For handoff alone, skip
`core-design-workflow.md` and preserve the existing direction and approval. Mark missing
decision evidence explicitly. Never grant approval through a handoff.

For the following design decisions, load this reference after
`references/core-design-workflow.md` for non-motion work, or after
`premise-challenge.md` and applicable spatial inspection for motion work:
- every modifying MEDIUM/HIGH risk structural choice, including quick work and
  direct implementation (use the v2 structural packet below)
- `redesign-existing deep` with an unresolved structural direction (its existing human-approval implementation lock remains mandatory)
- `build-product-surface deep` when a new structural direction is selected before implementation
- an explicit selection among proposed structural directions
- a representative design slice passed across an agent/session boundary.

Skip this reference for a read-only `audit-surface`, a LOW-risk isolated
repair, a MEDIUM change on the compact route in `SKILL.md` or an ordinary
bounded spec with adequate accepted source identity outside the approved deep
handoff route. In a full workflow, improvements, quick passes and
fixed-direction restyles still require it for MEDIUM/HIGH structural risk.
The project's existing design authority and locked contracts always win.

A user's authorization to do design work does not by itself approve a particular direction. In workflows with a mandatory human lock (every redesign and every new product surface, with or without the command), proceed to implementation only after an explicit human selection of the displayed direction. Elsewhere, explicit design-decision delegation may be recorded as `AGENT_SELECTED_UNDER_DELEGATION`, with the delegation source and scope; **never** call it `HUMAN_SELECTED` or `HUMAN_APPROVED`. Delegation does not bypass a route's mandatory human-approval gate.

## Thin lifecycle, not a runtime state machine

`BRIEF_READY -> DIRECTIONS_READY -> HUMAN_SELECTED -> REPRESENTATIVE_SLICE_READY -> ACCEPTED_FOR_HANDOFF`

This is a conceptual ordering for a human-approved flow, not a requirement to generate five files or a universal command sequence. Authorized delegated flows label the selection `AGENT_SELECTED_UNDER_DELEGATION` rather than `HUMAN_SELECTED`. Critique and refinement can occur after the representative slice and before handoff. A missing required decision is a **hold**, not an implicit approval.

## Versioned decision packet

Keep a compact, non-sensitive decision packet in the authorized task/PR record or existing handoff. Use an existing project-owned artifact location if one is established; do not introduce a second project rulebook, findings ledger, or `.taste-compiler` folder. Treat unpersisted conversation context as an honest continuity limitation.

Required for a checkpoint-dependent decision:
- `checkpointRef`: stable identity of the exact presentation, not an interchangeable title or `latest`;
- `briefRef`: the frozen purpose, constraints, content/data model, users, and success criteria;
- `directionSetRef`: exact, versioned set shown to the owner, with **2-3** genuinely different directions when the deep route requires alternatives;
- `directions[]`: stable candidate IDs, each tied to the same brief and content problem;
- `recommendation`: agent advice only, never owner input;
- `selection`: absent until an actual owner decision or a separately recorded permitted delegation.

Present the full candidate meaning and distinguishing tradeoffs, not just names. The reviewer must be able to identify the actual direction that would be implemented. When a structured packet is available, use `scripts/validate-design-decision.mjs` (read-only) to calculate `checkpointHash = SHA-256(canonical JSON of DIRECTION_SET)` and `briefHash = SHA-256(canonical JSON of brief)`. Canonicalization recursively sorts object keys, preserves array order, and uses the JSON number/string encoding in Node. The packet cannot contain its own hash; owner decisions are separate artifacts. An owner decision uses `checkpointHash`, `briefHash`, `selectedDirectionId`, `actorKind`, and an attributable `ownerResponseRef` (or separate `delegationRef`). A representative slice binds `sourceDirectionSetHash` and `sourceDecisionHash`. See `presets/design-decision-packet.example.json` and `presets/representative-slice.example.json`; replace the slice example's hash placeholders before validating.

Run `node scripts/validate-design-decision.mjs --packet <direction-set.json> --json` to obtain hashes; with a separately recorded decision, run `node scripts/validate-design-decision.mjs --packet <direction-set.json> --decision <decision.json> --slice <slice.json> --json`. The CLI validates identity, source links, content partition and reachable views; it does **not** authenticate a claimed human owner, evaluate direction quality, prove the UI was rendered, or persist any artifacts. A valid JSON decision with `actorKind: HUMAN_OWNER` still requires corroborated real user-channel evidence. A modified packet requires re-presentation and a fresh owner decision. Do not use the sample hash placeholders as proof.

A human decision records `checkpointRef`, `selectedDirectionId` (or explicit `REJECT_BOTH` / rework), `actorKind: HUMAN_OWNER`, an attributable owner response, and rationale where available. Do not fabricate a rationale, actor identity, approval, or channel. Ambiguous input requires clarification. If the owner rejects the proposed set, establish new directions and a new checkpoint instead of silently reusing the old identity.

## Structural packet v2 and pre-edit checkpoint

For new MEDIUM/HIGH structural decisions use the existing DIRECTION_SET with
`schemaVersion: 2` and `structuralEvidence`. Historical v1 packets remain
readable for their original use; do not convert them or use them as a new
structural acceptance. Retained R14 describes the older resource-loading
boundary; E138 supersedes only that boundary for new structural work. Keep
R14's actual composition and rendered-state obligations and immutable lock. Use the same brief, direction identities and authority
rules. See `presets/structural-design-decision.example.json` for an illustrative
packet with synthetic references and digests, not real project evidence.

The extension binds the evidence-linked risk input, frozen baseline evidence
reference/hash and source digest, challenged premises, affected surface IDs,
and required state matrix. Each matrix row identifies a surface, state,
viewport and expected experience outcome. For new source-bound state evidence,
freeze each row's captureContext and transition flag as described in
`verification-contract.md` before selecting a direction. The context includes
physical image dimensions, pixel ratio, platform, theme, locale, role, input,
motion preference and fixture/data identity. Distinct contexts for the same
surface/state/viewport may be separate rows. Every affected surface and every
required row must be represented in each candidate's comparison. Establish
actual required states from the task and source, not from the candidate's
convenient subset. Later state-evidence verification must bind that same matrix.

### Freeze scope before review, not at final assembly

Use the canonical findings-ledger route/component IDs verbatim as
riskInput.affectedScope.targets and each corresponding stateMatrix.surfaceId.
Distinguish a subflow, role or variant through state, outcome and captureContext,
not a new alias for an existing ledger route. Freeze the scoped findings
baseline first (including the initial scratch ledger for an armed project
without one). Bind the separate baseline JSON in
structuralEvidence.findingsBaseline: {path, sha256}; the path is relative to
the same evidence directory as the concept. This is distinct from the
baseline inspection evidence. Run the scope check on the draft before
paying for independent review:

node SKILL/scripts/validate-design-decision.mjs --packet direction-set.json --findings-baseline findings-baseline.json --json

The scope preflight checks exact IDs and, if already bound, baseline bytes.
It does not replace the ordinary packet validator or ledger history check.
The local guard checks the bound baseline against the current pre-edit
ledger and rejects missing/mismatched bindings when a canonical or scratch
ledger exists. A scratch ledger must retain the canonical history prefix.
The final gate checks the exact baseline bytes as well as receipt scope.
No fuzzy aliasing, dropped findings, post-approval ID rewrite, or silent
relabeling of captures. Preserve older approved packet bytes; a genuine
legacy mismatch remains explicitly unverified rather than being repaired
by editing its historical identity. For an already implemented ID-only
mismatch, the separate post-edit reconciliation in
`references/post-edit-acceptance.md` may document the corrected scope and
fresh owner decision, but cannot create or replace pre-edit authority.
For HIGH risk or any structural spatial request, each candidate must have
actual representative full-viewport PNG renders, not only sketches or prose.
Use comparison.evidence entries {ref, sha256, stateId}, where stateId is a
frozen stateMatrix row. Select the same representative rows for every
candidate, covering every affected surface/viewport pair; do not render
every permutation during exploration. Each representative row has its
actual pre-edit full-frame conceptBefore: {path, sha256}. Freeze the
captureContext and before image in the packet, then retain that exact
before image in the final state bundle. A baseline for a new surface
must be the documented adjacent context, not a fictional old UI.
For HIGH risk normally compare three viable directions, or record why two
are viable. At the production checkpoint, a rough prototype must convey
the proposed composition and any behavior that decides between options.
It need not contain a scene object or use a prescribed medium.
An isolated asset preview or text file renamed PNG cannot substitute.
The existing source/decision validators inspect actual image bytes,
decoded pixels, matched dimensions and source identity, not aesthetics.
Each candidate contains structural axes, distinct evidence references/hashes,
reference sources, state treatments, and its own reuse dispositions/shot plans.
The shared inventory has empty dispositions and shots; the validator evaluates
that inventory separately with each candidate's decisions. Spatial requests
include the scene-purpose scan in scene-evidence.md; each concept resolves
its viable affordances as well as direct semantic matches. A candidate may
justify staying separate without a companion integration prototype.
A scene-native claim still needs source-bound evidence. No generic approval
of reuse for a different candidate. A compact decision packet does not require
a separate slice for ordinary quick/standard work, but retain applicable deep
slice and human locks. Identical structural fields or reused concept evidence
fail mechanically; a semantic comparison and real visual review are still
necessary to reject cosmetic variants with renamed fields.

Record the v2 DIRECTION_DECISION separately with selected-direction rationale
and explicit reasons for every rejected candidate. For a human decision, do
not invent the owner's rationale: record the agent's evaluation separately
from the attributable human reply. Freeze baseline, direction packet and
selection before production edits. A separate DESIGN_PRE_EDIT_CHECKPOINT binds
checkpointHash, decisionHash, baselineHash (canonical baseline object),
sourceDigest, authorityRef and captureRef. Obtain the actual source and baseline
identity from the project runner, including relevant scene/assets. Preserve
actual user-channel or delegation evidence separately; a checkpoint cannot
make an author the owner. For an enforced workflow, the trusted caller must
record that checkpoint before the first production edit and protect it against
post-hoc rewriting. A reconstructed JSON, timestamp, hash, screenshot path
or filesystem mtime does not prove chronology or authentic authority.

Run the existing validator with `--packet <packet.json> --json` to validate a
draft and obtain hashes. Before implementation, use `--packet <packet.json>
--decision <decision.json> --pre-edit-checkpoint <checkpoint.json>
--require-structural --evidence-root <run-dir> --project-root <project-root> --json`
(plus the applicable deep `--slice`). For HIGH or spatial decisions, use
portable evidence paths relative to the run directory under the project-local
.design-with-ai folder. In the optional armed concept phase, use the
external scratch/evidence directory before release, then preserve its exact
bytes in the canonical project evidence location after release. Bind baseline.sourceDigest to the actual full project
snapshot (scripts/project-source-snapshot.mjs), not a hash of a list of
chosen files. Before production edits, inspect the current frozen source
again. Store the raw scene scan and representative images beside the
packet. This rejects
legacy/missing/stale structural records and unresolved selection. A zero exit
only means mechanically valid identity and, for HIGH/spatial CLI checks,
conceptEvidence.status BYTES_MATCHED. Programmatic validateAll alone reports
conceptEvidence NOT_CHECKED. Neither is authorization.
For these decisions the preEditCheckpoint also requires conceptReview:
{schemaVersion:1, packetHash, selectedDirectionId, reviewer, inspection,
checks, directions}. Reviewer fields are runId, implementerRunId, channelRef,
context (FRESH_SAME_MODEL, DIFFERENT_MODEL, FRESH_SESSION or HUMAN); use
FRESH_SESSION when the independent runtime is known but the exact model
relationship is not corroborated. Require distinct
actors and actual read-only renders-first review. Inspection is
{visualInput:"ACTUAL_IMAGES", order:"RENDERS_THEN_RATIONALE", readOnly:true}.
Checks contain inventory, constraints, comparability and opportunities,
each {verdict:"PASS",reason}. Directions contain one {directionId, artifactRefs,
verdict:"VIABLE"|"REJECT", reason} per candidate, with all actual concept
image refs and a VIABLE selected direction. Obtain this from the actual
reviewer, not a fabricated JSON. Unresolved criticism or unavailable reviewer
means no qualified direction. Reviewers must check scope, actual scan and
whether apparent constraints are real user requirements/project invariants
or merely inherited design assumptions; existing camera, layout, and
implementation cost are not automatically hard constraints. Keep both
feasible scene-native and conventional choices open. The record is
mechanically checked but does not authenticate a claimed independent actor.
For a scoped scene, the packet additionally requires the world-integration
contract in scene-evidence.md: sceneIntents, per-purpose
sceneCompositions and source-bound contextProofs. A detached extracted
object is not an in-context direction. Include the contextual overview
and actual render recipe paths in the review's artifactRefs in addition
to the representative concept images. The checks object additionally
requires sceneComposition with PASS and a reason covering actual purpose
scope, preserved context and fair evaluation. The independent reviewer
must inspect the actual source and renderer recipe, not only the images.
conceptReview.contextAssessments contains one entry for every contextProof:
{directionId, proofId, verdict: QUALIFIED | NOT_QUALIFIED, checks}.
checks contains sourceIdentity, worldContinuity, taskCoupling and
comparisonFairness, each {verdict: PASS | FAIL, reason}.
QUALIFIED requires all four PASS. A selected in-context proof must qualify.
A rejected exploratory integration does not veto a stronger separate
direction. Do not relabel an unverified claim or hide the scoped source.
The independent review still has to support the selected direction.

`structuralIdentity: MATCHED` is not
permission or completion. The validator deliberately reports
`preEditAuthority: UNVERIFIED`: only an independently trusted host/CI verifier
with corroborated pre-edit capture and real authority can establish chronology
and authorization. The protected consumer path in `codex-stop-enforcement.md`
binds independently enrolled pre-edit/runtime and human-review signatures;
the decision validator itself remains read-only identity verification.
If no such signed evidence exists, protected acceptance stays unverified.
Ordinary local acceptance instead requires the actual owner decision,
independent review, current matched evidence and product tests through the
existing gate; no signatures are required. Do not bless a fabricated record
or skip the existing human approval lock. Do not begin unapproved production mutations. For an
already-edited target, record the missing pre-edit evidence and start a fresh
authorized iteration rather than manufacture an earlier baseline. Until the
trusted integration is available, this is a required workflow/identity check,
not an automatic host enforcement guarantee.

A changed packet (including baseline, inventory, scope or required state
matrix), selected direction, or authority invalidates dependent hashes. For a
compact v2 decision without a representative slice, implementation binding
uses the exact selected decision hash (which binds the packet); when a slice
exists use its hash or the valid refinement result as before. Actual final
source and renders must be checked by the existing completion gate. This
validator alone does not establish that the implementation matches the design.

### Concept review versus final product verification

Pre-edit review asks whether a direction is genuinely viable, visually
strong, fairly compared, source-bound and sufficiently demonstrated in
representative states. It must not demand that real randomization,
server synchronization, production authorization, full localization,
accessibility or performance regression be finished before approving
implementation. It does require plausible preservation of those
invariants and representative concept behavior wherever behavior is
material to the design choice. A changed transition or manual picker
that determines the comparison needs its own concept evidence now.
Do not defer a material design defect. Do not treat simulated outcomes
as production proof. Rework only the missing decisive evidence or
design issue; retain valid alternatives and baseline captures.

The external reviewer records productionObligations as explicit
{id, kind: FUNCTIONAL | ACCESSIBILITY | PERFORMANCE, requirement,
verification} entries (at most 24, unique IDs), bound to the returned
conceptReview. They identify checks that legitimately belong after
integration. At final COMPLETE the product test report must satisfy
each obligation with a corresponding {id, obligationHash, result: PASS,
evidence: {path, sha256}}. obligationHash is hashArtifact of the exact
frozen obligation. Each evidence JSON records id, obligationHash,
sourceDigest, result: PASS, exitCode: 0, command, environment, assertion
against actual final product source. All bytes are verified by the
state gate. This is evidence identity, not proof the declared tests
were executed honestly. Missing obligations cannot yield COMPLETE.
The full independent experience review and existing product gates
remain mandatory; neither a concept review nor a synthetic interaction
test is final acceptance.

For a context proof, the recipe may be a JSON bundle with artifacts:
[{path, sha256, kind: RAW_FRAME | SOURCE | OBSERVATION | INTERACTION_TEST}].
The early and final evidence readers verify all referenced files,
including raw scene PNGs, projection/observation JSON, executable
source text and actual prototype test output; no author code is executed
by the reviewer. Existing recipe sources, projection, sessionChecks
and rawSceneFrames references are also supported. The overview may
appear in rawSceneFrames with its identical hash; other duplicate paths
are rejected. Keep the bundle bounded and include every dependency that
is decisive for the review. The second reviewer receives actual
dependency contents and the extra raw images, not merely their hashes.
Raw scan IDs and inventory IDs may differ; use the explicit included
mapping and actual node sourceRef, not ID equality.

### Bounded re-review and state consistency

Use an existing independent review as the starting point for a repair.
Do not rerender valid alternatives or re-run their tests merely because a
new packet is necessary. Preserve original evidence bytes and capture
labels. Correct the specific open finding, capture affected states, and
update only dependencies and evidence that actually changed. Reopen a
previous PASS only for a changed dependency or a concrete contradictory
observation. A repair is not another blank-sheet exploration.

The external reviewer rechecks the full current source and all evidence
hashes, then reuses blind observations only for byte-identical images
with matching neutral capture labels from the operator-owned prior
review. Changed captures receive fresh visual inspection. The assessment
receives current changed images, the proposed direction's actual images,
all raw source and interaction evidence, historical observations for
unchanged comparisons, and the prior independent findings. It may
disagree with the designer; a changed winner whose images were omitted
requires a full fresh assessment. A verified exact packet/evidence/policy
repeat can reuse the previous verdict without model calls. This preserves
rejection as well as acceptance; never converts REWORK_REQUIRED to
approval. Prior positive findings are not automatically new PASS
verdicts. The current assessment must still account for every check.
Record reused images, fresh images, actual assessment attachments, model
calls and any selection recheck. Do not equate fewer images with a
measured token saving. A bad or missing cache falls back to fresh review.

For RESULT_REVEAL, the proposed and finally selected direction must
supply comparison.consistencyEvidence {path,sha256}, referencing a
JSON report. The chosen prototype must demonstrate data-dependent
outcome consistency before expensive independent review or approval.
Use at least two distinct values; do not make a decorative indicator
or text show a fixed result independently of actual state. The report
has schemaVersion:1, directionId, mode (DISTINCT_RESULTS or
SINGLE_POSSIBLE_RESULT), modeReason, retention (PER_ENTITY or
CURRENT_ONLY), retentionReason, command, representations (unique
names), steps and limitations. Each step records action (COMMIT or
REVISIT), entityId, expectedValue (canonical actual outcome ID),
observed (one canonical outcome ID independently observed from each
applicable representation), and capture {path,sha256} for the actual
PNG. Include all relevant result surfaces, e.g. visual indicator,
visible caption, stored value and accessible output where applicable.
Read the actual DOM/state/visual indicator and normalize through a
documented mapping; do not copy the expected value into observed.
For PER_ENTITY, commit different outcomes to different entities and
revisit the earlier one after both commits. For CURRENT_ONLY, test two
different outcomes without requiring fictional retained history.
SINGLE_POSSIBLE_RESULT is valid only for a genuinely single-outcome
task with a credible reason, independently reviewed. A changed value
must be consistent across all declared representations. Bind real
captures for each step; reuse existing matching frame references
instead of duplicating files, or provide new PNGs. The gate checks
value agreement, order, retained identity and actual evidence hashes,
not honest execution. The reviewer corroborates actual observations
and screenshots, not just asserted canonical IDs. Final product tests
remain required. An unchanged mechanism or simulated concept is not
proof of production correctness.

For mobile and responsive comparisons, evaluate effective target size,
spacing, focus and alternate accessible input in the actual context.
Do not force a single numeric target size across all device types.
Check changed framing across the boundary, zoom, long content and
resizing. For animated/dependent controls, preserve semantic coherence
at rest and throughout the reveal; use a clear focal outcome rather
than additional ornament. Verify final keyboard/touch/assistive
operation in the product. Fix concrete findings, not all conceivable
future imperfections.

## Immutable presentation, explicit response, safe resume

- An agent's recommendation, default order, silence, "continue", a resumed chat, or a display-only reaction cannot approve a direction.
- The selected ID must exist **exactly once** in the displayed set. Candidate titles are descriptive, not stable identifiers.
- A new brief version or modified candidate payload invalidates dependent direction approval. An old response must never be applied to a newly generated alternative.
- While awaiting a choice, do not rewrite or regenerate the displayed packet. Create a new checkpoint and ask again if the proposal changes.
- Resume by presenting the **same** pending checkpoint and candidates. Do not substitute semantically similar newly generated content under the old ID.
- If the original displayed packet or the correlation between presentation and reply is lost, mark approval **UNVERIFIED**, stop any human-locked implementation, and re-present an identifiable checkpoint.
- Source references identify specific versions; `latest`, unversioned names, or content inferred from memory are not sufficient.
- Handoff and post-hoc agent claims cannot mint or upgrade a human approval.

## Representative slice contract

Bind the slice to the selected `sourceDirectionRef` and identify the actual representative artifact. A deep representative slice records, at the level applicable to the flow:
- named high-consequence `flow` and `representativenessRationale`;
- `coveredContent` and explicitly `omittedContent`;
- 1-3 connected `views` / meaningful states, with hierarchy and `contentPlacements`;
- `interactions`, `criticalStates`, `transitions` and reachability, including error and permission boundaries where applicable;
- `responsiveBehavior`, `visualDecisions`, and honest `tradeoffs`.

Keep omission explicit; a slice is not full-product coverage. For linked views, explain each reachable transition and the state it depends on. Do not invent backend states or claim a visual concept is implemented. Continue the applicable approval, rendered review, responsive and accessibility checks before claiming the product outcome.

## Critique, refinement, and handoff

Where a versioned slice is used, critique must identify `sourceArtifactRef`, each relevant finding ID, and the specific observed problem. A refinement references its source and result versions and `causedByFindingIds`; preserved or unresolved findings remain visible. Structural change is not automatically improvement; use actual paired rendered evidence before `RESOLVED` claims.

A developer handoff may carry `briefRef`, `directionSetRef`, `ownerDecisionRef`, `representativeSliceRef`, `critiqueRef`, `refinementRef`, and `approvedDesignContractRef` when present. Omissions are explicit, not filled with imagined artifacts. The handoff **cannot** itself approve anything. If implementation modifies the approved design, report the divergence and re-establish the appropriate approval or verification before claiming conformance.

## Mechanical vs product proof

Identity, candidate membership, source chains, and stale references can be validated mechanically. Structural distinctness, representativeness, design quality, accessibility, and task success still require human/product judgment and DWA's existing real-render/runtime proof. Never report a structural pass as a visual acceptance.
