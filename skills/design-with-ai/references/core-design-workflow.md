# Core design workflow

Use this reference for every non-motion visual workflow. Workflow type defines
what may change. Quality profile defines evidence depth and iteration count.
Never use `deep` as a synonym for "more polish." For modifying work, apply
`premise-challenge.md` after resolving the target and constraints and before
selecting a production direction. Surface type, profile and design risk are
separate.

## Surface classification

Classify the surface before choosing a visual pattern:

- marketing or campaign landing page;
- public homepage or service entry point;
- authenticated home or launcher;
- dashboard for monitoring and drill-down;
- workspace or editor where work is performed;
- catalog, library, or discovery surface;
- transactional or sequential flow;
- content or editorial surface;
- bounded component embedded in another surface;
- hybrid, with each role named and prioritized.

State the first-screen job in one sentence. A homepage explains purpose and the
next meaningful step. A launcher routes users toward work and status. A
dashboard summarizes changing state. A workspace performs the task. Do not let
one surface inherit another surface type's default skeleton.

### Overview-to-detail role allocation (when applicable)

When an overview uses media previews, a contact sheet, a queue, or a catalog,
the corresponding detail surface should be evaluated as a **different user
task**, not merely a larger preview plus the same metadata. Identify what
the user needs to inspect, decide, or legitimately change on one item:
full preview, source/content, quality evidence, recorded configuration,
outputs, recovery, and an eligible next action. Select a task-appropriate
inspector/editor only where the product actually exposes the data and
capabilities. When simultaneous inspection matters, a desktop media-first
preview with an adjacent contextual inspector can reduce page switching;
on narrow screens, preserve preview priority and provide accessible access
to the inspector rather than compressing both beyond legibility. Keep the
media content focal when inspection is the job.

Do **not** force a workstation onto a read-only artifact or fabricate script
editing, re-rendering, analytics, or publishing controls. A deliberate
read-only detail viewer can be correct. Separate recorded immutable job
settings from editable defaults, and QA success from external publish
eligibility. Workstation-level changes that modify locked data, actions,
or navigation require the applicable redesign/authority workflow.

## Concept, implementation, verification

Start from the user’s job, the product’s character and actual constraints.
For an open brief, use the reversible study in SKILL.md to test the hardest
uncertainty. Prototype only enough of the action and its consequence to judge
the idea; defer exhaustive adapters, translations and custom tooling unless a
specific uncertainty depends on them. Reuse an existing preview, projection
or measurement tool when it answers that question. Ask for inspiration around
the open user or composition question, and for construction help when assessing
a concrete option. Technical fit is not a reason to choose the premise. See
`reference-library.md`. A familiar solution can win; radical form and number
of resources are not quality scores.

Choose a direction by how well it works and what it feels like. A workable
control inside a newly illustrated frame is still the old idea if the
experience is unchanged. Reuse trusted behavior without inheriting the
old visual arrangement. Apply the established risk, decision and authority
checks before production edits. In the first working integration, exercise a
real action and a state that could break the chosen composition (for example
dense data or an edit/correction). If a familiar component fits the behavior
but breaks the spatial or interaction idea, reuse its underlying behavior and
adapt the surface instead. Compare the rendered result with the chosen idea
in the existing Craft review; green functional checks do not prove design fit.

The following are design inputs and outputs, not nine universal artifacts
or prerequisites for ideation. Apply the ones that resolve a real decision;
reuse existing records for any applicable gate.

### 1. Contract ledger

Use the current `LOCKED`, `NEGOTIABLE`, or `UNKNOWN` classification. In the
existing ledger, distinguish what the constraint protects and who or what
binds it; split a rule that mixes an outcome with its current realization.

- **Function:** Preserve real user tasks, supported states and transitions,
  accessibility, data/API contracts, analytics and recovery. Trace them to
  actual behavior; do not infer new capabilities from the design metaphor.
- **Security and authority:** Preserve permissions, privacy, legal and write
  boundaries. Never open them under a visual brief.
- **Binding design:** Respect explicit project or owner decisions in scope
  (for example a locked arrangement, brand or shared composition). Only
  the applicable authority can reopen them; a redesign request alone does
  not repeal a specific lock.
- **Incumbent implementation:** Layout coordinates, proportions, component
  boundaries, assets and styling are baseline facts, not locks by themselves.
  They are negotiable only where the brief opens that dimension.

Name the authority in the existing rationale. Separate behavior tests from
visual-baseline assertions: a test of exact positions may detect an intended
visual change, not loss of function, and passing it proves neither behavior
nor authorization. Report the conflict; do not skip or rebaseline assertions
without authority. `UNKNOWN` is not permission: resolve any material
ambiguity before committing to a change that depends on it.

Use `scene-composition.md` for substantive asset, representation or spatial
choices. Product objects can inform an idea without having to become controls.

Preserve functional contracts, not surface allocation. Radical composition is
compatible with stable behavior when every locked contract has a visible owner.

### 2. Purpose brief

Record audience, entry context, first-screen job, primary action, desired
outcome, why this surface owns that job, emotional posture, and success signal.
If "why this surface" can only be answered with "because it is there now," the
surface role is `NEEDS_REVISION`.

### 3. Content disposition

For existing content, assign one disposition with a destination and reason:

- `PROMOTE`: becomes more immediate or prominent;
- `KEEP`: remains at its current priority;
- `DEMOTE`: remains available with lower prominence;
- `MOVE`: belongs on a named secondary surface or step;
- `CONDITIONAL`: appears only for a relevant state or audience;
- `REMOVE`: removed from this surface without deleting a locked capability.

For a new surface, create the same map from product requirements. A complete
inventory on one screen is not automatically good information architecture.

### 4. IA and journey model

Map entry points, primary task path, browse/search strategy, secondary
surfaces, return path, state continuity, and responsive context changes. Load
`intent` plus `references/information-architecture.md` when taxonomy, navigation, or content ownership is an open problem; load `intent` plus `references/interaction-patterns.md` when sequence, branching, recovery, or cross-surface flow is open; stay on `intent` when a new device or context needs more than responsive reflow. `organize`, `journey`, and `transpose` are not installed.

### Destination and navigation intent audit

For each rendered viewport and meaningful user context, inventory repeated
destinations and actions across shell navigation, page toolbars, content
links, cards, breadcrumbs, and footer. Compare **resolved destination plus
user intention**, not just identical text or icon: a global Settings link
and a second generic Settings button beside it are usually redundant, while
global Settings and a direct link to a specific job's settings can serve
different tasks. Ask what the second entry point makes faster, safer, or
more discoverable. If no concrete benefit exists, prefer one clear primary
entry point rather than duplicated chrome.

Do not enforce destination uniqueness blindly. Intentional repetitions
can serve legal/findability conventions (for example Impressum in both
header and footer), contextual recovery/blocked-action guidance, different
journey entry points, or responsive layouts whose variants are not visible
together. Record the context and benefit for each retained duplicate;
preserve legal obligations, accessible alternative paths, and locked
navigation contracts. Do not remove required links merely to reduce counts.

### Workflow-state semantics before visual composition

When the product exposes a stage rail, progress timeline, selectable status
filters, or actions whose eligibility depends on workflow state, use the
workflow semantics acceptance in `baseline-ui.md` before choosing the
visual navigation pattern. Model current phase, historical outcome, UI
selection, permissions/readiness, and allowed transitions separately.
Document count and filter predicates against known product contracts.
If state semantics are unknown, record the gap; an attractive rail is
not evidence that the state model is correct. Do not use this step to
invent backend states or reassign locked behavior.

### 5. Visual-world brief

Declare the current visual language `CHOSEN`, `INHERITED`, or `UNKNOWN`, then
assess its fit. Define the selected world's typography voice, palette logic,
materiality, imagery, density, shape language, icon logic, motion grammar,
signature artifact, and explicit refusals.

For direction-setting work, record a compact visual-intent vocabulary: desired
terms and avoid terms, one tension statement, and the observable design choice
or refusal attached to each term. Generic adjectives such as `modern`, `clean`,
`premium`, or `sleek` do not become design requirements until they are
operationalized. If visual grouping, figure/ground, or salience is an open
question, use `perceptual-hierarchy.md` as a diagnostic rather than guessing from
style labels.

The visual-world brief also defines a bounded **role-to-treatment map** for
materially different content jobs. Specify where the shared visual language is
reused and where different interaction, content density, or priority warrants
different component grammar. A consistent palette is not evidence that every
section should use the same borders, tiny labels, or surface treatment. Judge
functional quality independently from aesthetic direction. See the role-specific
allocation procedure in `taste-workflow.md` when that reference is loaded.

Existing tokens are evidence, not automatic proof that the current world fits.
Explicit brand and project rules still win. For deep work, state whether a
competitor in the same category could reuse the visual world unchanged. If yes,
the direction is too generic and must be revised.

### 6. Direction set

Separate IA alternatives from art-direction alternatives so a layout change
cannot masquerade as a new concept. Each direction records:

- surface role and first-screen job;
- content disposition and secondary surfaces;
- interaction and traversal model;
- responsive composition;
- visual-world premise and semiotic references;
- signature artifact and refusals;
- tradeoffs and locked-contract coverage.

For a MEDIUM/HIGH structural choice or checkpoint-dependent deep decision,
record a versioned direction packet (v2 for new structural work):
`briefRef` (purpose, audience, content/data model, constraints, success
criteria), versioned `directionSetRef`, stable candidate IDs, and a separate
agent `recommendation`. All 2-3 directions must solve the **same** brief and
content problem. Different palette, radius, typography, copy, or ordering alone
is not a structurally distinct direction; distinguish primary content, grouping,
information architecture, or interaction organization. Follow
`design-decision-lineage.md` for immutable display and owner-selection rules.

### 7. Representative slice

Before recommending a direction, try the interaction most likely to break
its visual premise in the smallest runnable scratch slice. Compare against
what already works at normal use size, not just against the other sketches.
If every direction still compromises the core job or reads as a generic
interface in costume, change the construction or interaction before asking
the owner to choose. A rough slice is not final product proof.

For deep redesign work, production implementation remains locked until the user
approves one named direction from the pre-code redesign packet. Then render the
highest-consequence slice and its narrow-state composition before building the
whole surface. The slice must reveal the selected purpose, IA, and visual world.
When decision lineage applies, identify the exact `sourceDirectionRef`,
representative artifact, covered **and omitted** content, why the chosen flow
is representative, 1-3 connected views/states, content placement, interactions,
critical states, reachable transitions, responsive behavior, visual choices,
and tradeoffs. Do not claim the representative slice covers omitted states.
Reject the complete direction before full implementation if it still reads as
the old concept or a generic category template; do not repair it through polish.

### 8. Evidence loop

Inspect the real render, compare it with the contract ledger and intended
purpose, critique concrete defects, revise, and only then polish. Verification
must distinguish four claims: functional contracts preserved, purpose/IA fit,
visual-world specificity, and rendered implementation quality.

For iterative work, use the issue-to-outcome method in `critique-protocol.md`:
record baseline findings and observable acceptance conditions, then compare
matched current renders and states after implementation. Retain stable issue
IDs for partially improved, persistent, deferred, or unverifiable problems.
Do not infer product-wide improvement from one changed route; include a
coverage verdict for each in-scope route. For a new product, use its first
rendered candidate as the initial baseline rather than fabricating an old UI.

### 9. Generation brief

Apply the evidence trigger in `hard-invariants.md`. Translate the selected
purpose, IA, visual world, real content, states, applicable references, responsive model,
accessibility requirements, signature artifact, and contextual refusals into
one execution contract before the representative slice or implementation.
Target only dimensions that are open in the contract ledger. A generic
aesthetics prompt may not silently unlock typography, palette, motion, content,
or structure.

## Evidence and inspiration

For standard or deep research, build a small annotated reference set with
separate lanes:

1. usability or accessibility evidence;
2. real products from the domain and adjacent domains;
3. visual or cultural references outside the immediate software category.

Record the transferable principle from each reference. Dribbble, Awwwards,
Pinterest, and galleries are inspiration, never usability evidence. Direct
competitors reveal conventions but must not define the entire visual world.
Use `source-evidence.md` to classify each claim, record source access and
applicability, and select flow, research, craft, system, or typography sources
for the question actually being answered.

## Workflow authority matrix

| Workflow | Purpose | IA/content | Visual world | Functional contracts |
|---|---|---|---|---|
| `audit-surface` | analyze | analyze | analyze | read-only |
| `improve-existing` | locked | locked | improve within the authorized brief | locked |
| `restyle-existing` | locked | locked | replace deliberately | locked |
| `redesign-existing standard` | preserve unless opened | negotiable | negotiable | locked |
| `redesign-existing deep` | challenge explicitly | remodel when authorized | reset explicitly | locked |
| `build-product-surface` | define | define | define | product contracts locked |

When an unknown authority materially changes the result, present the preferred
direction and the authority gap before implementation. Do not quietly choose the
safer old structure and call it deep.

## Profile depth

- **quick:** bounded artifact, current purpose and IA fixed, one critique pass,
  targeted browser evidence.
- **standard:** explain the decisive choice, verify the affected desktop and
  mobile experience, and revise against the render.
- **deep:** explicit current-versus-target purpose, full contract ledger and
  content disposition, 2-3 orthogonal IA concepts, at least two distinct visual
  worlds, representative slice, and at least two rendered revision cycles.

Deep directions must differ in concept, not only geometry. If old and new share
the same purpose, content priority, interaction grammar, and visual semiotics,
the result is `RESTYLE, NOT DEEP REDESIGN` even when topology changed.
