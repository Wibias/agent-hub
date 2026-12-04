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
as editable design material, not fixed inputs unless actually locked. Compare
keeping and adapting relevant incumbents before assuming the UI alone is at
fault or that new assets are needed. See `scene-composition.md` for scene and
asset choices; the reuse order and approval boundaries below still apply.

## Reuse before inventing UI

For every modifying profile, start from the project's implemented design
system and approved product patterns, not a generic UI template. For the
actual job, inspect relevant existing shared and module-local components,
variants, tokens, assets and representative consumers. Search by behavior
and visual role, not just component names. Read the actual implementation
and a real use site before deciding that a candidate does not fit.

Prefer, in order:

1. Reuse an existing suitable component, layout or interaction directly.
2. Compose existing primitives or use their supported configuration,
   styling, tokens and variants to fit the task.
3. Extend the existing owner when a meaningful gap remains and the change
   is safe for its affected consumers and within authorized scope.
4. Create a new local component, representation or style only when the
   existing options cannot meet the task, accessibility, responsive,
   performance or approved visual requirements without an unsuitable
   compromise. State the concrete reason in the existing design decision.

Do not implement parallel dialog, navigation, form, toolbar, lobby,
feedback or other familiar UI systems just because writing a fresh version
is easier. Reuse the established interaction behavior even if a deliberate
module-specific visual treatment requires a different presentation.
Respect frozen layouts and shared contracts; a broad improvement request
does not by itself reopen explicit project decisions. Do not force reuse
of a semantically wrong or inaccessible component, flatten distinctive
art direction, or turn a local change into an unauthorized shared refactor.

Keep this proportional: inspect the few relevant candidates and actual
uses, not the entire component library. Ordinary primitive reuse needs
no separate inventory, approval, or evidence artifact. Meaningful new
representations and structural/scene choices still use the applicable
existing risk and comparison rules. Identify substantive reuse or
justified new UI in the existing change report; check affected renders and
behavior rather than assuming a shared component guarantees quality.

## Risk is independent of profile

- NONE: evidence establishes no visible impact.
- LOW: isolated mechanical defect with sound inspected composition and known
  affected scope. Fix directly and verify the actual state and context.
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

## Challenge the solution before polishing it

For MEDIUM/HIGH, explicitly identify the assumed container, grouping,
representation, layout, navigation and existing component/asset/scene
opportunities. Load `scene-composition.md` before choosing a direction when
creating or replacing a meaningful representation, reusing assets/components,
or changing spatial composition or camera motion. Run its inventory check for
those cases; incomplete inventory is not evidence that no reusable object exists.
For scene-facing tasks, inspect functional scene affordances in addition to
semantic duplicates, including architecture, framing, reveal and transitions.
Where viable, include a real scene-native alternative before choosing a new
overlay; apply the scene-composition contract rather than inventing another
mandatory preference for 3D.
For each relevant state, identify what should dominate and
what must remain discoverable. Ask whether removing, consolidating or
reusing a region or asset better serves the experience. Compare current or
direct repair against materially different alternatives before editing.

For new MEDIUM/HIGH structural choices, use `design-decision-lineage.md` and
its v2 DIRECTION_SET, independently recorded DIRECTION_DECISION and pre-edit
checkpoint before production edits. Do not replace these with a final
summary or use legacy v1 to satisfy the new contract.

For MEDIUM/HIGH choices, query the decision-specific reference evidence in
`reference-library.md`, including motion and spatial work. Compare positive
and negative/mixed examples with the actual context; retain explicit gaps
rather than inventing reference coverage. This does not lower existing
profile minima or substitute for actual local inspection.

Before production edits, run the early rendered-concept check in
design-decision-lineage.md for HIGH/spatial tasks. Do not turn a draft
identity PASS into permission to edit. Require the actual fresh
concept review before selection is frozen; verify current source and
before images, and use an independently enforced host boundary where
available. If that host is unavailable, state that authority is not verified.

Bound exploration: two to three materially distinct isolated prototypes,
one representative render set per candidate, and one focused correction
pass if a probe fails mechanically. Compare identical task states on the
necessary viewports, not every possible combination. If the required
scene probe is still blocked, preserve the concrete blocker, retain the
unresolved direction and stop production edits instead of spending hours
polishing the incumbent. Escalate only for genuine task-critical uncertainty.
Keep low-risk isolated repairs on the existing quick path.

When the presentation is open, compare at least two viable concepts. For
HIGH, normally compare three when a third is viable (retention/direct repair,
structural alternative, reuse/reframing where applicable) and inspect
representative sketches, slices or reversible render evidence. Different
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
