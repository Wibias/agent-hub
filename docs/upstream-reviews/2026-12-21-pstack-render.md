# pstack upstream review (2026-12-21)

## cursor/plugins, scope `pstack/`

- Previous reviewed HEAD: `a0ddd1a6e4d568ff68fd6a7c3612192808f19c8e`
- New reviewed HEAD: `6e5454d3122958dd6a90e7299668a37cf2440ec3`
- Scoped delta since the previous review: none. Every later upstream change is
  outside `pstack/`.
- Previous local pin: `4d5593ed7f5d978ab643800443aad3d8c131d289`
- New local pin: `6e5454d3122958dd6a90e7299668a37cf2440ec3`

Between the two local pins, the vendored statechart runtime is unchanged: all
53 paths under `pstack/skills/statechart/scripts/` (excluding `scripts/test/`)
keep their Git blobs. Only `pstack/skills/statechart/references/render.md`
changed. It is copied byte for byte. Apart from rewording, it now places the
theme `<style>` block first inside the root `<svg>` element so the SVG stays
valid XML.

Not adopted, as in the 2026-12-05 review: the `no-prose` skill, the
`statechart/SKILL.md` and `poteto-mode/playbooks/eval.md` changes, and the
poteto-help and guide edits. AgentHub vendors only the runtime and the render
reference; `formal-verification` stays the owner.

The registry decision stays `update-pending`: runtime qualification is still
outstanding.
