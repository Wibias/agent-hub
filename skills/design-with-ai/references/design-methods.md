# Design methods

`design-with-ai` is the sole general router for visible UI work. Load this file
when a vague look-better request arrives or the user has not chosen a command.
Specialists do not compete for the same surface; the router selects and bounds
them.

## Ownership first

| Request | Canonical owner |
|---|---|
| Look better, polish, restyle, redesign, build visible frontend UI, including interactive scene-based product UI | `design-with-ai` |
| Implement camera motion for product navigation or an interactive reveal | `design-with-ai` -> `motion-build` |
| Explicit legacy Impeccable command | `design-with-ai` with internal `impeccable <verb>` route |
| Journey, information architecture, service design, research, or ethical UX strategy | `intent` or its named leaf |
| Conversion-specific landing or pricing page | `conversion-pages`, routed by `design-with-ai` when visible implementation is requested |
| Module, SDK, domain, or API interface shape | `codebase-design` |
| Throwaway concept prototype | `prototype` |
| Existing UI failure and edge-state hardening | `fortify` |
| shadcn component operations | `shadcn` |

The word "design" alone never activates every design capability. Resolve one
owner, then load only the internal references and genuine specialists required
by the selected workflow.

### Named optional specialist classification

When the user names an installed specialist as optional rather than invoking a
specialist command (for example, `use shadcn if useful`):

1. Open this `design-with-ai` contract and the named specialist's `SKILL.md`
   once before deciding whether to delegate.
2. Record a concise classification before implementation:

   ```text
   COMPETING-SKILL CLASSIFICATION
   owner: <canonical owner>
   candidate: <named specialist>
   classification: owner | bounded-specialist | not-applicable
   reason: <scope evidence from both skill contracts>
   ```

3. General visible-UI work remains owned by `design-with-ai`. Classify
   the optional candidate by its actual domain, citing both skill paths.
   For example, `fortify` is a real candidate for visible-state resilience,
   but visual styling of an already working error state does not by itself
   require delegation or authorize changes to state semantics or permissions.
   An Impeccable adjective or command belongs to DWA, not a competing skill.
4. Classification is not execution. Do not run the candidate's setup, command,
   or broader workflow unless it is selected after classification.
5. Do not expand this check to unrelated installed skills. It applies only to a
   user-named plausible candidate or a concrete owner conflict surfaced by the
   selected workflow.

This classification satisfies the competing-skill boundary without turning a
general polish request into an unrelated specialist task or silently ignoring
an optional installed candidate.

## Choose tools for the question

Think at the scale of the whole experience before polishing its pieces.
Use sketches, references, source artwork, prototype code, image tools or
component work as useful; combine them or switch when the design needs it.
There is no default “highest quality” method or declaration to file.

## Look-better default

For look better / polish / improve UI / less AI without an explicit command:

1. Keep `design-with-ai` as owner.
2. Route to `improve-existing standard`.
3. Load `existing-ui-workflows.md`, `core-design-workflow.md`, and the applicable
   evidence references for the selected profile.
4. Run the internal quality stack:
   `Direction -> Baseline -> Craft -> Gate`.
5. Load an internal Impeccable craft reference only when the selected work
   needs it. Do not start its engine or make it a generic prerequisite.
6. Motion is opt-in. Use a motion route only when requested or when a grounded
   opportunity is explicitly selected. For scene-based product UI, inspect
   existing objects and available viewpoints with `scene-composition.md`
   even if the selected solution is static. Do not turn visual improvement
   into an unrequested cinematic sequence.

If the product model, surface role, journey, information architecture, or
content placement appears wrong, do not polish by reflex. Route to
`redesign-existing`. Use a bounded Intent leaf only for the strategic gap, then
return its artifact to the visual workflow.

## Work from the experience

Use `core-design-workflow.md` to shape the concept and carry its decisions
into production. A reference can answer a visual question without becoming
an implementation template. Test the deciding part of a design before
investing in its details. Do not prescribe component or section order
before you know how the experience should work.

## Specialist map

| Need | Owner / route | Boundary |
|---|---|---|
| General visible UI workflow | `design-with-ai` | sole router |
| Taste, macrostructure, anti-slop | `design-with-ai` `taste-workflow.md` | internal direction phase |
| Baseline quality floor | `design-with-ai` `baseline-ui.md` | internal baseline phase |
| Micro craft | `design-with-ai` `micro-craft.md` | internal craft phase |
| Locked generation/spec prompt | `design-spec` | internal prompting route |
| Missing motion | `motion-opportunities` | internal motion discovery |
| Motion audit/review/plans | motion routes | internal motion craft |
| Runtime animation jank/leaks | `motion-optimize` | live profiling required |
| Motion terminology | `motion-name` | lookup only |
| Deep command-based craft | `design-with-ai impeccable <verb>` | explicit, internal, opt-in |
| UX strategy, journeys, IA, ethics | `intent` and leaves | strategic artifact return |
| Conversion landing/pricing | `conversion-pages` | bounded goal-specific specialist under `design-with-ai` for visible implementation |
| Throwaway prototype | `prototype` | non-production concept branch |
| Edge/failure states | `fortify` | robustness specialist |
| shadcn components/CLI | `shadcn` | component/tooling specialist |
| Module/API interface shape | `codebase-design` | non-visual interface owner |

## Delegation receipt

Every delegated design specialist receives:

```text
owner: design-with-ai
command: <exact specialist command>
target: <bounded path or surface>
profile: quick | standard | deep
locked_constraints: <list>
completed_steps: <list>
requested_output: <artifact or diff>
return_gate: <what design-with-ai will verify>
```

Without a valid receipt, a specialist runs only when the user explicitly invokes
it. Otherwise it returns control instead of guessing or reopening method choice.

## Hard rules

1. One general visible-UI owner per task: `design-with-ai`.
2. Existing implementation is evidence, not design authority.
3. If the first render misses the brief, revise the design, not just its finish.
4. Coherent palette, type, shape, and interaction logic are required; no single
   visual recipe applies to every product.
5. Look-better runs the full internal quality stack, not one phase alone.
6. Strategic UX leaves do not take over visual implementation.
7. Internal Impeccable playbooks do not rerun completed DWA workflow steps.
8. Verify the rendered result before claiming modifying UI work complete when
   suitable tooling exists.
