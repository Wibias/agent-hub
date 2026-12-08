---
name: design-with-ai
description: >-
  Use for visible product-UI design: polish dashboards/screens, redesign or build product surfaces, write design handoffs, or improve motion, assets and interactive scenes. Penpot MCP product-design work includes design-system audits, visual-token cleanup, screen design, components, variants, palette, component style, spacing, and typography. Explicit Impeccable requests use the integrated DWA command route. Not for backend, module interfaces (codebase-design), general code review, non-UI charts/reports, linear video or copy-only edits.
---

# Design with AI

One owner, progressive references. AI executes; the human owns product intent,
direction, feeling, and taste.

## Resolve target first

A command that needs a route, component, diff, surface, design file/session, or
motion target must have a resolvable target before workflow references are
loaded. If the target is missing, stop and request it. Do not infer an arbitrary
surface or design file.

**Short-prompt continuity:** An instruction such as "use design-with-ai to
improve this project further" is sufficient when the target can be resolved
from the active project, current task, or its canonical findings ledger.
Recover the last confirmed target, outstanding findings, proof/receipt status
and actual blocked verification states yourself. Do not ask the user to
rewrite the state matrix, repeat known IDs, supply validator commands, or
paste a long operational prompt. This does not authorize guessing a target
when more than one distinct project matches.

**Local Codex scope preflight:** Before a modifying local-code operation,
resolve both the *host session workspace* (not merely the shell subprocess's
directory) and the intended product source root. When neither is inside the
other, **do not edit the other project** or start its gate/evidence cycle.
Explain the workspace mismatch briefly and require a new authorized Codex
session opened at that product root. An agent-side `cd` or a gate index
pointing to another directory cannot change the host Stop hook's workspace
or establish cross-project authority. This applies to local source edits,
not read-only remote design files or workflows explicitly backed by a
separately authorized editing integration.

After target resolution, load `references/hard-invariants.md` before acting.
Then load only the selected workflow bundle.

For a continuation of an already armed, independently reviewed concept
with unchanged task and target, use `references/concept-resume.md` before
reloading any full workflow. The protected handoff determines the next
action. For exact owner approval, do not reload full lineage or final
verification solely to transcribe already-reviewed metadata; use the compact
record route, then load applicable implementation/verification rules at their
actual gates. New scope or unresolved direction choices, including explicit asset/scene work
not covered by the accepted concept, return to the ordinary route.
This never grants authority or waives final verification.
After context compaction during the same task, recover the active study or
checkpoint as described in `references/concept-resume.md`, not by replaying the
startup bundle. An already implemented same-target PARTIAL starts with its
checkpoint-first triage; load verification for applicable edits or checks, not
a read-only status check.
For an actual post-edit canonical scope correction, use
`references/post-edit-acceptance.md` and the existing read-only evidence tools.

**Default acceptance is local, evidence-based design completion.** Obtain the
applicable owner decision and risk-required independent read-only visual review,
current product tests, matched renders and closed findings. Follow
`critique-protocol.md` for review depth; never invent review records.
No signature service, project enrollment, extra owner approval or Windows
permission change is required. Finish resolvable evidence administration
and actual repairs in the same authorized task. Do not treat PARTIAL or a
nonzero gate exit as an instruction to stop; diagnose the precise cause.
Never demand another user prompt for an unchanged task, known approval or
mechanical correction. If evidence is truly unavailable, report the product
outcome separately from the exact outstanding verification limitation. Report local COMPLETE separately from protected
acceptance, which remains NOT_VERIFIED. Only an explicit protected-acceptance
request or an independently established repository requirement activates the
optional signed consumer path. Do not silently downgrade an existing protected
requirement or alter its policy.

## Route

| Request / command | Default | Primary workflow |
|---|---|---|
| `audit-surface [quick|standard|deep] <target>` | standard | `references/existing-ui-workflows.md` |
| `improve-existing [quick|standard|deep] <target>` | standard | `references/existing-ui-workflows.md`, then `references/quality-stack.md` |
| `restyle-existing [quick|standard|deep] <target>` | standard | `references/existing-ui-workflows.md`, `references/taste-workflow.md` |
| `redesign-existing [standard|deep] <target>` | deep | `references/existing-ui-workflows.md`, `references/taste-workflow.md` |
| `build-product-surface [standard|deep] <surface>` | deep | `references/new-product-surface.md`, `references/taste-workflow.md` |
| `design-spec [handoff] <target>` | standard | `references/design-first-prompting.md`; in handoff mode also `references/developer-handoff.md` |
| `motion-build <target-or-description>` | standard | `references/motion-build.md`, `references/standards.md` |
| `motion-opportunities [quick|standard|deep] <target>` | standard | `references/motion-workflows.md`, `references/opportunities.md` |
| `motion-audit [quick|standard|deep] <scope>` | standard | `references/motion-workflows.md`, `references/standards.md`, `references/audit-playbook.md` |
| `motion-review <diff-or-target>` | standard | `references/motion-workflows.md`, `references/standards.md` |
| `motion-optimize <route-or-target>` | standard | `references/motion-performance.md`, `references/browser-profiling.md` |
| `motion-name <description>` | quick | `references/motion-vocabulary.md` |
| `learn-design-taste <project-or-surface>` | quick | `references/taste-correction-retention.md` |
| `impeccable <verb> [target]` (explicit only) | command-specific | `references/impeccable-routes.md` |

Choose the workflow from the whole brief, not from its first defect.
A bounded repair stays bounded. Broad improvement owns the experience,
including its visual world. An explicitly requested artwork or scene is a
real deliverable, not permission to stop after polishing controls.

For an open creative brief, distinguish the reversible study from the
production decision. Start in scratch with the actual job, constraints and
one action with its visible consequence. Before mounting incumbent UI
components or creating a layout that would settle an open composition,
test how that action can work in the proposed experience. Use
`references/scene-composition.md` when space or representation is open.
The production-decision bundle below is not the entry sequence for a sketch.
Load construction or implementation details when they answer an active question.

Before committing effort to a method that depends on seeing renders, confirm
that the active review path can receive and interpret one real image, unless
that path already worked in this session. A tool name, successful screenshot
export or catalog declaration is not that proof. If denied, carry the limit
forward; retry only if the path changes. DOM, geometry and pixel metrics can
diagnose measurable defects, not replace visual critique. A separate reviewer
counts only when their own path actually sees the image. Keep the existing
visual verification limits; do not broaden access or require a model switch.

A scratch study does not select or approve a production direction. Follow
the selected workflow and its evidence requirements before recommendation or
selection as applicable. Bounded fixes, audits and continuations keep their
dedicated routes.

When a product brief calls for a short sound cue, use the shared
[Sound effects reference](../video-production/references/sound-effects.md).
Audio is optional; do not add it by default to visual or interaction work.

An explicit bounded defect repair without a requested profile may use
quick only after actual baseline and affected-consumer inspection
qualify it as LOW (or NONE for no visible impact). Preserve the frozen
findings and targeted rendered verification. Unknown, shared structural,
reveal, or scene changes cannot use this shortcut. Explicit standard/deep
requests retain their profile.

Without a command, a vague look-better/polish request loads
`references/design-methods.md` and routes to `improve-existing standard`.
A direct request to implement/add an animation routes to `motion-build`, not to
motion audit/review/opportunity discovery. Interactive product scenes and
camera navigation are visible UI when they serve a product task; use the
existing visual workflow for composition and `motion-build` for requested
camera motion. Do not claim linear video production or unrelated 3D modeling.
Explicit requests to retain user design corrections route to `learn-design-taste`; never automatically persist rules from ordinary feedback, infer reasons as facts, or create a parallel memory store.

Explicit `impeccable`, `/impeccable`, `$impeccable`, or the old named
command vocabulary routes **here**, not to a separate skill. Read
`references/impeccable-routes.md` to choose the owning DWA workflow and
load only the necessary internal command reference. An incidental word
"impeccable" in ordinary feedback does not invoke the engine or hooks.
No engine launch, download, hook installation or Live session occurs
without a specifically selected command and host permission.

Penpot is a target/source adapter, not a separate command family. Resolve the
underlying design task with the normal route, then load
`references/penpot-integration.md` when the target/source is Penpot.

## Non-motion load order

For `audit-surface`, `improve-existing`, `restyle-existing`,
`redesign-existing`, and `build-product-surface`, read the applicable bundle
for the decision or edit it governs:

1. load the primary workflow reference;
2. load `references/core-design-workflow.md`;
3. apply the evidence trigger in `references/hard-invariants.md` before
   direction selection; when it applies, load `references/source-evidence.md`
   then `references/reference-library.md`;
4. load only applicable conditional intelligence references from the section below;
   for a MEDIUM/HIGH structural choice or checkpoint-dependent deep decision, additionally load
   `references/design-decision-lineage.md` after `references/core-design-workflow.md`;
5. load the workflow-specific taste/quality references;
6. for existing-UI modifying work, load `references/durable-findings-ledger.md`
   BEFORE editing, inspect or initialize the project-owned findings ledger,
   import any available old findings and freeze its snapshot; during
   verification, append newly discovered defects to the existing ledger
   rather than replacing the frozen baseline;
7. for **improve-existing**, load `references/autonomous-repair-loop.md`
   before the first product code edit. Use it to implement and verify the
   chosen direction, not to choose one by whichever defect is easiest to fix;
8. for modifying work, follow the applicable section routing in
   `references/verification-contract.md` before the relevant checks and completion.

For HIGH-risk or spatial structural work, stop at the concept checkpoint
BEFORE production edits. For applicable spatial records, load
`references/scene-evidence.md` at that checkpoint, not to start sketching.
As required by the existing checkpoint: actual matched full-frame concept PNGs, before
images, scoped raw scene accounting, independent concept review and the
pre-edit CLI byte check are mandatory. The bounded exploration process is
in premise-challenge.md and design-decision-lineage.md. Do not treat a
text-only concept table, identity PASS or later code tests as direction
qualification. The local workflow records actual pre-edit review and approval; it does not
claim cryptographically authenticated chronology or OS write enforcement.
If the operator armed the optional Codex PreToolUse concept phase, follow
references/concept-resume.md for routine continuation; the initial host setup
and authority limits remain in references/codex-stop-enforcement.md. Inspect source read-only, build actual
prototypes in DWA_SCRATCH_ROOT, freeze evidence and request independent
review/approval. Never disarm or release the phase yourself; a deliberate
PRE_EDIT_AWAITING_APPROVAL pause is not a completed design.

For an inspected operational surface, including dashboards, queues, setup flows,
or dense settings, apply the task-first acceptance in `references/baseline-ui.md`.
`audit-surface` loads that reference for an applicable read-only review; modifying
quality-stack flows reuse it in Baseline. This is a separate render-grounded
product/usability verdict, never inferred from a passing mechanical slop scan.

For `audit-surface` standard/deep, also load
`references/audit-surface-evidence.md` before treating provider output as
route evidence or making an accessibility claim.

`design-spec` is a bounded spec/prompt route after direction is known; it does
not automatically reopen the full design workflow. Only explicit `design-spec handoff <target>`
or an implementation-ready UI handoff request loads `references/developer-handoff.md`.
If that handoff depends on a versioned approved deep design, also load
`references/design-decision-lineage.md` without reopening direction generation.
Do not confuse a developer design handoff with `skills/handoff`, which preserves
session context for another agent rather than specifying UI implementation.

## Motion-build load order

For `motion-build`:

1. load `references/motion-build.md`, then `references/standards.md`;
2. load `references/spring-decision.md` only when easing vs physics is open;
3. load `references/motion-systems.md` only when defining/extending a shared motion language;
4. load `references/direct-manipulation.md` for drag/swipe/gesture ownership;
5. load `references/react-native-motion.md` only for a resolved React Native/Expo target;
6. for browser/mobile-web platform behavior, load `references/mobile-web.md` only when those browser constraints are material;
7. load `references/verification-contract.md` before claiming modifying work complete.

Runtime performance diagnosis still belongs to `motion-optimize`; `motion-build`
may choose compositor-friendly ingredients but must not claim measured jank/GPU/
CPU causes without profiling.

## Conditional intelligence

Do not load these merely because the surface category sounds related. Load from
concrete target evidence or explicit user intent:

- Penpot design file, design system, MCP session, Penpot tokens/components/variants, or Penpot-to-product-UI visual sync -> `references/penpot-integration.md`; this does not transfer Penpot server/auth/protocol infrastructure ownership into design-with-ai;
- charts, forecasts, funnels, KPI encodings, analytical visualizations -> `references/data-visualization.md`; use `references/design-guidance.md` only when a chart/interaction choice remains open;
- browser/PWA UI on phones/tablets where viewport chrome, touch capability, safe areas, soft keyboard, overscroll, or mobile-browser behavior is material -> `references/mobile-web.md`;
- browser-extension popups, toolbar popovers, embedded settings panels, or compact internal operator utilities -> `references/utility-surfaces.md`;
- actual desktop-window system monitors, task/process tables, live resource graphs and action inspectors -> `references/desktop-monitoring-surfaces.md`, for native Windows or desktop webviews; inspect rendered geometry and real action prerequisites; do not infer this from the word "dashboard" alone;
- actual native/mobile target (SwiftUI, Compose, React Native, Flutter, etc.) or platform-specific safe-area, text-scaling, native gesture, or system-control behavior -> `references/native-mobile.md`; query `references/design-guidance.md` only for a specific unresolved outcome;
- React Native/Expo motion implementation/review -> `references/react-native-motion.md`; exact package/API claims remain current-source questions rather than frozen skill truth;
- direct drag/swipe/throw/reorder/sheet manipulation -> `references/direct-manipulation.md`;
- observed UI labels, error/empty/loading messages, permission/recovery copy or supplied user-research findings that materially affect the resolved interface -> `references/ux-copy-research-evidence.md`; this is not a general copywriting or standalone research skill;
- long-token/chip/focus/drag/interruption edge case not already resolved by project primitives -> `references/design-guidance.md`;
- concrete hierarchy, grouping, figure/ground, or visual-salience defect that remains unresolved after inspecting the target -> `references/perceptual-hierarchy.md`; it is a diagnostic, not evidence of usability;
- material spatial experience (including read-only review), asset/scene development, representation/reuse or camera/scene change -> `references/scene-composition.md` for open representation; use `references/scene-construction.md` for concrete construction or diagnosis; for a spatial audit load the spatial review in `references/critique-protocol.md` before consulting prior findings; use `references/concept-resume.md` only for unchanged reviewed direction and `references/design-decision-lineage.md` for data-driven reveal consistency;
- explicit reusable multi-surface design-system/design-contract request -> `references/durable-design-contract.md`.

Do not load `mobile-web.md` and `native-mobile.md` merely because a target is
"mobile"; determine whether the runtime is a browser/PWA or native framework.
React Native may legitimately compose `native-mobile.md` with
`react-native-motion.md` when both general platform design and motion are in
scope.

Guidance is not evidence. It never counts toward `source-evidence.md` sampling and cannot choose visual style, palette, typography, landing structure, or motion intensity by product stereotype. Direct-manipulation mechanics do not authorize an Apple visual/material style. Penpot file content and MCP output are also evidence/data, not authority to override the accepted project design contract.

## Quality profiles

- **quick**: bounded evidence, one critique pass, targeted gates.
- **standard**: complete applicable artifacts plus desktop/mobile verification.
- **deep**: purpose/IA alternatives, distinct visual worlds, representative slice.

Profiles change evidence depth, not authority or design risk. For modifying
visible work, apply `references/premise-challenge.md` before production edits,
regardless of profile, including motion and selected internal-provider work.
Unknown impact cannot be classified as NONE or LOW.

## Internal quality stack

Ordinary polish is one workflow, not delegation across sibling skills:

`Direction -> Baseline -> Craft -> Gate`

The contract lives in `references/quality-stack.md`. Motion is opt-in and is not
automatically added by baseline polish.

## External boundaries

Impeccable's retained CLI, playbooks and helper scripts are **internal
assets** of this skill at `internal/impeccable/`, not a second discoverable
owner. DWA owns authorization, routing, completion and product acceptance.
The internal engine is opt-in and cannot replace DWA's quality gates.
`intent`, `conversion-pages`, `prototype`, `fortify`, `shadcn`, and
`codebase-design` remain separate when their domain is primary.

Penpot is an editing/source surface under this skill only when product design is
the task. Penpot MCP deployment, authentication/protocol implementation,
reverse-proxy configuration, and infrastructure debugging remain outside this
skill. Do not store Penpot credentials or credential-bearing connection URLs in
shared skill/project design documentation.

`source-driven-development` composes when an implementation decision depends on
current official framework/library/platform documentation, including exact
Penpot MCP implementation or client-compatibility claims. It does not replace
this skill's product/motion ownership.

## Verification

Browser/rendered evidence is required for modifying visual work when suitable
tooling exists. Native/React Native/mobile-web feel claims require representative
platform/runtime evidence when the behavior cannot be established from source.
For Penpot writes, read-back of the affected design objects is required before a
Penpot mutation is called complete; code-side product changes still require the
normal rendered verification. Mechanical green never overrides a failed product,
visual, or motion verdict. Missing tooling is recorded as blocked, never silently
passed.

## Optional Codex completion enforcement

For a Codex host that has explicitly installed and trusted the optional
`Stop` hook, the runtime can request one automatic continuation when a
modifying design-with-ai turn tries to end without current gate proof,
or prematurely ends an actionable improve-existing PARTIAL without
attempting the next repair step.
This does not replace the normal verification contract. A skill alone
cannot install or force its own hook. Installation/trust and limits are
documented in `references/codex-stop-enforcement.md`; do not load that
host-specific guide for ordinary cross-host design work.

## Reference map

Use the route and activation conditions above. This map is navigation,
not a mandatory reading list. The complete reference inventory follows.

- `references/hard-invariants.md`: mandatory constraints.
- `references/design-methods.md`: method selection for new work.
- `references/concept-resume.md`: same-task continuation of an armed concept.
- `references/verification-contract.md`: applicable completion gates.
- `references/scene-composition.md`: open spatial ideation and representation.
- `references/scene-construction.md`: technique, build and diagnosis.
- `references/scene-evidence.md`: existing spatial checkpoint and verification record.

<!-- eval:references -->
- references/concept-resume.md -- when to read: same-task continuation of an existing armed concept phase or already implemented PARTIAL; protected review handoff, focused repair or approval record; no new brief or direction
- references/post-edit-acceptance.md -- when to read: actual post-edit canonical scope correction, formal acceptance reconciliation or consumer-authority enrollment
- references/authority-coordinator.md -- when to read: explicitly requested protected consumer registration or maintenance of the optional existing authority host only; never ordinary design completion
- references/hard-invariants.md -- when to read: after target resolution and before acting on any design-with-ai workflow
- references/design-methods.md -- when to read: no command or vague look-better request
- references/existing-ui-workflows.md -- when to read: audit-surface; improve-existing; restyle-existing; redesign-existing
- references/audit-surface-evidence.md -- when to read: audit-surface standard/deep; provider finding relevance; non-text contrast or widget/keyboard claims
- references/new-product-surface.md -- when to read: build-product-surface
- references/core-design-workflow.md -- when to read: all non-motion surface workflows except design-spec
- references/design-decision-lineage.md -- when to read: MEDIUM/HIGH modifying structural choice at any profile; explicit direction selection; cross-session representative slice; approved-deep-design handoff
- references/source-evidence.md -- when to read: when the non-motion workflow meets the evidence trigger in hard-invariants.md
- references/reference-library.md -- when to read: after source-evidence when the evidence trigger applies
- references/penpot-integration.md -- when to read: resolved target/source is a Penpot file, design system, or MCP session for product-design work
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
- references/scene-composition.md -- when to read: meaningful new or replacement representation, existing asset/component reuse, spatial/camera/scene change
- references/scene-construction.md -- when to read: building or diagnosing a concrete spatial relationship or a camera or medium decision that needs a technical study
- references/scene-evidence.md -- when to read: preparing or verifying an applicable existing source-backed scene decision or shot record
- references/quality-stack.md -- when to read: improve-existing and final polish phases
- references/taste-workflow.md -- when to read: direction, restyle, redesign, new surface
- references/anti-slop-gates.md -- when to read: anti-slop gate, contextual-default cluster review, or audit verdict
- references/rendered-slop-review.md -- when to read: rendered web target plus browser JavaScript evaluation available for structural anti-slop evidence
- references/cross-surface-slop-review.md -- when to read: task spans two or more distinct rendered web surfaces and asks for systemic consistency, redesign, or macro-reuse review
- references/baseline-ui.md -- when to read: baseline quality pass; also applicable read-only operator-surface audit for task-first acceptance
- references/micro-craft.md -- when to read: craft quality pass
- references/design-first-prompting.md -- when to read: design-spec
- references/developer-handoff.md -- when to read: explicit design-spec handoff or a developer implementation handoff for a resolved UI design
- references/motion-build.md -- when to read: motion-build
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
<!-- /eval:references -->
