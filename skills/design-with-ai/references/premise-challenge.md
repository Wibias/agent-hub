# Risk-driven premise challenge

Use before production edits in modifying DWA work, including UI components,
shared primitives, assets, motion, camera movement, and spatial composition.
This contract extends the existing pre-edit review, direction set, and
findings ledger; it does not create another approval system or style template.

## Scope and evidence before classification

Resolve authorized targets and their experience outcome. Inspect existing
project visual authority, shared consumers, adjacent chrome, relevant states,
assets and scene objects. Identify changed visible targets plus affected
consumers and state/viewport families; explain any evidence-based equivalence
classes and exclusions. Unknown consumer coverage is not NONE. Do not audit
unrelated modules or extend authority merely to raise confidence.

For existing surfaces, inspect the current full rendered context and freeze
the existing pre-edit baseline and applicable findings before source changes.
For a genuinely new surface, record that it did not exist and use inspected
adjacent/incumbent product context. Missing actual render access is a blocker
to claiming verified composition; record the reason instead of inventing it.

In a broad visual improvement, treat the existing assets, backgrounds and scenes
as editable design material unless actually locked. Judge retaining, adapting
or replacing them by fit, craft and product continuity, not by source reuse.
Use `scene-composition.md` for substantive asset or scene decisions; the
implementation guidance below does not rank art directions.

## Reuse trusted implementation, not a visual template

After exploring the experience, inspect relevant project primitives and
real consumers. Prefer reuse, composition or safe extension of an
established interaction owner when it fits. Do not fork shared behavior
or abandon accessibility for novelty. Use the existing contract ledger in
`core-design-workflow.md` for what must survive versus what may change.
Keep any reuse rationale in the existing decision, not a new inventory.

## Risk is independent of profile

- NONE: evidence establishes no visible impact.
- LOW: isolated mechanical defect with sound inspected composition and known
  affected scope (`ISOLATED_MECHANICAL`), or one more element of an existing
  group (`MATCHING_ADDITION`): same component and behavior as its neighbours,
  sound inspected composition, and no new control type, layout, dependency
  between controls or shared-component change. If any of that is missing or
  unclear, use the higher risk. Make the change directly and verify the actual
  state and context.
- MEDIUM: meaningful control grammar, asset presentation, composition,
  interaction, motion or shared-consumer change.
- HIGH: new surface/overlay/primary interaction, weak composition, structural
  redesign, repeated structural complaint, result reveal, semantic duplicate,
  camera/scene change or major shared impact.

Use the highest supported risk. Unknown impact, uninspected relevant
composition, or missing classification remains blocked, conservatively HIGH.
Do not downgrade from a small diff, quick profile, green geometry check,
provider choice, or direct implementation authorization. Reclassify when
scope, findings or the premise changes; a lower risk after a structural lead
requires independent evidence, not an author assertion.

The pure helper `scripts/classify-design-risk.mjs` exports
`classifyDesignRisk(input)`. It consumes evidence-linked observations, not
raw diff heuristics; the caller must establish the actual affected scope and
baseline. Example for a focused repair:

```json
{
  "visualImpact": "VISIBLE",
  "affectedScope": {
    "status": "COMPLETE",
    "targets": ["settings/toolbar"],
    "evidenceRef": "impact.json"
  },
  "baseline": {
    "status": "INSPECTED",
    "composition": "SOUND",
    "evidenceRef": "before.png"
  },
  "observations": [
    {"kind": "ISOLATED_MECHANICAL", "evidenceRef": "baseline/label-clipping"}
  ]
}
```

Run `node <skill-root>/scripts/classify-design-risk.mjs --input <risk-input.json>`
with the actual project evidence record. Exit 0 means classified, exit 1 means
blocked, and exit 2 means invalid input. Record the helper result with the
existing pre-edit review. Its evidence
references are declarations: classification is not authentication, actual
render proof, a trusted pre-edit timestamp, or an experience verdict.

## Risk-driven product decisions and pre-edit checkpoint

Use the [early working study](scene-composition.md#before-the-direction-settles)
to challenge the organizing idea while it can change. Apply the formal
risk-driven comparison and authority requirements below at their existing
decision boundaries.

On the compact route in `SKILL.md`, a MEDIUM change needs the classification
above but not the lineage packet, checkpoint, decision-specific reference query
or independent review below. Its receipt stays `PARTIAL` without that review,
and full quality is not claimed. HIGH risk leaves the compact route. The rest of
this section applies to every full workflow.

For new MEDIUM/HIGH structural choices, use `design-decision-lineage.md` and
its v2 DIRECTION_SET, independently recorded DIRECTION_DECISION and pre-edit
checkpoint before production edits. Do not replace these with a final
summary or use legacy v1 to satisfy the new contract.

For MEDIUM/HIGH choices, query the decision-specific reference evidence in
`reference-library.md`, including motion and spatial work. Compare positive
and negative/mixed examples with the actual context; retain explicit gaps
rather than inventing reference coverage. This does not lower existing
profile minima or substitute for actual local inspection.

For HIGH-risk or spatial structural work, stop at the concept checkpoint
before production edits. Use `scene-evidence.md` there when spatial records
apply. The existing rendered-concept check in `design-decision-lineage.md`
requires actual matched full-frame concept PNGs, before images, scoped raw
scene accounting where applicable, independent concept review and the pre-edit
CLI byte check. Do not turn a draft
identity PASS into permission to edit. Require the actual fresh
concept review before selection is frozen; verify current source and
before images, and use an independently enforced host boundary where
available. If that host is unavailable, state that authority is not verified.

Use only the rough work needed to answer the decisive question, then
prepare the existing applicable checkpoint for viable candidates. Compare
like states on useful viewports, not every permutation. If the operator armed
the optional Codex PreToolUse concept phase, use `concept-resume.md` for
continuation and `codex-stop-enforcement.md` for setup/limits. Inspect source
read-only, prototype in DWA_SCRATCH_ROOT, freeze evidence and request required
review/approval. Never disarm or release the phase yourself; a deliberate
PRE_EDIT_AWAITING_APPROVAL pause is not a completed design. Resolve or report
missing evidence for the selected direction and its actual claims;
an unavailable technique is not a reason to block a different sound
direction. Keep low-risk isolated repairs on the existing quick path.

Where the existing decision contract calls for alternatives, compare viable
approaches to the same brief. Let the problem, not a prescribed mix of
methods, determine what the candidates are. Different
palette, radius, blur or spacing alone is not structural diversity. Compare
task focus, proportions, hierarchy, state transitions, product identity,
accessibility, responsiveness, repeated-use cost, performance and complexity.
Record reasons for choosing and rejecting directions. Prefer the least
complex solution that meets the strongest supported experience outcome;
implementation ease is a constraint, not the sole objective.

A good modal, simple controls, shared visual grammar or a static 2D
composition may win. No forced spectacle, new geometry, motion, blur or
container removal. Retain existing mandatory human locks; direct selection
under delegation is not human approval. For MEDIUM/HIGH obtain a fresh
independent render-grounded experience review before claiming full quality.
Where evidence or review is unavailable, report the actual unverified state.
The existing receipt, repair, and verification contracts remain applicable.
