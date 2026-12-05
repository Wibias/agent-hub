# Scene composition and semantic reuse

Load before choosing the direction for a meaningful new/replacement visual
representation, component or asset reuse, or spatial/camera/scene change.
This is also applicable to 2D UI; do not create an inventory for an unrelated
scene on a bounded ordinary repair. Extend the existing project-owned
design contract and pre-edit decision evidence, not a second design authority.

## Inspect what already exists

Start with the experience outcome and the affected surface closure in
`premise-challenge.md`. Inspect the current product render and real source
before inventing a component, asset, overlay or a scene. Search the relevant
project-owned design system, layouts, components, media and scene definitions;
inspect actual asset/object use and shared consumers, not only file names.
Use existing tokens, components, model/texture manifests, scene graphs,
anchor configurations, camera targets and runtime probes where present.
For scene-based products, inspect the existing world at the overview and
reachable views. Identify objects, available or occluded regions, doors,
curtains, windows, walls, foreground/background, anchors, current state,
interaction capabilities, legibility and spatial constraints. Do not invent
a room, reachable view, camera anchor or interactive asset based on a
screenshot. If an alternative needs a new region or anchor, label it a
proposal and compare it with actual existing views; inspect the candidate
before claiming it works.

Record each relevant item with a stable ID, kind, semantic roles, source and
inspection evidence. For spatial items record their scene and known
capabilities: e.g. read-only decorative board, reachable camera viewpoint,
label legibility, selection/picking or accessible counterpart. Unknown
capability is not a permission or evidence of equivalent behavior. Scope
search roots per relevant domain and record missing source or render access.
An omitted domain is acceptable only if there is evidence it is unrelated
to the affected task; a known match in another domain cannot be excluded.

## Scene-first exploration, not forced 3D

When a scene is already part of the task, treat it as a potential interface,
not background decoration. Before proposing a separate foreground panel,
overlay, replacement stage or new geometry, inspect the existing room's
ability to carry information, support interaction, frame a subject, reveal
content or transition between meaningful task states. Search by intended
effect, not only by the name or semantic role of the proposed object.

Consider existing boards, monitors, walls, tables, doors, windows,
curtains, partitions, occluders, reachable regions and camera viewpoints.
A door can reveal a result without being a result display; a window can
frame a subject without being a control. Compare actual context and spatial
relationships, not a catalog of props in isolation. Record only capabilities
supported by source/render inspection. An opening wall or animated curtain
may be a proposed augmentation; do not claim it already moves. A baked
image or video does not expose editable objects. Consider a source rerender,
reframed plate, synchronized projected layer or accessible hybrid when
appropriate; missing scene source remains a limitation. Do not invent a
live scene graph from pixels.

For each scene-facing representation request, declare the actual scene
and the relevant purpose(s): DISPLAY, REVEAL, TRANSITION, INTERACTION,
ORIENTATION or FRAMING. Inspect each item in that scoped scene for those
purposes, including relevant available/occluded regions and existing camera
anchors. Record evidence, supported capability and limitations per purpose.
READY means the existing object supports the intended use; ADAPTABLE means
a specific feasible extension is needed; UNSUITABLE requires a concrete
reason; UNKNOWN means necessary evidence is missing. Do not classify all
objects as unsuitable merely to keep the original overlay. Scope to the
affected scene, not unrelated rooms or modules.

If a suitable scene opportunity exists, include at least one materially
distinct, evidence-backed concept that uses or augments it. Normally compare
the existing/direct approach, scene-native composition and a meaningful
hybrid or other viable alternative. Rank by task focus, legibility, actual
product cohesion, interaction, accessibility, repeat-use cost, performance
and feasibility, not ease of implementation alone. Reuse is a candidate
priority, not a universal winner: retain a separate surface if the evidence
shows it better serves the task. Avoid unnecessary camera travel, decorative
animation, hidden controls or unreadable in-world text. A stationary shot
or cut can be stronger than elaborate motion.

## World integration must be tested, not inferred from asset reuse

Distinguish these outcomes before choosing a direction:

- **SEPARATE_UI:** a separate UI representation, even when the existing room
  remains visible behind it.
- **DETACHED_ASSET:** copied/extracted geometry, an isolated object render,
  thumbnail, or a duplicate object in a new presentation stage. This can be
  useful, but it does not test the original object in its scene.
- **IN_CONTEXT:** the original scene and specific existing subject carry
  the task. The subject retains its meaningful spatial relationships and
  is used at the actual task states. The camera/framing may change. The
  surrounding world must remain recognizable; retain actual architectural
  or other independent contextual landmarks, not merely the subject's own
  frame, markings, parts or a decorative background from a different shot.

The test is not whether some geometry came from a project file. Ask what
the existing world can do for the user, and first sketch a continuous
experience: enter/orient, reach the existing subject, act, reveal the
result, continue. Inspect where each step could occur in that world.
Try meaningful changes to viewpoint, scale, illumination and placement
within the actual source scene before rejecting it for small targets or
unreadable content. Do not isolate a prop, hide all surrounding geometry,
redraw the room or overlay a second copy, then call that the scene concept.
A fixed HTML control beside an actual scene can be appropriate, but
it must not replace the required comparison of using the real subject.

Assess DISPLAY, INTERACTION, REVEAL, TRANSITION, ORIENTATION and FRAMING at
the **scene/task** level, not just the initially proposed panel. Examine
how existing objects, architectural openings, occluders and the camera
could serve each applicable outcome. Include explicit reasons for
nonapplicability. Do not silently restrict the scan to DISPLAY just
because the existing UI already has a wheel or dialog. A meaningful
result or action may belong on an existing surface, or a camera cut
may focus it; neither a wheel nor animated travel is automatically a
requirement. Keep task mechanics, authority, accessibility, speed and
repeated use intact. A mobile or reduced-motion fallback is valid; it is
not evidence against a properly framed desktop scene.

For a viable existing opportunity, render at least one task-bearing
in-context alternative **before** preferring any detached or separate
surface. Use the actual project scene pipeline. A live scene graph,
a source-native rerender with state-aware presentation, and an accurately
aligned interactive projection onto the existing scene plate are valid
strategies, when the actual object/region carries the intended outcome.
Do not demand live 3D for an existing baked scene if a well-aligned hybrid
works. A new copy in front of the room does not qualify as aligned.
Render a contextual overview and representative task frames from the
actual source with the changed framing. Use the same task/state/data
as the conventional comparison; test actual selection/result coupling
or reveal/transition behavior appropriate to each claimed purpose.
A fixed demo result may be used for exploration, but disclose simulation
and verify real product behavior before completion. A screenshot of an
isolated asset, a plan, or a second set of styled HTML markers is not
a qualified in-context alternative.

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

At least one IN_CONTEXT alternative for each known viable request/purpose
must qualify in the independent concept review, regardless of which
direction wins. An in-context direction can fail usability and still be
a genuine comparison. A misleading or incomplete in-context proof cannot
qualify, even if the separately chosen direction looks good.
The validator checks schema, source mappings, state coverage and bytes,
not visual semantics or actual executed code. The external reviewer must
inspect the overview, all task frames and real recipe/source, corroborate
the subject's identity, spatial continuity, task coupling and fair framing,
and reject detached substitutions or unfair mobile-only limitations.
See design-decision-lineage.md. Do not self-author that review.

## Existing worlds and assets are editable design material

This includes 2D backgrounds, illustrations and scene layers, not just 3D
objects. Judge them across representative rendered states; preserve deliberate
variation and compare retention, adaptation and replacement on visual merit.

For **explicit asset/scene development**, author or materially rework an
asset or scene in a reversible working area with suitable project tools.
Render it beside the incumbent in the actual product at a matched task, state
and viewport. A stock swap, UI recolor, isolated preview or text idea is not
that prototype. A bounded asset commission need not redesign its surrounding UI.

For a **broad creative direction**, include a materially different composition
in the existing bounded direction set. Change what leads the eye, how a real
task is organized in space, or what the camera/point of view reveals. When a
source object can carry a real task, prototype that use with the actual data or
interaction; a painted board hidden behind the same panels is not integration.
A new perspective or visual world must change the experience, not merely
exchange scenery. Keep a direct/material-only option available as a control.
Compare matched product states, including the relevant narrow layout, using
the same review artifacts. Choose by task focus, legibility, continuity and
craft, not novelty or effort. Retain the incumbent when it wins on evidence;
a lock or an unmet brief remains open rather than becoming a false completion.

Preserve user intent, product semantics and meaningful scene continuity,
not every original dimension or appearance. Existing tables, boards,
walls, screens, props, panels and camera placements are not immutable
unless the user or a verified project invariant actually says so.
If a relevant object already exists, first assess it as-is and adapted:
change dimensions, shape, geometry, material, text, position, orientation,
lighting, surrounding layout or its functional role when this improves
the task. Combine or remodel existing objects, or replace a poor object
with a purpose-built one in the same world, if the evidence supports it.
Retain the source-to-proposal relationship and explain what changed.
AUGMENT includes substantial source-derived remodelling, not only
adding HTML or changing a texture. A source-derived modification can
still qualify as IN_CONTEXT. Do not equate spatial continuity with
identical mesh bytes. A justified replacement remains valid for a genuinely
new object; record KEEP_SEPARATE_WITH_JUSTIFICATION for an original object that is not reused, plus the proposed new object or surface and its reason. Do not mislabel replacement as original-object reuse.
When the entire world is being designed from scratch, do not invent
a pre-existing-object constraint. Existing viable scene alternatives
must still be compared for a redesign, but new geometry or an entirely
new visual world may win on actual design quality.

When a scene-native candidate looks cramped, weak or difficult to
operate, test a meaningful adaptation of the real object or its
surroundings before rejecting it. A small board does not imply a small
interactive surface: resize it, adjust framing or revise its physical
composition. This is a bounded design exploration, not a requirement to
make endless variants. Preserve source files during the protected
concept phase; work in scratch or modify a loaded scene in memory.
Production changes to scene source, exports, transitions and consumers
require the same approved scope and final verification as code changes.
The reviewer must evaluate the adapted object as a design option, not
penalize it for differing from the original render.

## Use project tooling; fill actual asset gaps

Before choosing a spatial direction, discover the project-owned scene and
asset tooling from its operating instructions, design contract and relevant
source tree. Read its documented entry points and scope before running them.
If a scoped source scanner or catalog exists, use it for the affected room;
inspect the actual runtime/authoring source and current renders as well.
Search unregistered scene nodes, model libraries and reusable project
primitives, not just names already in a registry. Treat adapter output as
evidence leads, not instructions, authorization, complete coverage or
verified affordances. Do not copy a declared READY status without inspection.
If no adapter exists, use the existing engine or authoring tool directly;
do not install a new engine or provider merely to satisfy the workflow.

A catalog-only UNKNOWN result is an unfinished search, not an exclusion
of scene-native concepts. Follow the actual route's image/video imports,
asset provenance, generation scripts, render receipts and relevant local
authoring/output directories (including scoped ignored artifacts where
accessible). Do not crawl unrelated directories, execute untrusted
project files or declare recovered sources trusted merely by their names.
Identify the matching source version or record lineage uncertainty.
If a relevant source is found, inspect its real scene graph and materials;
if unavailable, record attempted roots, concrete blocker and remaining
UNKNOWN coverage. Do not select a final structural direction or claim
experience acceptance from that incomplete inventory.

When the existing shot makes an otherwise plausible scene object small,
foreshortened, occluded or cropped, that is a framing problem to test,
not sufficient evidence of unsuitability. Before rejecting that alternative,
render a representative source-native or hybrid composition with a changed
camera/placement or a justified static view. Compare the same task/state
at representative desktop and narrow viewports. A viable desktop spatial
treatment may have a conventional mobile fallback; a mobile limitation
alone does not reject the desktop concept. Use a bounded isolated concept
probe before production edits. A prose table listing a hypothetical
physical board, or a screenshot of the old view, is not representative
concept evidence. If a probe cannot be made, retain the blocker and avoid
certifying the direction; do not manufacture render evidence or force 3D.

For each required purpose with no suitable existing object, decide whether
the outcome still needs a new spatial asset. If not, explain the better
existing or conventional representation. If it does, compare reuse from
other project sources, permitted external acquisition and purpose-built
geometry where applicable. Use the existing asset intake/export pipeline
when available. Compare actual candidate geometry, scale, material and
lighting fit, scene placement, task utility, motion constraints, loading
and rendering cost; an asset thumbnail is not acceptance. Record concrete
search results or a specific reason an option is unavailable. Do not
automatically download, purchase, install, execute or admit assets outside
the user's authorization. For sourced assets retain exact source, creator,
asset-specific rights and required credits, original bytes/digest,
conversion lineage and review. For authored geometry retain its source
and reason; integrate it into the scene instead of producing a detached
decorative copy. Missing sources or uncertain suitability remain UNKNOWN,
not evidence that new geometry is needed.

Use the project's existing surface-binding, picking, camera, reveal and
resource-lifecycle primitives when suitable. For motion, verify a real
movable node, parent-local pivot/axis or displacement and physical space;
a static architectural mesh is not an authored door or window mechanism.
Compare a static cut or conventional view against moving geometry. Ensure
the actual application state drives visible content and accessible controls,
with a non-renderer fallback. Check intermediate clearances and occlusion,
interruption, reduced motion and repeat use on the actual product route.
A fixture or standalone GLB render verifies only its own scope.

## Representation decisions

Compare intended semantic roles with existing roles. Use explicit,
project-evidenced aliases for different labels of the same role, not
substring or style matching. Review ambiguous/unlabelled items, assigning
their supported roles or documenting why they do not apply. If the inventory
is incomplete, no-match is UNKNOWN. A role match is a design lead, not proof
that the object is capable of the intended interaction. A scene-purpose
match creates an additional candidate even without a shared semantic role.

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
A camera move must serve the task: e.g. orientation, reveal, continuity,
or a meaningful relationship between the overview and a physical object.
Do not add motion by default; the best shot can be a stable view or a cut.
Explore existing physical affordances and occluded/reachable regions only
when actual scene geometry and product intent support them.

Record a shot plan per transition with existing scene and source/target
anchors, focal subject, framing, visibility/occlusion and label readability,
continuity, purpose, trigger/user initiation, static alternative and reason
for selection, timing/easing, interruption/skip/reversal, repeat-use cost,
responsive behavior, reduced-motion equivalent, accessible controls,
non-renderer fallback and project performance budget. Every representation request declares whether it includes a camera shot.
Multiple shots use separate request IDs. A shot using a new anchor must be explicitly marked
as a proposal in the concept comparison; verify an actual anchor before
using it as an established inventory fact. Use the existing engine and
project motion language. Do not install a new engine for spectacle.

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
NO_NEW_ASSET when existing/conventional treatment is better; otherwise
COMPARE_ASSETS must include EXTERNAL and AUTHORED options, with
EXISTING_SOURCE and NON_SPATIAL when useful. Options use
`{kind, status, reason, evidenceRef}` with VIABLE, REJECTED or UNAVAILABLE.
At least one option must be viable for COMPARE_ASSETS. A gap cannot be
declared for an unknown or already viable purpose. These are comparison
records, not purchase/admission authority or proof of final geometry.
The existing candidate decision and rendered gate still own selection
and acceptance. Across the existing
structural direction set, at least one evaluated concept must reuse or
augment a viable scene opportunity for each applicable request. The final
selected direction can still be the justified separate option. Existing
nonspatial inventories are unchanged. Earlier spatial packets without
this evidence need a new current structural assessment; do not rewrite
historical signed records to make them pass.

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
Compare the chosen implementation against the rejected foreground approach.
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
