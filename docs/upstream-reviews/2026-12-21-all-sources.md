# Upstream review of all drifting sources (2026-12-21)

Every registry source whose remote HEAD had moved is reviewed at the HEAD below.
`vibecoded-design-tells` and `signs-of-ai-design` had not moved and keep their
earlier records. Reference-only sources are read for ideas; they never become
installed skills or canonical owners.

Each source is checked along three questions: which skills are new, which
upstream skills that AgentHub adapted have changed, and what changed in skills
AgentHub does not use. "Candidate" marks material worth adopting that this
review does not adopt; it needs its own change.

| Source | Previous | Reviewed HEAD | Disposition |
| --- | --- | --- | --- |
| addy | `57d90c8b` | `6d9652ef` | No adoption |
| emil | `f2a50de0` | `82d613b2` | Adopt the interrupt test; `ui-research` is a candidate |
| matt | `72188b29` | `6634aff3` | Adopt mock drift and the citation rule |
| pstack | `a0ddd1a6` | `6e5454d3` | Refresh `render.md`; pin moves |
| impeccable | `fd00b34e` | `ba1ff6f6` | Engine and skill update stays pending |
| anthropic-design-handoff | `0f946530` | `cda82fc8` | No scoped change |
| mengto-design | `83f7342e` | `b94a46da` | No adoption; game and 3D skills are candidates |
| ui-ux-pro-max | `81926e82` | `379cf5c8` | No adoption |
| penpot-mcp | `fba0c31a` | `366d8de6` | No adoption |
| ibelick-ui-skills | `aa3806d9` | `9cbc21ec` | No adoption |
| make-interfaces-feel-better | `7e2fab59` | `2a1d3aff` | No adoption; `feedback.md` and `interactions.md` are candidates |
| no-slop-ui | `c5f80190` | `2f72bec3` | No adoption |

## Canonical sources

**addy** (42 files). No new skills.

- Adapted and changed: `deprecation-and-migration` only replaces
  `npx migrate-check` with a placeholder; the local skill never had that
  command.
- Changed, not adapted: `ci-cd-and-automation` (provision gitignored fixtures in
  a fresh checkout), `constraint-driven-development` (placeholder owners and
  dates, `size-limit` preset and `depcruise --init` notes),
  `frontend-ui-engineering` (refetch after an optimistic update settles). Hooks,
  evals and plugin manifests stay out of scope.

**emil** (31 files).

- New: `interrupt-ui`, adapted as "Interrupt test" in
  `skills/design-with-ai/references/animations.md`. `ui-research` (open the
  products and components that solve a UI question, measure their states,
  keyboard, motion and copy, then recommend one) is a candidate for
  design-with-ai's reference research; not adopted here.
- Adapted and changed: `animation-vocabulary`, `choreograph`, `gestures`,
  `review-animations`, `emil-design-eng`, `break-ui`, `learn-taste`,
  `find-animation-opportunities`, `improve-animations`, `animation-performance`,
  `mobile-native`, `animate` and `animate-expo`. Every change is prompt
  wording: a different reply when run without a request, "ONE thing" and
  "REQUIRED" softened, an aiforui.dev link, and `improve-animations` no longer
  fixing subagent counts per effort level. No adapted rule changes. The
  historical `animation-vocabulary` snapshot in
  `references/motion-vocabulary-source.md` stays pinned to its recorded commit.
- `fix-layout-shift` drops `scripts/shifts.cjs` for an inline harness, which
  matches `skills/playwright/references/running-code.md`.

**matt** (64 files). No new skills; `setup-pre-commit` was removed.

- Adopted: "mock drift" from `tdd` into `skills/test-quality/SKILL.md`, and
  "only cite URLs you have opened this session" from `teach` into
  `skills/teach/SKILL.md`.
- Adapted and changed, already covered: `grilling` ("every fact looked up",
  covered by the local fact-finding rule), `handoff` (dated, recheck live state,
  covered by the local template), `setup-ts-deep-modules` (zero modules cruised
  means an unsupported TypeScript version, covered in
  `skills/codebase-design/DEEPENING.md`), `improve-codebase-architecture` and
  `code-review` (wording only).
- Changed, not adapted: `wayfinder`, `implement`, `implement-spec`,
  `ask-matt`, `setup-matt-pocock-skills` and the `ea` rename.

**pstack**. `pstack/` is unchanged since `a0ddd1a6`. Between the local pins
`4d5593ed` and `6e5454d3`, all 53 vendored runtime paths under
`pstack/skills/statechart/scripts/` (excluding `scripts/test/`) keep their Git
blobs. Only `references/render.md` changed; it is copied byte for byte (blob
`e7174ac7`). Besides rewording, it places the theme `<style>` block first inside
the root `<svg>` element so the SVG stays valid XML. `no-prose`, the
`statechart/SKILL.md` and `poteto-mode/playbooks/eval.md` changes, and the
poteto-help and guide edits are not adopted. The decision is `deferred`
until runtime qualification. The monitor prints that summary and fails only
when remote HEAD moves past the reviewed commit and the change is inside
`pstack/` or cannot be scoped.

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
and the decision is `deferred` until that engine is qualified. A newer remote
commit still fails the monitor. An engine-tag change at the same commit stays
in the deferred summary.

## Reference-only sources

**anthropic-design-handoff**: 16 commits, none in `design/skills/design-handoff/`.

**mengto-design** (274 files). The adapted methods (design-first prompting,
animation profiling, reference capture and originality review) have no upstream
change; the only changed skill is the personal `write-like-meng-on-x` voice
profile. 48 skills are new. Most are one-off art pieces (rain on controls,
liquid glass, ink headings, wax seals, retro consoles). Candidates for
design-with-ai's interactive-scene and gameplay work, not adopted here:

- `scroll-3d-scene-tour` and `3d-floorplan-intro`: scroll- and intro-driven
  camera choreography through a three.js scene. No local guidance covers
  scroll-bound camera tours.
- `project-depth-mapped-layers`: a camera-projected 2.5D scene from a still and
  its depth maps. Not covered locally.
- `pixel-game`, `pixel-game-shaders`, `animated-pixel-backgrounds`: 2D canvas
  games with hitstop, fixed-step loops and post-processing. Not covered locally.
- `procedural-dungeons`, `game-bosses`, `design-an-environmental-mystery`:
  level, encounter and puzzle design. Not covered locally.
- `game-vfx`, `character-rig`, `video-to-animations`,
  `simulate-character-cloth`, `aaa-realism-persistence`: overlap with existing
  design-with-ai effects and rig guidance; compare before adopting.

**ui-ux-pro-max** (120 files). No new skills. The adapted
`ui-ux-pro-max/SKILL.md` only rewords its search steps (style keywords from
`styles.csv`, when to run focused searches). The rest is Python search tooling
(Chinese, Portuguese, RTL) and stack CSVs.

**penpot-mcp**: one commit in `mcp/packages/`, a pnpm update.

**ibelick-ui-skills** (9 files). Adapted `baseline-ui` is unchanged. New
`refine-taste` iterates a taste canvas against its source version by version;
`extract-taste` gains canvas annotation. Both depend on browser session and
canvas helpers; not copied.

**make-interfaces-feel-better** (14 files). The adapted skill is rewritten as a
symptom-first polish pass: start from the moment that feels wrong, reuse a
nearby working component, and review per category with a new `review.md`.
`animations.md`, `surfaces.md`, `typography.md` and `performance.md` are
shortened. Two new references are candidates for
`skills/design-with-ai/references/micro-craft.md`, not adopted here:

- `feedback.md`: a pending label that keeps its width so Cancel does not move,
  copying twice (cancel the old reset, ignore stale results, no success icon
  when the clipboard is denied), and skeletons that match real content.
- `interactions.md`: hover reveals guarded by `(hover: hover) and
  (pointer: fine)` with `:focus-within`, tap-highlight suppression only with a
  custom pressed state, extended hit areas, decorative layers that let clicks
  through, and tooltip groups with an open delay and grace period.

Hit-area size and subtle press scale are already covered.

**no-slop-ui** (13 files). The adapted `SKILL.md` now starts from the product
task and the existing design system, adds review checks (compare the same task
from the same starting state, exercise the promised action, revisit an earlier
decision), discourages middle dots and em dashes as separators, and moves its
fixed visual rules under "fallbacks for operational interfaces". The local
adaptation keeps only the guardrail workflow and contextual review semantics in
`slop-signals.json`; not adopted in this review.
