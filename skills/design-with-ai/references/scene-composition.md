# Scene composition and semantic reuse

Load when an asset, representation, camera or spatial choice materially
affects the design. Begin with what the user needs to see, feel or do.
Inspect relevant current renders and real source. Consider the existing
world as material, not a template: remove or replace it, compose differently
within it, or use it directly when that makes a better experience. A plain
control, a new visual world, composition alone, or in-world interaction
can each win. Scope relevant work to the requested product and its consumers.

When desktop is primary, start with a single idea for what someone sees,
does and sees change, not with a list of controls to hide in props. Let that
idea shape both the interaction and its scene: recompose or author assets,
adjust proportion, materials or lighting, and choose a perspective, cut or
movement that supports the action. The scene can change to make a task
naturally legible just as the task can take a different visual form in the
scene. The inherited shot, geometry and layout are not locks unless
explicitly protected. Keep a familiar control or a separate layer where it
is clearer, faster or more accessible. Choose by the experience, not by
how much original art survived or how many controls became objects. If a
reference helps, borrow what makes its focal moment work (for example,
two edges revealing a gap), not a copy of its props or palette.

On phones, preserve the task, state, accessible controls and result. Use a
different composition, static viewpoint or native UI when it works better.
Do not let that adaptation determine desktop framing or limit a valid desktop
idea. Judge both at the scale, pace and input they are actually used at.

For a spatial proposal, understand the actual places, views, geometry,
readability and available behavior. Use documented project tools and look
past asset names where a real affordance matters. Do not infer a live scene,
camera anchor, task capability or accessible interaction from an image.
An idea can propose a new capability or viewpoint; label it as such.
When evidence for a claim is missing, leave the claim unverified, not
fabricated. Do not create a scene inventory for unrelated ordinary UI work.

## Describe the composition honestly

- **SEPARATE_UI:** the machine label for a representation independent of
  the incumbent scene. It covers both ordinary separate controls and a new
  scene in which the controls belong to that new world. Say which in the
  existing reason.
- **DETACHED_ASSET:** an incumbent object or asset taken out of its original
  spatial context, such as extracted geometry, an isolated render or an
  object reused in a new stage.
- **IN_CONTEXT:** the actual subject carries the task in its original scene.
  It retains meaningful relationships to independently recognizable
  surroundings. Framing and the subject itself can change.

These labels describe the relationship to the existing scene, not visual
merit. A newly authored scene can feel more integrated without claiming
original-scene reuse. Seeing a prop that could carry a task does not require
making it an interface. If proposing IN_CONTEXT, verify
meaningful continuity, readability and real state or control coupling with
the actual source and representative product states. A frame pasted over a
panel, a duplicate object or an isolated preview cannot prove that claim.
Rough or simulated concepts are useful for choosing a direction, not for
certifying actual product behavior.

### Structural scene comparison fields

For each scoped scene, structuralEvidence.sceneIntents contains
{sceneId, scanRefs, purposes}. scanRefs must be exactly the actual
sceneScans references for that scene. purposes contains one
{purpose, status: IN_SCOPE | NOT_APPLICABLE, reason} for each of the six
purposes. IN_SCOPE must map to a sceneUse request; NOT_APPLICABLE must
not hide one. This is an intent audit, not a requirement to use all six.

Each direction's comparison.sceneCompositions contains one
{requestId, purpose, mode, reason, contextProofId} per declared request
and purpose. mode is SEPARATE_UI, DETACHED_ASSET or IN_CONTEXT.
Only IN_CONTEXT references a proof; the other two use null.
Each direction also carries comparison.contextProofs (empty when none).
Each proof uses:

- id, sceneId, sourceDigest (the frozen full baseline digest).
- renderKind: LIVE_SCENE, SOURCE_RERENDER or ALIGNED_EXISTING_PLATE.
- contextKind: WORLD or SINGLE_SUBJECT. The latter is only valid if
  all observed source geometry belongs to the task subjects, including
  raw excluded entries. It is not a license to crop an existing room.
- subjectItemIds: actual scoped source nodes with applicable supported
  affordances and REUSE/AUGMENT dispositions for the referenced purposes.
  landmarkItemIds: independent existing world geometry/regions/occluders
  visible in context, not camera nodes or parts of the semantic subject.
  Bind both through the actual raw scan; WORLD needs at least one.
- surfaceId, frameStateIds: actual representative concept PNG state IDs
  for that surface. Cover every compared state at the widest captured
  viewport on that surface. Include narrower in-context states when
  suitable. fallbackReason describes narrower/separate fallback and
  relevant limitations. Do not hide difficult surfaces by mis-scoping.
- framing: {mode: STATIC | REFRAMED | CUT | MOVE, cameraRef, reason}.
  cameraRef names a real inventory camera/anchor or an explicitly
  proposed view ("proposed:..."). CUT and MOVE bind the actual shot plan.
- overview: {path, sha256} for a distinct, actual contextual PNG.
  recipe: {path, sha256} for the actual source/renderer script or executable
  configuration used to create the composition. Include original
  scene/node references, framing and state/projection binding in it;
  preserve any dependencies needed to reproduce the probe.
  These artifacts are hashed and inspected alongside the existing
  concept PNGs. Do not substitute text-only reasoning or copied pixels.

A selected IN_CONTEXT claim must qualify in independent review. An
unselected probe may fail; do not promote it to a verified result.
The validator checks schema, source mappings, state coverage and bytes.
The reviewer checks the actual art, source recipe, context and task behavior.
No direction must claim IN_CONTEXT. Do not self-author that review.

## Choose a technique and use actual tools

Use the relevant project renderer, sketch, code, art or other available
authorized tools according to what would improve the design. Follow actual
source and lineage if relying on a given asset; an incomplete catalog is not
proof that a capability does not exist. Don't start a new engine or acquire
assets to satisfy a quota. If a direction uses new or modified assets,
verify their own source, fit and runtime cost. For sourced assets preserve
asset-specific rights and credits, original bytes and conversion lineage.
Never acquire, execute or publish material beyond authorization.

A scene-facing production decision still accounts for DISPLAY, INTERACTION,
REVEAL, TRANSITION, ORIENTATION and FRAMING relevant to the request.
Recording a genuine opportunity (READY/ADAPTABLE) does not compel using it.
Do not declare it unsuitable merely to keep the current design. For scoped
camera, motion and spatial work use the applicable real source, control,
state, accessibility and performance verification below.

## Representation decisions

Compare intended semantic roles with existing roles. Use explicit,
project-evidenced aliases for different labels of the same role, not
substring or style matching. Review ambiguous/unlabelled items, assigning
their supported roles or documenting why they do not apply. If the inventory
is incomplete, no-match is UNKNOWN. A role match is a design lead, not proof
that the object is capable of the intended interaction. A scene-purpose
match can suggest an opportunity even without a shared semantic role.

For every known match choose one disposition with evidence and tradeoffs:

- REUSE: existing primitive or object meets the outcome.
- AUGMENT: extend or pair it with the minimum meaningful interaction layer.
- KEEP_SEPARATE_WITH_JUSTIFICATION: a separate representation serves a
  materially different purpose, density, interaction or accessibility need.
- NOT_APPLICABLE: the apparent role match or unclassified item is demonstrably
  irrelevant to this request. A bare assertion does not establish that.

Compare actual scope, product fit, hierarchy, cost, interaction, accessibility
and responsive behavior. Neither 3D nor 2D is inherently superior. Do not
force a scene object to be an interface or introduce new assets solely to
avoid reuse. Avoid redundant representations without erasing genuinely
useful comparison, different roles or accessible fallback.

## Camera as an interface primitive

Before production edits, for a camera/scene transition, compare a direct
cut or static view with purposeful travel and other feasible compositions.
Use a cut or move for orientation or reveal, not by default. It can follow
a visible cue: keep the object someone inspects recognizable as the detail
comes into focus. If a state change already reads in the wide shot, stay there.
Explore existing physical affordances and occluded/reachable regions only
when actual scene geometry and product intent support them.

Record a shot plan per transition with existing scene and source/target
anchors, focal subject, framing, visibility/occlusion and label readability,
continuity, purpose, trigger/user initiation, static alternative and reason
for selection, timing/easing, interruption/skip/reversal, repeat-use cost,
responsive behavior, reduced-motion equivalent, accessible controls,
non-renderer fallback and project performance budget. Every representation request declares whether it includes a camera shot.
Multiple shots use separate request IDs. In the concept packet, mark new
anchors in the scoped scene as `proposed:<id>`. They are not observed
inventory or production proof. Verify the implemented view before
claiming it works. Use the existing engine and project's motion language.

## Machine-checkable task record

Use the existing project-owned evidence location (for example
`.design-with-ai` if already established). Keep the inventory and role
dispositions in the existing pre-edit decision record or a referenced
artifact. A project setup/consistency workflow may provide the inventory;
otherwise collect it through scoped inspection. The adapter is portable:
no particular renderer, library, catalog or setup skill is required.

For structural decisions bind the actual scoped raw source observations
in structuralEvidence.sceneScans. Each entry is
{sceneId, format, ref, sha256, included, excluded}. Format DWA_CONTEXT
reads the actual project adapter JSON's dwaInventoryItems and requires
a real nonempty inspections array; a catalog-only context is insufficient.
For other engines/manual authoring inspection use OBSERVATIONS containing
the actual scoped items array (id, kind, sourceRef, semanticRoles).
Preserve the raw collector output separately when normalizing it.
Included groups use {inventoryItemId, sourceIds, reason}, with source
identities tied to the target item; excluded groups use {sourceIds, reason}.
Every observed ID must occur exactly once. Group related parts or irrelevant
nodes rather than generating hundreds of per-candidate dispositions.
Known matching semantic roles cannot be excluded or hidden by grouping,
and spatial objects cannot be hidden in the scene root. Source inspection
can report UNKNOWN runtime coverage; reconcile the remaining render and
scope gaps independently rather than silently promoting its status.
The early byte check and final state verifier read and hash the same raw
scan and account for every entry. This is coverage of that actual scan,
not proof that an author-selected scan was exhaustive or that exclusions
are correct. The independent reviewer/collector must compare it with
actual scoped source and rendering. Do not fabricate observations.

The helper `scripts/design-inventory.mjs` exports
`evaluateDesignInventory(input, expectedSourceDigest)`. It accepts a
versioned evidence-linked record. Use a digest of the independently captured
baseline source, including relevant scene/assets, not an author-selected
digest copied from the inventory. See `presets/design-inventory.example.json`
for shape only; its placeholder digest and references are not evidence.

For current structural scene decisions, each spatial request includes
`sceneUse: {sceneId, purposes, evidenceRef, assetGaps?}`. Each same-scene spatial item
has `affordances: [{purpose, status, reason, evidenceRef}]` for those
purposes. The existing per-candidate dispositions apply to both semantic
matches and READY/ADAPTABLE opportunities; they must explicitly reuse,
augment or justify keeping the representation separate. NOT_APPLICABLE
cannot dismiss an already viable opportunity. ADAPTABLE requires AUGMENT
if used, not a claim that the original already supports it. Missing or
UNKNOWN purpose assessments block the inventory. For each purpose with
complete, observed scoped coverage and all same-scene assessments
UNSUITABLE, record one `assetGaps` entry:
`{purpose, decision, reason, evidenceRef, alternatives}`. Use
NO_NEW_ASSET when the stronger direction does not need new art; otherwise
COMPARE_ASSETS records the viable options actually considered and their
reason/evidence, not a mandatory mix of techniques. Options use
`{kind, status, reason, evidenceRef}` with VIABLE, REJECTED or UNAVAILABLE.
A gap cannot be declared for an unknown or already viable purpose.
A comparison does not grant acquisition authority or prove final geometry.
A candidate may justify a separate representation even if reuse is viable.
Existing nonspatial inventories are unchanged. Do not rewrite signed history.

```text
node <skill-root>/scripts/design-inventory.mjs --input <inventory.json> --expected-source-digest <baseline-digest>
```

Exit 0 = EVALUATED (all declared matches/shot fields accounted for), 1 =
BLOCKED (missing coverage, unresolved match, shot or digest mismatch), 2 =
invalid record. This check is not a scene scanner, authenticating reviewer,
or renderer. It cannot prove the scope is exhaustive, that aliases or
dispositions are truthful, or that a declared render exists. Preserve evidence
from real source and render inspection. Existing source snapshot coverage
may omit binary asset formats; include the actual used assets in the
baseline identity and do not claim freshness for an unbound asset. Future
decision/iteration-proof callers must verify these inputs independently.

## Verify the actual experience

Before completion, compare actual baseline and final composition against the
required state matrix. Capture overview, start, relevant transition samples
or recording, settling and final interaction state, not just one endpoint.
Inspect target readability, framing, occlusion, continuity, control/focus
handoff, rapid repeat/skip/reversal, narrow viewports, reduced motion and
non-WebGL/renderer fallback where applicable. Verify that fallback retains
the same task, state, selection and result; keep accessible controls
discoverable and synchronized rather than hiding keyboard-only proxies.
For scene-native concepts, inspect the whole room, not just an isolated
asset or close-up. Verify actual use of the identified object or region in
context, including before/reveal/settled states where applicable, and that
any synchronized UI or fallback does not compete with the intended focus.
A green asset import or screenshot of a separate model is not scene reuse.
Use measured performance evidence for GPU/frame or loading claims. A plan
and a green inventory check cannot certify the experience. Reassess
dispositions if the source, scope, selected direction or asset changes.
Independent review and the existing verification/repair contracts apply.

Example: a positions screen proposes a new football-pitch representation.
An existing tactics board has the same role via a project alias. Compare
retaining a 2D field for precise accessible selection, integrating an
existing board with synchronized controls, and a hybrid. A camera move
toward the board might clarify the relationship, or an instant cut might
be better on repeated use. Either can win with evidence; ignoring the
existing board, presenting a fabricated anchor, or claiming the quality
from a successful geometry check cannot establish acceptance.
