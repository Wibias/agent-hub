# Design reference library adapter

Use the shared catalog before broad external research for standard and deep
non-motion work. The catalog lives outside this skill so its records are loaded
selectively rather than injected into every design context.

## Query contract

From USERPROFILE/.agents run:

    node knowledge/design-references/scripts/query-runtime.mjs --profile <profile> --surface <surface-family> --job "<single job>" --platform <platform> --dimensions <comma-separated-dimensions>

Use the surface taxonomy from
knowledge/design-references/taxonomy.json. For an open spatial study, use
`--compact` with the actual `interactive-3d` or `spatial-xr` platform to see
coverage and exact-platform leads without the generic inventory. Compact output
keeps full-profile coverage counts, but none of its leads has thereby been
inspected. Inspect selected original sources rather than loading the full index.
If no record matches, carry the gap forward; only query another platform when
you can name a transferable question. This does not lower evidence minimums
or prevent a cheap reversible study while the gap remains open.

- Exit 0 means the library supplied a complete fresh sample.
- Exit 2 means the output contains coverage gaps. Research only those gaps.
- Other non-zero exits are tooling failures and block claims that the library
  was used.
- Only reviewed, non-stale records count toward the profile sample.
- Map every selected record to one decision or open question before using it.
- Do not load cached images by default. Load a bounded visual subset only when
  text observations cannot resolve a visual decision.
When the requesting workflow is visual (restyle, redesign, build-product-surface,
or any visual-world decision), verify that the returned sample contains enough
visually inspected records (tag `visual-verified`) for the selected profile:
deep requires >= 8 across direct-domain plus adjacent-domain combined; standard
requires >= 4; quick requires >= 1. If the sample falls short, treat the
shortfall as a coverage gap and do targeted live research (rendered inspection)
even when coverageGaps is empty -- the library's structural coverage does not
certify visual evidence. Cached screenshots for visual-verified records live
under the user cache path recorded in each record's provenance and may be
loaded as a bounded visual subset for direction work.

## Decision-specific retrieval (MEDIUM/HIGH)

For modifying MEDIUM/HIGH structural decisions at any profile (including
camera/scene or motion work), query specific design problems in addition to
the existing applicable profile sample. Do not expand an isolated LOW repair
into broad reference discovery. From the existing catalog root use:

    node knowledge/design-references/scripts/query-decisions.mjs --topic hierarchy-reveal --state any --surface realtime-multiplayer --platform web-responsive --constraints "Result should dominate a settled draw wheel"

Choose a relevant topic from containment, hierarchy-reveal, controls,
asset-identity, motif-distribution, states, responsive, motion, spatial-camera,
semantic-reuse, accessibility, performance. Specify actual target context:
web-responsive, native-mobile, native-desktop, interactive-3d or spatial-xr.
Use a relevant state or any for exploration. Start with the actual job,
state and non-negotiable constraints, not a guessed object, layout or camera.
While the organization is open, look for a contrast that tests what the
arrangement must let the user see or do; a technically relevant lead is not
evidence for the premise. Use `--evidence-only` for open-concept evidence and
a technique lookup when construction or feasibility needs it. Open only
the relevant records and linked sources. Read for transferable intent or
mechanisms; no example prescribes the solution.
For an open spatial arrangement, query `controls` for direct action on the
work object and `states` for linked object and readout. For dense work, use
`hierarchy-reveal` for simultaneous comparison versus inspection, and
`responsive` when actual data or available space changes the suitable view
or when the same work moves between devices. Phrase the deciding constraint,
not a reference name. Treat analogies as leads, not as evidence for unrelated
tasks with the same topic. When one of these choices remains open, use the
[spatial decision context](../../../knowledge/design-references/patterns/spatial-decision-examples.md)
for bounded contrasts from original sources that do not fit the profile
catalog. Those comparisons do not close a coverage gap by themselves.

The local supplemental query does not change the existing production
Graph/host route or satisfy the existing profile sample requirements.

Read positive examples and negative/mixed counterevidence separately.
Only reviewed, fresh, available, independently reviewed declarations with
appropriate evidence class are eligible; source-text interpretation is
not inspected visual proof. Exact declared matches are leads, not proof
of constraint applicability. Existing conditional patterns and their
reviewed available linked examples remain useful; a pattern counterexample
is an alternative context, not necessarily poor UX. Never interpret a
negative decision as a style to reproduce. Inspect the actual source and
evaluate transfer in the current product. Record what you transfer or
reject and why in the existing concept comparison. Distinguish no relevant
example from an actual reviewed negative. Exit 2 or missing visual evidence
requires bounded targeted research or an explicit coverage gap. Candidates,
unavailable sources and unverified visual examples do not fill the gap.
Never manufacture a reference or promote a candidate for convenience.

## Authoring resources during exploration (optional)

Use a project primitive or runnable lead when a particular direction needs
construction or when feasibility separates live options. By default a
spatial-camera or asset-identity evidence gap still returns up to two local
studies in `authoringResources`; `--evidence-only` omits them without
changing the evidence, coverage gaps or exit status. These studies are not
evidence coverage. Do not repeat a lookup that already supplied useful leads.

If you know what needs to read or work but not which technique to use,
describe that open question without `--topic`:

    node knowledge/design-references/scripts/query-decisions.mjs --resources-only --surface operator-control --platform interactive-3d --constraints "Make the object silhouettes and material family read as one visual world"

Add `--topic` to narrow a known technical question. This lexical lookup
returns no leads if the tags do not match; rephrase the missing capability
once or use a suitable project primitive. It neither requests broader
research nor fills an evidence gap. `--resources` adds authoring leads
to the evidence query. Open the selected path under
`knowledge/design-references/` (or its pinned upstream URL) and transfer
only the useful mechanism, not the example's layout or look.

For world and shot development, use the editable
[whole-frame art-direction study](../../../knowledge/design-references/examples/asset-craft/README.md#develop-the-whole-frame)
to explore work face, surroundings, material family and light together, and
[render authored cameras](../../../knowledge/design-references/examples/spatial/README.md#render-authored-cameras)
to compare meaningful working and detail views without reauthoring the scene.
When the room and actual controls work separately but lose quality together,
[rework one real working view](../../../knowledge/design-references/examples/spatial/README.md#rework-one-real-working-view)
with the same product state across the authored and implemented views.
For a specific construction or integration decision, executable leads include
[stateful mechanism and responsive projection](../../../knowledge/design-references/examples/spatial/README.md#construct-a-stateful-optical-router),
[Blender-to-WebGL lighting transfer](../../../knowledge/design-references/examples/spatial/webgl-transfer/README.md),
and [mechanical hero-asset construction](../../../knowledge/design-references/examples/asset-craft/README.md#build-an-editable-mechanical-hero-assembly).
Retrieve the technique that resolves the current question; the optical
demonstrations are not product or style templates.

## Returning new evidence

New live discoveries enter as candidates. Generate a template with:

    node knowledge/design-references/scripts/new-record.mjs --surface <surface-family> --stratum <primary-stratum>

Complete the record from the inspected underlying source. A different reviewer
must use review-batch.mjs before the record becomes reusable. Never edit a
candidate directly to reviewed, fabricate access, or count a directory page.

## Failure handling

If the catalog is missing, invalid, or has insufficient legitimate coverage,
record the exact gap and continue with the bounded source-evidence workflow.
Do not lower profile minimums, include stale records, or replace inspection with
vendor corpus claims.
