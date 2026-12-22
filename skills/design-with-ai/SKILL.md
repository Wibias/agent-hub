---
name: design-with-ai
description: >-
  Use for visible product-UI design: polish dashboards/screens, redesign or build product surfaces, write design handoffs, or improve motion, assets and interactive scenes. Penpot MCP product-design work includes design-system audits, visual-token cleanup, screen design, components, variants, palette, component style, spacing, and typography. Explicit Impeccable requests use the integrated DWA command route. Not for backend, module interfaces (codebase-design), general code review, non-UI charts/reports, linear video or copy-only edits.
---

# Design with AI

Design the requested experience, not just the first defect you can fix.
For explicit DWA anti-slop detector or registry maintenance, resolve the
signal as the target and use the calibration route below. For product work,
resolve the actual surface, audience/job and authorized outcome. Recover
a known target and its current review state from the active project or ledger;
if a material target remains missing or ambiguous, ask before loading workflow
references. Read `references/hard-invariants.md` before acting. Preserve product
behavior, accessibility, security, explicit design locks and write authority;
existing layouts, components and assets are not locks on their own.

When building or materially changing a state-changing core workflow, use the
[existing verification contract](references/verification-contract.md) as soon
as that workflow is runnable, before handoff. Exercise the key action through
its visible result and the next relevant state. Compare what actually changed
and what must remain against the underlying state; a success message alone
is not evidence. Fix confirmed in-scope failures and replay the same path
plus a known-good case. If the running workflow is unavailable, report it as
unverified. Do not start a new browser pass just for copy or visual polish
that does not affect a state-changing core workflow.

## Choose the entry by the decision still open

| Request / command | Start here |
|---|---|
| Open concept, genuinely open visual world, or fundamental redesign | `references/scene-composition.md` now. Explore in authorized reversible media, including isolated State Studio; this is not production selection. For product implementation use the matching `redesign-existing` or `build-product-surface` contract below. |
| Ordinary improvement or isolated defect | `improve-existing [quick|standard|deep]` → [existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode); default standard. Quick requires inspected LOW/NONE scope. No open concept exercise for a sound incumbent. |
| Read-only audit or authorized restyle | `audit-surface` / `restyle-existing` → [existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode); default standard. Audit does not edit; restyle does not reopen IA. |
| `redesign-existing [standard|deep]` / `build-product-surface [standard|deep]` | Default deep. For an open brief use the creative entry first. At the applicable product decision or implementation, use the [existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode) / `references/new-product-surface.md` respectively. |
| Exact reviewed direction, same-target PARTIAL or same-turn compaction | `references/concept-resume.md` first. Do not replay discovery or reopen a reviewed direction just to record approval. New scope or an open direction is not a resume. |
| `design-spec` / `design-spec handoff` | `references/design-first-prompting.md`; load `references/developer-handoff.md` for an implementation-ready handoff, not for an ordinary prompt. |

A narrow defect, a known solution and an open creative brief are different jobs.
When the brief is clearly open, read the invariants and the scene-composition
entry before settling on an organizing idea. Read the relevant section
separately if combined output cuts it off. Start from the user's job and what
must survive; use that entry to test the assumption that would change the
design. Choose further reads for a real design question, not because the task
may eventually ship. Neither an isolated preview nor general
permission to redesign is authorization to implement a specific direction in
production. For a vague polish request or unclear uncommanded route, read
`references/design-methods.md`; vague polish uses `improve-existing standard`.

If the working view's spatial arrangement could determine whether someone can
see what their action changed, use the existing
[working-view study](../../knowledge/design-references/examples/spatial/README.md#rework-one-real-working-view)
on a relevant working state before committing to a direction or repair.
This also applies when reviewing an existing spatial arrangement; it does not
turn unrelated work into a spatial study.

When creating, materially changing, or assessing a 3D setting (including a
rendered backdrop), use the
[room quality checks](references/scene-construction.md#room-quality-in-the-working-view)
in the first relevant working view. If the in-scope flow includes a spatial
handoff into use, including in a read-only audit, trigger it in the running
preview, view the handoff in motion and perform the first available action at
the destination. Compare the two work views and the actual release into use
using [Scene Construction](references/scene-construction.md#compose-for-the-actual-cadence).
Endpoint stills or a sped-up run that skips the movement do not verify it;
if it cannot be viewed, leave the handoff unverified. A bounded repair need
not reopen the room.

When authoring, changing, or reviewing a fitted 3D assembly or a mechanism
that moves past other geometry, run the applicable source-geometry check in
[Scene Construction](references/scene-construction.md#fit-and-motion) during
blockout and again on the final source. Do this without waiting for a visible
defect or a user request for a collision check. This does not apply to a
camera-only move. Without usable geometry or coverage, report the fit or
travel as unverified, not clear.

## Route other work only when it applies

| Request / command | Owner reference |
|---|---|
| Implement explicitly requested motion, including product camera motion: `motion-build <target-or-description>` | `references/motion-build.md`, not a motion audit. |
| `motion-opportunities` / `motion-audit` / `motion-review` | `references/motion-workflows.md`. |
| `motion-optimize` / `motion-name` | `references/motion-performance.md` / `references/motion-vocabulary.md` respectively. |
| `learn-design-taste` | `references/taste-correction-retention.md`, only for explicit persistence. |
| Explicit `impeccable <verb>` (including legacy command aliases) | `references/impeccable-routes.md`. Internal `internal/impeccable` is not a separate skill; casual praise does not invoke it or authorize engine use. |
| Penpot product design | Same design route, with `references/penpot-integration.md` for product design. Penpot server, authentication and protocol work stay out of scope. |
| Actual post-edit scope reconciliation or protected consumer enrollment | `references/post-edit-acceptance.md`; `references/authority-coordinator.md` only for requested protected authority maintenance. |

For detector maintenance only, read these sections in `references/` as
consumer contracts, not instructions to run a product workflow:

- Check scope and authority in `existing-ui-workflows.md` (Auditable provider Gate)
  and `core-design-workflow.md` (Workflow authority matrix). Check the rule's
  provenance with `source-evidence.md` (Evidence classes) and `reference-library.md`
  (Query contract); fixture coverage is not external design evidence.
- Check what a hit means in `quality-stack.md` (Canonical rules) and
  `taste-workflow.md` (6. Gate). Use `baseline-ui.md` (Anti-slop floor) and
  `micro-craft.md` (Core principles) to distinguish a defect from intentional craft.
- Apply `anti-slop-gates.md` (Source calibration contract, including registry
  provenance); for rendered rules use `rendered-slop-review.md` (Calibration
  contract) for the matrix instead. Verify with `verification-contract.md`
  (Mechanical checks). A detector-only change is not a live UI review.

Choose tools by the question and its authorized source or destination, not by
whether the user names a tool. For a useful bounded canvas, design-source,
authored scene, frame review or targeted browser diagnosis, use the matching
[optional tool route](references/optional-design-tools.md). This includes local
HTML to editable design studies, Storybook MCP, component regression, design tokens, Rive React, text fitting,
motion checks, rigged actors, procedural gait and grips, seeded buildings, navigation, playable NPC interactions, game feel and boss encounters, combat VFX and elemental reactions, seeded dungeons, environmental puzzles, particle weather, WebGL finishing,
optional static tiling, Unreal gameplay checks, optional automatic skinning,
procedural PBR with Material Maker and Codex Material Maker, Blender to Three.js, scroll-driven scene tours, 2.5D projection from a still,
static and animated GLB delivery, optional 3D Tiles, VRM gestures, interactive IK, physics, automatic framing, terrain, lightmaps, photo reconstruction, camera clearance,
captured Gaussian splats, pixel art and its post-processing, Tiled levels, Godot scenes
and optional Unity projects. Keep linear shots
and MP4s in `video-production`.
Otherwise work in the project's existing medium without probing those tools.
Use the Creative Library via `references/reference-library.md` for specific
inspiration, evidence or a technique. Use `references/scene-construction.md`
for an editable study when spatial relationships can change an open direction,
or for concrete build/diagnosis. Use `references/perceptual-hierarchy.md` only
for an unresolved visual hierarchy, grouping or salience question. A requested
product sound cue uses the shared [sound effects reference](../video-production/references/sound-effects.md);
do not add sound or motion by default.

## On product decisions, edits and completion

The selected implementation workflow owns required reads. Use
`references/core-design-workflow.md` for product/composition contracts and
target-specific guidance, and `references/premise-challenge.md` before visible
production edits. Preserve applicable source evidence, risk-driven independent
review and owner selection before qualifying the direction or writing production;
`references/design-decision-lineage.md` owns the structural checkpoint, not
scratch exploration. Apply the existing ledger and
repair workflow to the chosen direction, not to choose one by ease of repair.

Follow the phase-specific [verification route](references/verification-contract.md#read-by-applicable-section).
Keep actual visual/functional evidence, unresolved findings and limits separate.
Ordinary acceptance is local; no protected-signing setup unless explicitly
requested or independently required by the repository. Never infer approval,
complete evidence or a visual pass from a green mechanical check. For existing
optional trusted Codex hooks only, see `references/codex-stop-enforcement.md`.

## Finish a visible change

Loading this skill completes nothing. These are the steps every visible change
ends with; for quick work with LOW or NONE risk they are the whole job.

1. **Before editing**, read in full `references/hard-invariants.md`,
   `references/premise-challenge.md` and the reading route of the chosen
   workflow. Capture the current surface, check its open findings in
   `.design-with-ai/findings-ledger.json`, and write down the risk input for
   `scripts/classify-design-risk.mjs`. MEDIUM or HIGH leaves the quick path.
2. **After the last edit**, read `references/verification-contract.md` in full
   and look at the running result: at least two states or sizes, including the
   one most likely to break. Import new defects into the ledger.
3. **Record it** with
   `node <skill-root>/scripts/change-receipt.mjs record --input <receipt.json>`.
   The input format is in `references/change-receipt.md`. A later UI edit ends
   the receipt; look again and record again.
4. **Report** the verdict and everything still open. If a step was missed,
   do it now and say so. Never fill in a receipt for checks that did not happen.

## Reference map

Read by task, not as a startup checklist. The evaluation inventory below lists
other conditional resources.

- `references/hard-invariants.md`: safety, authority and decision boundaries.
- `references/design-methods.md`: ambiguous/no-command routing.
- `references/scene-composition.md`: open creative work.
- `references/concept-resume.md`: exact continuation and evidence reuse.
- `references/verification-contract.md`: product evidence and completion.

<!-- eval:references -->
- scripts/contact-clip.mjs -- when to read: Play a fitted two-foot and hand hold on a moving platform in Three.js.
- references/godot-traversal.md -- when to read: Check the optional ItsAshn GDScript motion database in a Windows Godot release export.
- scripts/godot-traversal.gd -- when to read: prepare an isolated GDScript motion library for a Godot test
- references/character-traversal.md -- when to read: Can my Three.js player jump up a low step or climb a fixed ledge without hitting the ceiling?
- scripts/character-traversal.mjs -- when to read: plan a measured jump or climb and replay or cancel its accepted samples
- references/reality-capture.md -- when to read: unposed overlapping photographs for a static 3D view
- scripts/camera-reconstruction.py -- when to read: CPU pose recovery and undistortion before Brush
- references/spatial-quality.md -- when to read: camera clearance, proxy surfaces or animated contact
- scripts/geometry-validation.mjs -- when to read: swept camera clearance against world-space triangles
- references/gaussian-splats.md -- when to read: a captured environment, posed Brush training set or Spark and SplatTransform handoff
- references/pixel-art.md -- when to read: a directional sprite sheet, shared palette or tile art
- references/tilesets-and-levels.md -- when to read: Tiled maps and Godot runtime collision
- references/pixel-postprocessing.md -- when to read: lights, ripples, aberration, bloom or fog over a pixel-art canvas
- scripts/sprite-assets.mjs -- when to read: validate indexed sprites and orthogonal map data
- tests/web-levels.test.mjs -- when to read: checking static GLB exclusions before packing
- tests/sprite-assets.test.mjs -- when to read: regression testing the sprite and map validator
- references/godot.md -- when to read: interactive Godot scenes, editor connection and play checks
- references/godot-motion.md -- when to read: crossfade Godot poses, release physical bones or test optional motion matching
- scripts/godot-motion.gd -- when to read: hand an AnimationTree pose to physical bones and reset
- scripts/godot-motion-matching.gd -- when to read: query a trusted Godot animation database with the optional native extension
- references/unity.md -- when to read: an existing or explicitly chosen Unity interactive project
- references/fbx-comparison.md -- when to read: compare a baked FBX across Unity and Unreal
- scripts/fbx-reference.cpp -- when to read: sample a baked FBX using ufbx
- scripts/FbxSamples.cs -- when to read: sample a Unity FBX import in a disposable project
- scripts/unreal-fbx.py -- when to read: sample the legacy Unreal FBX importer
- scripts/compare-fbx.py -- when to read: compare FBX sample grids and morph weights
- references/asset-variants.md -- when to read: compose modular USD worlds or measure outfit clearance
- references/character-deformation.md -- when to read: check joint directions or swept cloth contact
- scripts/continuous-contact.py -- when to read: test continuous triangle contact between mesh samples
- scripts/world-bones.py -- when to read: export evaluated Blender joint frames
- scripts/world-bones.mjs -- when to read: sample complete Three.js bone frames
- references/parametric-worlds.md -- when to read: build a modular street or replay an LOD reduction
- scripts/build-parametric-world.py -- when to read: construct Manifold street shells
- scripts/street-nodes.py -- when to read: author editable repeated facade ledges in Blender
- scripts/replay-lod.py -- when to read: reduce topology-compatible static props
- scripts/scene-variants.py -- when to read: compose selected USD variants and scatter
- scripts/restore-scatter.mjs -- when to read: recover missing translation instances in Three.js
- scripts/garment-clearance.py -- when to read: measure clothing clearance against a closed body
- references/interactive-rive.md -- when to read: building or checking a data-driven Rive component or a local interactive graphic with its own state machine
- references/unirig.md -- when to read: explicit automatic skinning for an existing unrigged mesh on a prepared Windows runtime
- scripts/unirig-local.py -- when to read: a local two-stage UniRig job with pinned checkpoints
- scripts/unirig-check.py -- when to read: verify exported weights and a local pose in bpy
- scripts/native_mha.py -- when to read: preparing the reviewed UniRig SDPA adapter
- references/character-creation.md -- when to read: reusable MPFB actors with weighted rigs
- scripts/character-assets.py -- when to read: probe the local bridge or explicitly create a test pair
- references/web-3d-optimization.md -- when to read: a static GLB needs KTX2, meshopt or multiple detail levels
- scripts/optimize-web-3d.mjs -- when to read: generating guarded static GLB variants with native gltfpack
- scripts/verify-web-3d.mjs -- when to read: loading KTX2 and meshopt levels in a real WebGL renderer
- references/character-interaction.md -- when to read: interactive reach, grip or foot IK on a skinned character
- scripts/character-ik.mjs -- when to read: checking target reach and CCD bone links
- references/procedural-worlds.md -- when to read: procedural landscapes, foliage distribution or progressive lighting
- references/procedural-dungeons.md -- when to read: seeded room-and-corridor floors, blocked paths, loops or clearance checks
- references/environmental-mysteries.md -- when to read: an exploration puzzle with physical clues, gates and a final input
- scripts/terrain-generator.mjs -- when to read: exporting a finite landscape in the isolated terrain runtime
- scripts/world-scatter.mjs -- when to read: seeded terrain noise or masked instancing on a static surface
- scripts/lightmap-study.mjs -- when to read: testing accumulated lighting on disposable meshes
- references/material-maker.md -- when to read: authoring editable PBR maps or diagnosing Windows Material Maker exports
- scripts/material-export.py -- when to read: preparing the private Windows renderer or exporting a reviewed .ptex graph
- scripts/material-validation.py -- when to read: checking decoded texture size, normal and packed ORM channels
- tests/test_material_export.py -- when to read: regression testing startup, export logs and PNG checks
- references/blender-gltf.md -- when to read: a local procedural Blender asset, baked PBR map or exported GLB needs checking in an interactive Three.js view
- references/local-ui-study.md -- when to read: a local editable OpenPencil study, Pretext measurement or isolated Motion Debugger critique answers a distinct question
- scripts/local-design.mjs -- when to read: invoking a provisioned Blender, glTF, UI study or Rive tool
- references/concept-resume.md -- when to read: same-task continuation of an existing armed concept phase or already implemented PARTIAL; protected review handoff, focused repair or approval record; no new brief or direction
- references/post-edit-acceptance.md -- when to read: actual post-edit canonical scope correction, formal acceptance reconciliation or consumer-authority enrollment
- references/authority-coordinator.md -- when to read: explicitly requested protected consumer registration or maintenance of the optional existing authority host only; never ordinary design completion
- references/change-receipt.md -- when to read: recording a finished visible change, or setting up or diagnosing the Claude Code push check
- scripts/change-receipt.mjs -- when to read: record or check a receipt for the current content of changed UI files
- scripts/claude-push-check.mjs -- when to read: maintaining the optional Claude Code hook that asks for a receipt before a push
- tests/change-receipt.test.mjs -- when to read: checking receipt freshness and push detection
- references/hard-invariants.md -- when to read: after target resolution and before acting on any design-with-ai workflow
- references/design-methods.md -- when to read: vague polish or ambiguous uncommanded routing; not a prerequisite for a clearly open concept
- references/existing-ui-workflows.md -- when to read: audit-surface; improve-existing; restyle-existing; redesign-existing
- references/audit-surface-evidence.md -- when to read: audit-surface standard/deep; provider finding relevance; non-text contrast or widget/keyboard claims
- references/new-product-surface.md -- when to read: build-product-surface
- references/core-design-workflow.md -- when to read: existing/new-surface workflows at the applicable product decision or implementation; use the Contract Ledger earlier if constraints are unclear
- references/design-decision-lineage.md -- when to read: MEDIUM/HIGH modifying structural choice at any profile; explicit direction selection; cross-session representative slice; approved-deep-design handoff
- references/source-evidence.md -- when to read: when the non-motion workflow meets the evidence trigger in hard-invariants.md
- references/reference-library.md -- when to read: specific inspiration/construction question as useful; after source-evidence when the formal evidence trigger applies
- references/penpot-integration.md -- when to read: resolved target/source is a Penpot file, design system, or MCP session for product-design work
- references/optional-design-tools.md -- when to read: a resolved editable 2D canvas, design file, authored 3D scene, product-motion capture, or targeted browser trace could answer an in-scope question
- references/paper-canvas.md -- when to read: the task or project identifies the authorized Paper destination for a 2D study or design handoff
- references/design-guidance.md -- when to read: unresolved chart/native/interaction/text-layout/accessibility guidance question
- references/ux-copy-research-evidence.md -- when to read: actual UI copy defect or supplied user research that affects a resolved product interface
- references/perceptual-hierarchy.md -- when to read: concrete hierarchy, grouping, figure/ground, or visual-salience question remains unresolved
- references/data-visualization.md -- when to read: target contains charts or analytical visualizations
- references/desktop-monitoring-surfaces.md -- when to read: resolved full desktop monitoring UI has a dense metric strip, chart, process table, inspector or consequential process actions
- references/mobile-web.md -- when to read: browser/PWA target has material phone/tablet platform behavior
- references/native-mobile.md -- when to read: actual native/mobile target or platform-specific native behavior
- references/react-native-motion.md -- when to read: React Native/Expo motion build/review/optimization reasoning
- references/direct-manipulation.md -- when to read: direct drag/swipe/throw/reorder/sheet gesture mechanics
- references/durable-design-contract.md -- when to read: explicit multi-surface design-system/design-contract persistence
- references/taste-correction-retention.md -- when to read: explicit approved design-taste correction retention workflow
- references/premise-challenge.md -- when to read: modifying visible work before production edits, across all risk levels and profiles
- references/scene-composition.md -- when to read: first for open creative work (including non-spatial); also meaningful representation, spatial/camera/scene or substantive asset decisions
- references/scene-construction.md -- when to read: exploring, building or diagnosing a spatial relationship, or studying a camera or medium decision
- references/critique-protocol.md -- when to read: image capability/early critique section for a visual study; applicable full independent review for structural selection or final acceptance
- references/scene-evidence.md -- when to read: preparing or verifying an applicable existing source-backed scene decision or shot record
- references/quality-stack.md -- when to read: improve-existing and final polish phases
- references/taste-workflow.md -- when to read: a material art-direction or craft question, or the selected workflow’s required taste pass
- references/anti-slop-gates.md -- when to read: anti-slop gate, contextual-default cluster review, or audit verdict
- references/rendered-slop-review.md -- when to read: rendered detector maintenance (Calibration contract only), or rendered web target plus browser JavaScript evaluation for structural anti-slop evidence
- references/cross-surface-slop-review.md -- when to read: task spans two or more distinct rendered web surfaces and asks for systemic consistency, redesign, or macro-reuse review
- references/baseline-ui.md -- when to read: baseline quality pass; also applicable read-only operator-surface audit for task-first acceptance
- references/micro-craft.md -- when to read: craft quality pass
- references/design-first-prompting.md -- when to read: design-spec
- references/developer-handoff.md -- when to read: explicit design-spec handoff or a developer implementation handoff for a resolved UI design
- references/motion-build.md -- when to read: motion-build, or only the repeat-use check in section 7 for motion-review of frequent feedback
- references/motion-workflows.md -- when to read: motion-opportunities; motion-audit; motion-review
- references/motion-performance.md -- when to read: motion-optimize
- references/motion-vocabulary.md -- when to read: motion-name
- references/autonomous-repair-loop.md -- when to read: improve-existing modifying work after baseline/ledger freeze and before source edits
- references/verification-contract.md -- when to read: modifying workflows before completion
- references/durable-findings-ledger.md -- when to read: existing UI modifying work before editing and final ledger reconciliation
- references/codex-stop-enforcement.md -- when to read: configuring/troubleshooting Codex Stop hooks only
- tests/evals/cases.jsonl -- when to read: before skill evaluation
- tests/evals/penpot-cases.jsonl -- when to read: Penpot adapter acceptance and ownership boundaries
- tests/evals/regression-cases.jsonl -- when to read: retained regressions
- tests/evals/regression-lock.json -- when to read: regression integrity
- references/impeccable-routes.md -- when to read: explicit-only command compatibility within canonical DWA
- references/utility-surfaces.md -- when to read: compact browser-extension popups and embedded utility controls
- references/physics-simulation.md -- when to read: interactive release, joints, collisions or repeatable rigid-body steps
- scripts/physics-simulation.mjs -- when to read: driving Rapier holds, releases and recorded world poses
- references/camera-composition.md -- when to read: automatic framing for a Three.js product view
- references/scroll-scene-tours.md -- when to read: scroll-driven camera chapters, mood blending or a free-orbit handoff in Three.js
- references/depth-mapped-layers.md -- when to read: a camera-projected 2.5D scene from a still with depth, normal and mask passes
- scripts/camera-planner.mjs -- when to read: planning view candidates or seeking a camera pose
- tests/physics-camera.test.mjs -- when to read: checking fixed steps and camera replay with local packages
- references/component-catalog.md -- when to read: looking up project components through local Storybook MCP
- references/design-token-sync.md -- when to read: mapping approved design variables to CSS and Tailwind
- references/textured-actor.md -- when to read: compare a textured multi-part skinned GLB in Khronos, Three and Godot or compare full sampled motion and stance
- scripts/cross-engine-motion.py -- when to read: compare full sampled motion and stance
- scripts/motion-recording.py -- when to read: optional Rerun timeline for a motion report
- scripts/actor-surface.mjs -- when to read: verify reviewed maps, joints, bind matrices and clip channels
- references/actor-comparison.md -- when to read: validate a reusable Blender character across Three.js and Godot
- scripts/compare-actor.mjs -- when to read: compare approved GLB poses, morph weights and material factors
- references/animated-delivery.md -- when to read: compressed animated GLBs or optional tiled worlds
- references/vrm-bridge.md -- when to read: a reusable VRM humanoid or VRMA across proportions
- scripts/component-query.mjs -- when to read: querying a verified local component catalog
- scripts/token-css.mjs -- when to read: building or checking approved CSS variables
- scripts/compare-take.mjs -- when to read: checking joint and morph differences over a loaded clip
- scripts/optimize-animated-glb.mjs -- when to read: packing an embedded animated GLB copy
- tests/bridges.test.mjs -- when to read: checking token drift and animated variant rejection
- references/component-regression.md -- when to read: test real stories for token, state, keyboard and visual drift
- scripts/component-token-lint.mjs -- when to read: lint explicit project-local DTCG inputs with a JSON config
- scripts/compare-component-pngs.mjs -- when to read: compare approved and candidate component captures
- references/procedural-locomotion.md -- when to read: a skinned actor changes gait or must pick up and transfer a prop
- references/animation-blending.md -- when to read: blend forward gaits, wave while running or search a motion database in Three.js
- scripts/animation-controller.mjs -- when to read: drive the KinemIQ mannequin from a blend tree or motion matcher
- scripts/character-locomotion.mjs -- when to read: bind and seed a KinemIQ walker on explicit ground
- scripts/contact-lock.mjs -- when to read: apply arm IK with a pole, wrist orientation and finger curl
- references/procedural-architecture.md -- when to read: generate seeded houses with aligned interior layouts
- scripts/export-lived-house.py -- when to read: export a checked house and matching layout
- references/navigation-and-crowds.md -- when to read: plan door traversal or crowd movement
- scripts/house-navigation.mjs -- when to read: build navcat collision proxies and query an entrance
- references/static-tiles.md -- when to read: optionally tile a static textured OBJ for streaming
- scripts/check-static-tiles.mjs -- when to read: audit explicit local tile manifests and GLB references
- references/unreal-gameplay.md -- when to read: optionally test Unreal pawn movement, blocking and reset
- scripts/unreal-gameplay.ps1 -- when to read: run the paired Win64 native collision fixture
- references/gameplay-orchestration.md -- when to read: play through a gated entrance, NPC decisions or a parcel exchange
- references/interior-planning.md -- when to read: furnish rooms with reserved circulation space and optional static props
- scripts/plan-interior.py -- when to read: solve and check rectangular furniture placements in centimetres
- references/autonomous-actors.md -- when to read: plan guest actions and test contested resources
- scripts/goal-planner.mjs -- when to read: choose and commit a single service action
- tests/verify-autonomous-actors.mjs -- when to read: replay seat and cup ownership failures
- scripts/gameplay-world.mjs -- when to read: synchronize XState, Mistreevous, navcat and Rapier at 30 Hz
- tests/verify-gameplay-world.mjs -- when to read: check controller, routing, ownership and replay
- tests/inspect-gameplay.mjs -- when to read: inspect named Three.js objects in a private Playwright scene
- references/game-feel.md -- when to read: hit feel, readable attacks, encounter replay or a boss fight
- references/combat-vfx.md -- when to read: spell or strike effects that miss, double-hit, react on the wrong targets or stall the frame
- references/particle-effects.md -- when to read: fixed-step rain or repeatable particle cues
- references/scene-postprocessing.md -- when to read: interactive WebGL bloom, HDR and output color
- scripts/scene-effects.mjs -- when to read: simulate seeded rain or compose a single WebGL output
- tests/verify-scene-effects.mjs -- when to read: verify fixed particle ticks and cleanup
- tests/verify-webgl-effects.mjs -- when to read: check HDR buffers, bloom and disposal in Chrome
- references/typography-audit.md -- when to read: diagnose missing glyphs, fallback faces, variable weights, kerning or ligatures or measure loading shifts and test Fontaine fallbacks
- scripts/font-loading-audit.mjs -- when to read: measure loading shifts and test Fontaine fallbacks
- scripts/type-audit.py -- when to read: inspect local fonts and shape text with FontTools and HarfBuzz
- scripts/type-browser.mjs -- when to read: identify rendered fonts on a visible Chromium text node
- references/css-cause.md -- when to read: trace React layout regressions through Chromium styles, variables and source maps
- scripts/css-cause.mjs -- when to read: test a CSS hypothesis with a reversible Playwright override
- references/design-to-code-verification.md -- when to read: trace design deviations to JSX in a local React project
- scripts/design-source-diff.mjs -- when to read: compare DOM regions with a frozen browser contract
- tests/verify-source-diff.mjs -- when to read: verify selectors and attribution with Playwright
- references/original-mesh-rigging.md -- when to read: preserve the original mesh while binding a proxy rig
- scripts/transfer-skin-weights.py -- when to read: interpolate deform weights or inpaint overlapping layers
- references/interactive-scan-worlds.md -- when to read: navigate a capture or composite a moving actor
- scripts/scan-collision.mjs -- when to read: inspect triangles and test entrance connectivity in a registered scan
- scripts/render-scan-layer.mjs -- when to read: combine resident Spark, occluding meshes and a shadow receiver
<!-- /eval:references -->
