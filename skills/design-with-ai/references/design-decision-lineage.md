# Design decision lineage (conditional, structural UI decisions)

Use this reference when a structural design decision requires a pre-edit checkpoint or must survive a review, session, agent, or implementation handoff. This extends DWA's existing workflow, findings ledger, and design authority; it is **not** another skill, event store, approval system, or substitute for rendered evaluation.

## Activation and authority

Load after `references/core-design-workflow.md` for non-motion work, or after
`premise-challenge.md` and applicable spatial inspection for motion work, for:
- every modifying MEDIUM/HIGH risk structural choice, including quick work and
  direct implementation; use the v2 structural packet below;
- `redesign-existing deep` with an unresolved structural direction (its existing human-approval implementation lock remains mandatory);
- `build-product-surface deep` when a new structural direction is selected before implementation;
- an explicit selection among proposed structural directions;
- a representative design slice passed across an agent/session boundary; or
- `design-spec handoff` based on an approved deep design.

Do **not** load for a read-only `audit-surface`, a LOW-risk isolated repair, or a bounded spec that already has adequate accepted source identity. An improvement, quick pass or fixed-direction restyle does not bypass this reference if its structural risk is MEDIUM/HIGH. A handoff does not reopen the design process. The target project's existing design authority and locked contracts always win.

A user's authorization to do design work does not by itself approve a particular direction. In workflows with a mandatory human lock (notably `redesign-existing deep`), proceed to implementation only after an explicit human selection of the displayed direction. Elsewhere, explicit design-decision delegation may be recorded as `AGENT_SELECTED_UNDER_DELEGATION`, with the delegation source and scope; **never** call it `HUMAN_SELECTED` or `HUMAN_APPROVED`. Delegation does not bypass a route's mandatory human-approval gate.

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
For HIGH risk, compare three directions where viable, or record the specific
reason only two are viable. Representative concept evidence is required.
Each candidate contains structural axes, distinct evidence references/hashes,
reference sources, state treatments, and its own reuse dispositions/shot plans.
The shared inventory has empty dispositions and shots; the validator evaluates
that inventory separately with each candidate's decisions. Spatial requests
include the scene-purpose scan in scene-composition.md; each concept resolves
its viable affordances as well as direct semantic matches. A viable scene
opportunity must be used or augmented in at least one evaluated alternative.
A justified separate representation may be selected. No generic approval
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
--require-structural --json` (plus the applicable deep `--slice`). This rejects
legacy/missing/stale structural records and unresolved selection. A zero exit
only means mechanically valid identity. `structuralIdentity: MATCHED` is not
permission or completion. The validator deliberately reports
`preEditAuthority: UNVERIFIED`: only an independently trusted host/CI verifier
with corroborated pre-edit capture and real authority can establish chronology
and authorization. The protected consumer path in `codex-stop-enforcement.md`
binds independently enrolled pre-edit/runtime and human-review signatures;
the decision validator itself remains read-only identity verification.
If no such evidence exists, keep the full structural
acceptance unverified; do not bless a fabricated record or skip the existing
human approval lock. Do not begin unapproved production mutations. For an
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

Keep omission explicit; a slice is not full-product coverage. For linked views, explain each reachable transition and the state it depends on. Do not invent backend states or claim a visual concept is implemented. Continue DWA's real rendered review, responsive and accessibility verification, existing pre-code/kill gates, and actual product-quality judgment.

## Critique, refinement, and handoff

Where a versioned slice is used, critique must identify `sourceArtifactRef`, each relevant finding ID, and the specific observed problem. A refinement references its source and result versions and `causedByFindingIds`; preserved or unresolved findings remain visible. Structural change is not automatically improvement; use actual paired rendered evidence before `RESOLVED` claims.

A developer handoff may carry `briefRef`, `directionSetRef`, `ownerDecisionRef`, `representativeSliceRef`, `critiqueRef`, `refinementRef`, and `approvedDesignContractRef` when present. Omissions are explicit, not filled with imagined artifacts. The handoff **cannot** itself approve anything. If implementation modifies the approved design, report the divergence and re-establish the appropriate approval or verification before claiming conformance.

## Mechanical vs product proof

Identity, candidate membership, source chains, and stale references can be validated mechanically. Structural distinctness, representativeness, design quality, accessibility, and task success still require human/product judgment and DWA's existing real-render/runtime proof. Never report a structural pass as a visual acceptance.
