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
