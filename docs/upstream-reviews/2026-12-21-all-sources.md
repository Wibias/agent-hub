# Upstream review of all drifting sources (2026-12-21)

Every registry source whose remote HEAD had moved is reviewed at the HEAD below.
`vibecoded-design-tells` and `signs-of-ai-design` had not moved and keep their
earlier records. Reference-only sources are read for ideas; they never become
installed skills or canonical owners.

| Source | Previous | Reviewed HEAD | Disposition |
| --- | --- | --- | --- |
| addy | `57d90c8b` | `6d9652ef` | No adoption |
| emil | `f2a50de0` | `82d613b2` | Adopt the interrupt test |
| matt | `72188b29` | `6634aff3` | Adopt mock drift and the citation rule |
| pstack | `a0ddd1a6` | `6e5454d3` | Refresh `render.md`; pin moves |
| impeccable | `fd00b34e` | `ba1ff6f6` | Engine and skill update stays pending |
| anthropic-design-handoff | `0f946530` | `cda82fc8` | No scoped change |
| mengto-design | `83f7342e` | `b94a46da` | No adoption |
| ui-ux-pro-max | `81926e82` | `379cf5c8` | No adoption |
| penpot-mcp | `fba0c31a` | `366d8de6` | No adoption |
| ibelick-ui-skills | `aa3806d9` | `9cbc21ec` | No adoption |
| make-interfaces-feel-better | `7e2fab59` | `2a1d3aff` | No adoption |
| no-slop-ui | `c5f80190` | `2f72bec3` | No adoption |

## Adapted sources

**addy** (41 commits). Fixes land in skills AgentHub does not vendor:
`lighthouse_audit` no longer claimed to measure performance, `trust proxy` for
rate limiting behind a proxy, a refetch after an optimistic toggle settles,
resolving allowed roots with `realpath`, and a placeholder instead of
`npx migrate-check`. None of that text exists locally. Hooks, evals and plugin
manifests stay out of scope.

**emil** (21 commits). Most changes reword prompts for directory review (a
softer first reply, fewer "MUST"s) and add links to aiforui.dev.
`fix-layout-shift` replaces its bundled script with an inline Playwright
harness, which matches the existing adaptation in
`skills/playwright/references/running-code.md`. The new `interrupt-ui` skill's
test procedure is adapted into
`skills/design-with-ai/references/animations.md` as "Interrupt test". The new
`ui-research` skill was seen only as a file list and is not adopted.

**matt** (30 commits). Adopted: the "mock drift" anti-pattern from `tdd` into
`skills/test-quality/SKILL.md`, and "only cite URLs you have opened this
session" from `teach` into `skills/teach/SKILL.md`. Already covered:
`grilling` ("every fact looked up") and `handoff` (dated, recheck live state).
Not adopted: the `code-review` word cap removal, `wayfinder`, `setup-*`, the
`ea` rename and the removal of `setup-pre-commit`.

**pstack**. `pstack/` is unchanged since `a0ddd1a6`. Between the local pins
`4d5593ed` and `6e5454d3`, all 53 vendored runtime paths under
`pstack/skills/statechart/scripts/` (excluding `scripts/test/`) keep their Git
blobs. Only `references/render.md` changed; it is copied byte for byte (blob
`e7174ac7`). Besides rewording, it places the theme `<style>` block first inside
the root `<svg>` element so the SVG stays valid XML. `no-prose`, the
`statechart/SKILL.md` and `poteto-mode/playbooks/eval.md` changes, and the
poteto-help and guide edits are not adopted. The decision stays
`update-pending` until runtime qualification.

**impeccable** (1291 commits, whole repository). By path, most of the change is
in `tests/`, `crates/`, `extension/`, the plugin bundles and per-agent skill
copies. AgentHub consumes only the `skill/` payload and the pinned engine
release. In `skill/`:

- Adopted separately in #593: the Windows launcher's full-path `certutil` and
  the Turkish and Azerbaijani casing paragraph in `harden.md`.
- `BLOCKED_PENDING` with the engine: reference rewrites that call newer engine
  commands (`design-sidecar stamp`, `measure align --selector`, the Live and
  critique storage changes, `designer --wait`), the context-directive changes
  (#1836) and the large compressions of `critique.md`, `document.md`,
  `live.md` and `polish.md`.
- Not adopted: the Pi and DSH plugin bundles, Loop, Pro, account, upload and
  world-catalog work.

The latest engine tag `engine-v0.1.54` (`08fbb290`) is recorded as reviewed, not
qualified. The active engine stays 0.1.36, the 0.1.51 candidate in
`skills/design-with-ai/internal/impeccable/UPSTREAM.md` stays `BLOCKED_PENDING`,
and the decision stays `update-pending`.

## Reference-only sources

- **anthropic-design-handoff**: 16 commits, none in
  `design/skills/design-handoff/`.
- **mengto-design**: new 3D, game, video, Mac and illustration skills and a
  personal writing-voice profile. None touch the motivated-camera guidance
  already adapted in design-with-ai.
- **ui-ux-pro-max**: Python search tooling (Chinese, Portuguese, RTL), stack
  CSVs and rewording that points the final pass at the quick reference. No new
  design rule.
- **penpot-mcp**: one commit in `mcp/packages/`, a pnpm update.
- **ibelick-ui-skills**: a new `refine-taste` skill and an expanded
  `extract-taste`, both built on browser session and canvas helpers. Not copied.
- **make-interfaces-feel-better**: the skill is restructured into a standalone
  polish pass with `feedback.md`, `interactions.md` and `review.md`, and the
  repository adds Dependabot auto-merge. Its principles (follow every state,
  keep the target still, reverse halfway) are already covered by the existing
  adaptation in design-with-ai.
- **no-slop-ui**: the skill now starts from the product task and the existing
  design system, adds review checks (match starting states, exercise the
  promised action, revisit an earlier decision) and moves its fixed visual
  rules under "fallbacks for operational interfaces". Recorded as reference
  material; not adopted in this review.
