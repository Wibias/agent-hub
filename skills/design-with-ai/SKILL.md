---
name: design-with-ai
description: >-
  Use for visible product-UI design: polish dashboards/screens, redesign or build product surfaces, write design handoffs, or improve motion, assets and interactive scenes. Also for game and 3D scenes: character movement and collisions, NPC routes and behavior, walkable generated levels, and checks in the running engine. Penpot MCP product-design work includes design-system audits, visual-token cleanup, screen design, components, variants, palette, component style, spacing, and typography. Explicit Impeccable requests use the integrated DWA command route. Not for backend, netcode, save data, rules-only logic, module interfaces (codebase-design), general code review, non-UI charts/reports, linear video or copy-only edits.
---

# Design with AI

Design the requested experience, not just the first defect you can fix.
Resolve the actual surface, audience/job and authorized outcome. If a material
target is missing or ambiguous, ask before loading workflow references. For
anti-slop detector or registry maintenance the named signal is the target; do
not ask for a product surface. Read
`references/hard-invariants.md` before acting. Preserve product behavior,
accessibility, security, explicit design locks and write authority; existing
layouts, components and assets are not locks on their own.

## Default: the compact route

Use this for every ordinary request: polish, an isolated defect or an
improvement of an existing surface. It is complete on its own. Links inside its
references are optional here; follow one only when it answers a question you
actually have. Leave it only when a row in the tables below matches or the
change turns out to be HIGH risk.

- **Ordinary improvement or isolated defect:** keep a sound incumbent and
  improve it. No open concept exercise.
- **Redesign or new surface:** leave this route before production edits and use
  the matching row below, even when the user did not type its command. Show one
  named direction and get the user's approval of it first. A general go-ahead
  or "you decide" lets you choose what to propose; it does not approve a
  direction the user has not seen. A direction already approved needs no second
  approval.

A narrow defect, a known solution and an open brief are different jobs. Work in
the project's existing medium. Do not add sound or motion by default.

When building or materially changing a state-changing core workflow, exercise
the key action through its visible result and the next relevant state. Compare
what actually changed and what must remain against the underlying state; a
success message alone is not evidence. Fix confirmed in-scope failures and
replay the same path plus a known-good case. If the workflow cannot run, report
it as unverified.

## Finish a visible change

1. **Before editing**, capture the current surface. A new surface has none:
   record that and inspect the adjacent product context instead. If the project
   has `.design-with-ai/findings-ledger.json`, check its open findings for it
   and import defects you find; the receipt accepts only findings listed there.
   For a change to composition, control types, interaction, motion or a shared
   component, or when the current composition is weak, read
   `references/premise-challenge.md` now and classify the risk. MEDIUM stays on
   this route without a formal checkpoint. HIGH leaves it before production
   edits, with `improve-existing standard` unless another row fits: its receipt
   needs a decision and an independent review that cannot be backdated.
2. **After the last edit**, look at the running result: at least two states or
   sizes, including the one most likely to break.
3. Walk `references/anti-slop-gates.md` against the rendered result and fix what
   applies. Gates are contextual, not bans.
4. **Report** the verdict and everything still open. Never claim a check that
   did not happen.
5. **Before a push**, and at the end of every full workflow, read in full
   `references/hard-invariants.md`, `references/premise-challenge.md` and
   `references/verification-contract.md`, then record the change with
   `node <skill-root>/scripts/change-receipt.mjs record --input <receipt.json>`
   as described in `references/change-receipt.md`. A later UI edit ends the
   receipt; look again and record again. Use `"workflow": "compact"` for this
   route. A MEDIUM change without an independent review is then recorded as
   `PARTIAL`; tell the user that no independent review ran.

## Choose the entry when the compact route is not enough

An explicit command, or work already running under a full workflow, keeps its
own contract. Open only the matching row.

| Request / command | Start here |
|---|---|
| Open concept: the user asks to explore directions or an open visual world | `references/scene-composition.md` now. Explore in authorized reversible media, including isolated State Studio; this is not production selection. |
| Ordinary improvement by command: `improve-existing [quick|standard|deep]` | [existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode); default standard. Quick requires inspected LOW/NONE scope. |
| Read-only audit, `audit-surface` / `restyle-existing` | [existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode); default standard. Audit does not edit; restyle does not reopen IA. |
| A redesign or a new surface, with or without the command: `redesign-existing [standard|deep]` / `build-product-surface [standard|deep]` | Default deep. [Existing-surface reading route](references/existing-ui-workflows.md#read-the-selected-mode) / `references/new-product-surface.md` respectively. |
| Exact reviewed direction, same-target PARTIAL or same-turn compaction | `references/concept-resume.md` first. Do not replay discovery or reopen a reviewed direction just to record approval. New scope or an open direction is not a resume. |
| Findings from earlier DWA rounds that must be closed, or defects that survived several passes | `references/durable-findings-ledger.md`, then `improve-existing standard`. |
| Start a findings ledger in a project that has none | `references/durable-findings-ledger.md`. Search earlier reviews first and import only findings with evidence; an empty ledger does not prove that there were no earlier issues. UI fixes then use their own row. |
| `design-spec` / `design-spec handoff` | `references/design-first-prompting.md`; load `references/developer-handoff.md` for an implementation-ready handoff, not for an ordinary prompt. |
| Unclear owner, or another skill named as optional | `references/design-methods.md`. |

In a full workflow the selected reference owns the required reads. Use
`references/core-design-workflow.md` for product/composition contracts,
`references/premise-challenge.md` before visible production edits and the
phase-specific [verification route](references/verification-contract.md#read-by-applicable-section).
Preserve source evidence, risk-driven independent review and owner selection;
`references/design-decision-lineage.md` owns the structural checkpoint.
Ordinary acceptance is local; no protected-signing setup unless explicitly
requested or independently required by the repository. Never infer approval,
complete evidence or a visual pass from a green mechanical check. For existing
optional trusted Codex hooks only, see `references/codex-stop-enforcement.md`.

## Route other work only when it applies

These add to the compact route unless the row names a command of its own.

| Request / command | Owner reference |
|---|---|
| Implement explicitly requested motion, including product camera motion: `motion-build <target-or-description>` | `references/motion-build.md`, not a motion audit. |
| `motion-opportunities` / `motion-audit` / `motion-review` | `references/motion-workflows.md`. |
| `motion-optimize` / `motion-name` | `references/motion-performance.md` / `references/motion-vocabulary.md` respectively. |
| Drag, swipe or sheet gestures; React Native motion | `references/direct-manipulation.md`; `references/react-native-motion.md`. |
| Phone or tablet behavior in a browser/PWA; native mobile | `references/mobile-web.md`; `references/native-mobile.md`. |
| Charts; dense desktop monitoring UI; extension popup or embedded utility | `references/data-visualization.md`; `references/desktop-monitoring-surfaces.md`; `references/utility-surfaces.md`. |
| Unresolved hierarchy, grouping or salience question | `references/perceptual-hierarchy.md`. |
| An existing room, game world or scene, or a view whose spatial arrangement decides whether people see what their action changed | `references/scene-composition.md`, `references/premise-challenge.md` and the spatial rules below. |
| Penpot product design | `references/penpot-integration.md`. Penpot server, authentication and protocol work stay out of scope. |
| `learn-design-taste` | `references/taste-correction-retention.md`, only for explicit persistence. |
| Explicit `impeccable <verb>` (including legacy command aliases) | `references/impeccable-routes.md`. Internal `internal/impeccable` is not a separate skill; casual praise does not invoke it or authorize engine use. |
| Actual post-edit scope reconciliation or protected consumer enrollment | `references/post-edit-acceptance.md`; `references/authority-coordinator.md` only for requested protected authority maintenance. |
| UI copy that is wrong or does not help the user recover; interviews, support tickets or other user research that must shape a UI decision | `references/ux-copy-research-evidence.md`. |
| Design canvas, Storybook, tokens, Rive, 3D assets, game engines, pixel art | The matching [optional tool route](references/optional-design-tools.md). |
| Browser diagnosis that existing traces, tests or captures cannot answer | The matching [optional tool route](references/optional-design-tools.md). Otherwise use the evidence already there. |
| Specific inspiration, evidence or a technique | Creative Library via `references/reference-library.md`. |
| Diagnose whether this skill was found, loaded or followed: an installed copy, a Codex session log, a Stop hook event or a failure that survived earlier DWA passes | `references/activation-debug.md`. The installation or session is the target; no product surface is needed. Product fixes then use their own row. |
| DWA detector or registry maintenance, or any resource not named here | `references/resource-index.md`. |

Spatial rules, only for such work:

- **Working view:** use the [working-view study](../../knowledge/design-references/examples/spatial/README.md#rework-one-real-working-view)
  on a relevant working state before committing to a direction or repair.
- **3D setting or rendered backdrop:** use the
  [room quality checks](references/scene-construction.md#room-quality-in-the-working-view)
  in the first relevant working view. View an in-scope spatial handoff in
  motion and perform the first action at the destination, per
  [Scene Construction](references/scene-construction.md#compose-for-the-actual-cadence).
  Endpoint stills or a run that skips the movement do not verify it.
- **Fitted 3D assembly or passing mechanism:** run the
  [source-geometry check](references/scene-construction.md#fit-and-motion)
  during blockout and again on the final source, not for a camera-only move.
  Without usable geometry, report fit or travel as unverified, not clear.

## Reference map

Read by task, not as a startup checklist.

- `references/hard-invariants.md`: safety, authority and decision boundaries.
- `references/taste-workflow.md`: choosing and holding a visual direction.
- `references/anti-slop-gates.md`: review of the rendered result.
- `references/design-methods.md`: ownership when the route is unclear.
- `references/verification-contract.md`: evidence for full workflows and pushes. For IMPROVE proofs, follow Automatic within-turn execution and take any CONTINUE action before handoff.
- `references/resource-index.md`: specialist references, scripts and tests not named above.

<!-- eval:references -->
- references/hard-invariants.md -- when to read: after target resolution and before acting on any design-with-ai workflow
- references/taste-workflow.md -- when to read: new surface or material art-direction question
- references/anti-slop-gates.md -- when to read: review of the rendered result
- references/design-methods.md -- when to read: unclear owner or a named optional specialist
- references/verification-contract.md -- when to read: full workflows before completion, and before a push
- references/resource-index.md -- when to read: a specialist resource not named in the tables above
- tests/evals/cases.jsonl -- when to read: before skill evaluation
- tests/evals/penpot-cases.jsonl -- when to read: Penpot adapter acceptance and ownership boundaries
- tests/evals/regression-cases.jsonl -- when to read: retained regressions
- tests/evals/regression-lock.json -- when to read: regression integrity
<!-- /eval:references -->
