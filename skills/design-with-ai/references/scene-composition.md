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

## Representation decisions

Compare intended semantic roles with existing roles. Use explicit,
project-evidenced aliases for different labels of the same role, not
substring or style matching. Review ambiguous/unlabelled items, assigning
their supported roles or documenting why they do not apply. If the inventory
is incomplete, no-match is UNKNOWN. A role match is a design lead, not proof
that the object is capable of the intended interaction.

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
