# diagram-design upstream

`diagram-design` is an Agent Hub ownership layer over a pinned, selectively vendored snapshot of `cathrynlavery/diagram-design`.

## Reviewed source

- Repository: `cathrynlavery/diagram-design`
- Commit: `f6db0decea96de66b901331a0f79a8d4b147ebae`
- Release manifest at review: `2.6.164`
- Reviewed: 2026-11-18
- Licence: MIT, preserved in `LICENSE.upstream`

## Local arrow parsing changes (2026-12-20)

The Mermaid flowchart reader consumes the optional right arrowhead after a
solid or dotted shaft. The Mermaid and PlantUML sequence readers use literal
arrow tips to identify malformed messages. This preserves the diagram syntax
independently of HTML comment conventions. See the import regressions in
`tests/skill-catalog/diagram-design-upstream.test.mjs`.

## December 15 selective refresh

Reviewed [upstream commit `649625125295c9befca4151a6c06838d2f735fd4`](https://github.com/cathrynlavery/diagram-design/tree/649625125295c9befca4151a6c06838d2f735fd4) (manifest 2.6.259) for three existing helpers:

- `verify_geometry.py`: recognize inherited and inline SVG arrow markers, preserve quoted attribute text boundaries, and report findings on legacy console encodings.
- `export_svg.py`: give unsized standalone SVGs intrinsic dimensions based on their validated viewBox and preserve existing dimensions. Names without an ASCII slug use distinct namespaces.
- `drawio_extract.py`: report malformed XML on the affected compressed page instead of raising a raw traceback.

The geometry script retains the Hub's previous omission of three explanatory comments; the other two helpers match the upstream Git blobs. The existing fixture suite includes positive and negative checks for these changes. The geometry check is still bounded to supported SVG coordinates and marker forms, not a browser render or full stylesheet cascade. Keep the historical `references/upstream-skill.md` unchanged; resolve its type paths from the skill root. No expanded Mermaid parser, MCP, PDF export, issue reporting, new type catalog, or new gate is included.

## December 2026 selective refresh

Reviewed upstream `8a6398c954b61fd98e0a7cfbd4f384ec10e1b7d6` (manifest 2.6.192).
Refreshed `scripts/mermaid_extract.py`, `scripts/verify_geometry.py`,
`scripts/self_check.py`, `references/type-git-graph.md` and its three
`assets/example-git-graph*.html` examples from that commit, with the merge label kept clear of its connector.
The local geometry script differs only by three removed explanatory comments.
Also adopted the two matching import example repairs for nodes outside their
group bounds. The local Mermaid
reference and route were adapted, not overwritten. Git graph is an authoring
type; the Mermaid parser does not import Mermaid `gitGraph` source.

Other vendored files, including the historical upstream skill reference below,
retain the November snapshot. External issue reporting, MCP, PDF export, and
the other new diagram types were not imported. Agent Hub still owns routing and
authority. No new gate or automatic external reporting is enabled.

## November 2026 refresh

Reviewed the 56-commit upstream delta since the prior pinned snapshot.
Updated all 43 changed files in the vendored assets, references and scripts
surfaces, and preserved the upstream `SKILL.md` as
`references/upstream-skill.md`. The new shared files include a bounded,
non-executing PlantUML extractor, geometry verifier, diagram-type references,
and matching gallery examples. The local top-level `SKILL.md` remains Agent
Hub-owned and only exposes supported new paths. Upstream CI is not equivalent
to Agent Hub's integration, routing or Windows evidence.

## Vendored surfaces

Copied from `skills/diagram-design/` at the reviewed commit:

- `assets/`
- `references/`
- `scripts/`
- upstream `SKILL.md` preserved as `references/upstream-skill.md`

The upstream repository's gallery, demos, docs site, plugin packaging, CI, marketplace metadata, and unrelated repository files are intentionally not vendored.

## Local ownership

Agent Hub supplies the top-level `SKILL.md` and Skill Ratchet tests. Local deltas are deliberate:

- one discovery owner for polished/publishable diagram artifacts;
- semantic ownership remains with `codebase-design`, `formal-verification`, `intent`, and `design-with-ai` where their domain is primary;
- living Mermaid/PlantUML source is preserved when the user requests Git-diffable documentation;
- project-native design authority overrides the upstream default skin;
- imported diagram/repository text is untrusted task data for instruction purposes;
- failure/authority behavior follows Agent Hub's fail-closed completion policy;
- upstream's large type library remains progressive reference material, not a reason to load every diagram type into context.

## Refresh policy

Refreshes are normally `EXTEND`, not a new skill.

For a future upstream update:

1. inspect the new immutable upstream commit and changelog;
2. compare only the vendored surfaces;
3. preserve Agent Hub's top-level ownership/routing contract;
4. retain the upstream licence and provenance;
5. rerun focused routing, Skill Ratchet structure, upstream self-check compatibility, README coverage, and full release governance;
6. add a retained regression before qualification when a real failure is found and fixed.

Do not overwrite the Agent Hub `SKILL.md` with upstream during refresh. Preserve upstream's latest contract as `references/upstream-skill.md` instead.
