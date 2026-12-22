# design-with-ai sources

This skill is a Wibias orchestration/consolidation layer. Upstream sources supply
craft guidance; local routing, workflow composition, evals, and completion policy
are maintained here.


## Impeccable upstream integration policy (2026-11-23)

**Canonical owner:** `skills/design-with-ai/`. `pbakaus/impeccable` is a
reviewed upstream source and, where explicitly selected, an internal provider
under `skills/design-with-ai/internal/impeccable/`. It is **not** a second
discoverable AgentHub skill. Do not restore `skills/impeccable/SKILL.md`,
`internal/impeccable/SKILL.md`, a competing design router, or a parallel
acceptance/quality gate. Legacy command names remain DWA subroutes only.

On each new Impeccable release or relevant upstream change:

1. Compare the exact reviewed commit/tag and changed scope with the current DWA
   implementation, including internal runtime assets. A new upstream commit is
   a review trigger, **not** proof that every change should be copied.
2. Classify each meaningful capability, fix, or behavior change as
   `INTEGRATE`, `ALREADY_COVERED`, `NOT_RELEVANT`, or `BLOCKED_PENDING`.
   Record the upstream ref, impacted DWA owner, evidence, and rationale in the
   upstream review or an explicitly linked issue/PR. Do not silently drop a
   relevant improvement just because Impeccable is no longer standalone.
3. For `INTEGRATE`, improve the **existing DWA** workflow, reference,
   detector, optional internal provider, or test. Keep a single owner and
   preserve project design authority, ordinary DWA gate/receipt semantics,
   explicit-only engine activation, and host permission/security boundaries.
   Protect the behavioral delta with relevant regression/compatibility tests.
4. For `ALREADY_COVERED` or `NOT_RELEVANT`, give a concrete comparison or
   reason. For `BLOCKED_PENDING`, retain an actionable tracked follow-up
   and an honestly pending status; do not report the implementation as current.
5. Keep **reviewed upstream ref**, **local implementation pin**, and
   **runtime qualification** distinct. Only advance the installed engine
   release after coherent tagged-source/checksum verification plus appropriate
   Windows x64 launcher, fail-closed, hook, Live/browser, and negative-path
   evidence. Updating prose or reference files never qualifies a binary.
6. Run Skill Ratchet checks required by the affected skill and update the
   relevant upstream registry/provenance only after recording the disposition.
   Do not overwrite historical pins with a newer unreviewed `main` snapshot.

The canonical registry entry in `upstream-sources.json` must retain
`integrationOwner: "design-with-ai"`. The upstream checker rejects a missing
or competing owner and a blanket `not-applicable` decision for Impeccable.
That is an ownership guard, **not** an automatic relevance judge or installer.


| Source | Snapshot / access | Role | Licence / provenance |
|---|---|---|---|
| LexnLin design-with-AI thread | accessed 2026-07-12; URL recorded historically | Methods 1-3 and component-by-component framing | public thread, historical local note |
| emilkowalski/skills | commit `0f2e23b32bb1265e84cff8d3e75785fec953fb1b` reviewed 2026-11-14 (previous `4061b67b8d976a186aca118594f54b638c5f718a` reviewed 2026-11-12; original choreograph lineage `c8a79627b59d72d764d6ab6f2c87c09a48169833`) | motion craft, removal-safety, runtime motion advice and selectively adapted `choreograph` coordination guidance; no new skill route and no wholesale recipe import; `break-ui` remains owned by `fortify worst-case` | MIT |
| anthropics/knowledge-work-plugins `design/skills/design-handoff` | main tree `b4c9a4e1de4b42868b74a6fe30ac766f64e43a3e` reviewed 2026-11-19 | conditional implementation-ready UI handoff coverage and component/state matrix, narrowed to existing DWA `design-spec` and grounded evidence grades; no upstream code or example specification copied | Apache-2.0; procedural adaptation |
| MengTo/skills | original commit `321c769739b823de5eb94eb3a52aa1974fe783a2` reviewed 2026-09-04; scoped new review `3cc93458c4949c39a04e938ea7892a1d6d3d40bf` on 2026-11-18; game methods adapted from `b94a46da91b50358f961db38ad27c37ac10beb69` on 2026-12-21 | prior design-first prompting and animation profiling; additive reference capture completeness and originality-risk evidence procedures; `pixel-game`, `game-bosses`, `pixel-game-shaders`, `game-vfx`, `procedural-dungeons`, `design-an-environmental-mystery`, `scroll-3d-scene-tour` and `project-depth-mapped-layers` as `references/game-feel.md`, `references/pixel-postprocessing.md`, `references/combat-vfx.md`, `references/procedural-dungeons.md`, `references/environmental-mysteries.md`, `references/scroll-scene-tours.md` and `references/depth-mapped-layers.md`. Only local methods and optional built-in Node checkers adapted; no code, screenshot corpus, or browser runtime vendored | MIT |
| ibelick/ui-skills `baseline-ui` | local adapted snapshot | baseline UI floor | MIT |
| jakubkrehel/make-interfaces-feel-better | local adapted snapshot; `feedback.md` and `interactions.md` adapted at `2a1d3affe5ba207b68e084feef52b3254e9f7485` on 2026-12-21 | micro craft; feedback and interaction checks in `references/feedback-interactions.md` | MIT |
| nextlevelbuilder/ui-ux-pro-max-skill | commit `28b3b8dee8c976df4fa3e94aed4e092ad43fcb03` reviewed 2026-10-28 | bounded guidance retrieval, chart/native interaction guidance, master/override persistence, provenance/freshness and relevance-regression concepts | MIT; selectively adapted, no wholesale corpus import |
| Webdesign Journal design fundamentals / visual hierarchy / design language / styleguide material | accessed 2026-10-28 | perceptual hierarchy/Gestalt diagnostics, operational visual-intent vocabulary, imagery/styleguide completeness including AI-image rules | external practitioner guidance; selectively re-expressed, not mirrored and not treated as tested usability evidence |
| penpot/penpot | develop commit `e20a0d748eb9ae431c27a4a201ee9f7067d955e8` reviewed 2026-10-28 | Penpot MCP design-file/session adapter, remote/local capability boundary, read/write safety, current OAuth plus legacy token compatibility | MPL-2.0 source; no Penpot source vendored |
| JCarterJohnson/vibecoded-design-tells | accessed 2026-09-21 | relative evidence ranking for UI default tells, cluster-scanner concepts, and emerging replacement-default warning | MIT for repository code; harvested Reddit text is explicitly excluded by upstream and is not copied here |
| febbhav/signs-of-ai-design | accessed 2026-09-21 | secondary compositional taxonomy including numbered meta, repeated kickers, and default chrome | CC BY-SA 4.0; concepts are attributed and locally re-expressed rather than copied wholesale |
| LeoStehlik/no-slop-ui | accessed 2026-09-21 | guardrail workflow, product-vs-marketing mismatch, and contextual review semantics | MIT; fixed universal dimensions and style prescriptions were not adopted |
| Shin et al., Interrogating Design Homogenization in Web Vibe Coding, arXiv:2603.13036 | accessed 2026-09-21 | research rationale for making unspecified design decisions explicit and intervening during iterative refinement | research citation; used as process evidence, not as prevalence evidence for individual CSS tells |
| pols.dev/slop.md | accessed 2026-07-17 | anti-slop diagnostic/gates | external reference, not mirrored wholesale |
| Anthropic frontend-design guidance | accessed 2026-07-18 | subject-derived visual identity and self-critique | official public guidance |
| Mobbin / Baymard / GoodUI / Built for Mars / Growth.Design / Checklist Design / Refactoring UI / Learn UI Design / Practical Typography / Page Flows / Design Spells | source links retained in design evidence references | inspiration/research evidence classes | external sources; applicability varies |

## 2026-11-14 Emil upstream review

Reviewed three commits through `0f2e23b32bb1265e84cff8d3e75785fec953fb1b`.
The `choreograph` adaptation traces back to the earlier MIT snapshot
`c8a79627b59d72d764d6ab6f2c87c09a48169833` (2026-11-05);
this provenance is retained even though the reviewed upstream HEAD advanced.
New `learn-taste` is adapted as opt-in `learn-design-taste` under
`design-with-ai` with source-backed suggestions, conflict checks and
user approval before writing design rules. No standalone skill or competing
memory store. Corrected motion assumptions are adopted selectively:
`AnimatePresence` default sync does not release exiting layout, while
`transform` and `opacity` are the portable compositor-friendly properties.
`filter`, `clip-path`, and background color need actual browser evidence.
Other framework-specific examples and selectors are not blindly copied.

## 2026-11-18 MengTo scoped reference-evidence review

Reviewed `agent-skills/codex/stitched-full-page-capture/SKILL.md` and
`agent-skills/codex/audit-reference-originality/SKILL.md` from commit
`3cc93458c4949c39a04e938ea7892a1d6d3d40bf`. Verdict: EXTEND the
existing `design-with-ai` source-evidence workflow, with `playwright`
retaining browser control. Add conditional procedures and read-only local
geometry and exact-overlap diagnostics. These do not certify screenshot
pixels, automatically stitch images, judge legal originality, or replace the
current user-directed design acceptance. No upstream browser code or assets
were copied, and no new shared skill or global gate was created.

## Consolidation history

The July 2026 extension preflight kept taste, baseline, micro-craft, prompting,
motion review, runtime animation optimisation, and vocabulary as focused sibling
skills while `design-with-ai` acted mainly as a router.

That ownership decision is superseded by the 2026-09-04 Skill Ratchet `MERGE`
decision. The sibling model had accumulated mandatory cross-skill chains and
resource-routing overhead. Their capabilities are now internal progressive
references under one `design-with-ai` discovery surface.

The former local skill names remain valid historical/provenance terms only:
`design-styles`, `baseline-ui`, `make-interfaces-feel-better`,
`design-first-ui-prompting`, `review-animations`, `optimize-web-animations`, and
`animation-vocabulary`.

The September 2026 UI UX Pro Max review classified the useful delta as `EXTEND`,
not another merge/create. Product-to-style, product-to-palette, font-pairing,
landing-pattern, generic stack, and GSAP-preset datasets were intentionally not
adopted because they overlap current owners or would weaken the evidence/taste
model through category-driven defaults.

The 2026-10-28 UI UX Pro Max refresh remains `EXTEND + CLEANUP`. The upstream is
38 commits ahead of the September snapshot. Agent Hub refreshes provenance and
adopts freshness/relevance-governance and token/persistence concepts only where
they fit the local evidence model. It still does not import the style, palette,
font-pairing, landing-pattern, motion-preset, or generic stack corpora. The old
category/signal presets in local `dials.md` are removed because dial values now
come from explicit direction, incumbent measurements, inspected references, or
an explicitly selected visual direction rather than product stereotypes.

The same 2026-10-28 refresh classifies the Webdesign Journal material as
`EXTEND`, not a new discovery surface. Perceptual/Gestalt ideas are a bounded
diagnostic and practitioner interpretation, not usability proof. Styleguide and
imagery concepts extend the existing durable design truth rather than creating a
second styleguide owner or mirroring article content.

The 2026-10-28 Emil refresh again classifies as `EXTEND`, not a new discovery
surface. `animation-performance` strengthens the existing runtime-motion owner.
`break-ui` has no post-adoption delta: Agent Hub already adopted it on 2026-10-04
as the dedicated `fortify worst-case` workflow, including schema-backed realistic
stress data, real-boundary injection, environment pressure, report-before-fix,
and regression-fixture guidance. The new `remove-animations` skill mostly
overlaps Agent Hub's existing purpose/frequency motion gate, so no new route or
standalone skill is added. Only its removal-safety delta is adopted: check hidden
start states, completion/unmount/focus coupling, layout-motion masking, and
motion-coupled tests before deletion, then clean only artifacts orphaned by the
approved removal and require explicit approval before removing a dependency.

The 2026-10-28 Penpot review also classifies as `EXTEND`. Penpot is a design
source/editing surface, not an independent design owner. Agent Hub therefore adds
one progressive Penpot integration reference instead of `skills/penpot/`. The
integration pins upstream capability/provenance only: Penpot source, MCP server
code, client configuration, credentials, and session state are not vendored into
this skill. Current upstream OAuth support and legacy query-token compatibility
are treated as current-source facts, not a permanent universal client contract.

The 2026-11-12 Emil refresh classifies the new `gestures` skill as an
`EXTEND` of existing `references/direct-manipulation.md`, not another
standalone skill. It adds tracking-loop cost guidance, linked drag feedback,
velocity-aware dismissal and linear hold-progress cancellation. It keeps
local platform/gesture primitives authoritative and rejects copied magic
thresholds or a universal Vaul requirement. README-only changes were
reviewed without adopting a new routing owner.

The 2026-11-05 Emil refresh classifies `choreograph` as `EXTEND` for
coordinated motion only. `references/motion-choreography.md` is loaded
conditionally by existing motion-build, motion-audit and motion-review paths
when several elements respond to one event; isolated animation work remains
unchanged. The adaptation keeps lead/support/static roles, together/overlap/
sequence/carry choices, interruption and reduced-motion checks. It rejects
the upstream's absolute uniform-stagger prohibition, and corrects the
`AnimatePresence` sequencing claim: official Motion docs confirm
`mode="sync"` as the default, with `wait` as the explicit sequential mode.
The existing project token, accessibility and measurement gates remain canonical.

## Impeccable selective v4.10.0 review (2026-11-20)

Reviewed the tagged `pbakaus/impeccable` `skill-v4.10.0` commit
`b49177d32788f2dc585c42831d845dacf1ebed2c`. Adapted only two
non-runtime ideas into the existing DWA owners: the optional compact
navigation map for long approved design contracts
(`references/durable-design-contract.md`) and paired normal/reduced-motion
capture reasoning (`references/motion-build.md`). Existing DWA acceptance,
render verification, project authority and tool permissions take precedence.
The upstream 496-line critique rubric was not copied as a competing audit
owner, and no mandatory Impeccable motion-capture tool or reviewer was added.

## Unified Impeccable runtime migration (2026-11-20)

The local explicit Impeccable skill is being integrated under the canonical
`skills/design-with-ai` owner in AgentHub issue #404. Its non-entrypoint
files moved to `internal/impeccable/` and the separate `SKILL.md` entry
was retired. Command dispatch is a conditional DWA subroute in
`references/impeccable-routes.md`, not a second design workflow.

## Optional Impeccable engine 0.1.31 release sync (2026-11-27)

**Active candidate engine pin:** `0.1.31`. The previous reviewed
0.1.28 engine milestone is retained below as history. This is an
**engine-only** change inside the canonical DWA owner. It does **not**
install the standalone `skill-v4.11.1` skill or treat its new
account/Loop/auto-trust/upload behaviors as automatically authorized.

Use release `engine-v0.1.31` for the binary asset identity, and
`skill-v4.11.1` for the coherent source `0.1.31` version,
checksum manifest and launcher blobs. The engine tag's source
manifest still listed `0.1.30`, so never promote it directly.
`internal/impeccable/UPSTREAM.md` records the exact tag commits,
published asset SHA-256 values and Windows/POSIX launcher provenance.
Full native checks and independent Skill Ratchet qualification must
precede merge. The JS detector and browser/Live helpers remain
separately owned and are not implied Rust-engine parity.

This migration originally pinned legacy skill 4.9.1 and engine 0.1.24
with matching hashes. The 2026-11-23 **engine-only** release candidate
updates `internal/impeccable/scripts/VERSION` and its verified release-asset
SHA-256 manifest to engine 0.1.28 from the exact upstream
`engine-v0.1.28` release tag. The canonical DWA skill owns routing and
remains a selective adaptation of upstream skill 4.10.0 ideas, not a
wholesale replacement or a claim of complete browser/Live parity.
The upgrade's qualification boundaries are recorded in
`internal/impeccable/UPSTREAM.md` and issue #436.

Certain internal playbook paths, command labels, context and hook helpers
are deliberate AgentHub compatibility overlays and therefore no longer
byte-identical to upstream. Unmodified engine launchers and manifests
retain exact pinned Git blobs; verification must distinguish these sets.

The normal DWA quality gate continues to own task acceptance. Source-only
JS detection and its fail-closed scan receipt are independent from the
optional Rust engine. No generic DWA task launches the engine, downloads
binaries, installs hooks or starts a browser Live session. Full runtime,
hook and Live parity must be demonstrated before this migration is merged.

## Preserved source snapshots

`references/emil-design-eng-source.md` preserves the former 2026-07-15 Emil
reference byte-for-byte for provenance and recovery. It is a source snapshot,
not an executable routing contract. Historical sibling-skill names inside that
snapshot do not override the canonical routes in `SKILL.md`,
`references/motion-workflows.md`, `references/standards.md`, or
`references/quality-stack.md`.

`references/motion-vocabulary-source.md` preserves the former
`animation-vocabulary/SKILL.md` snapshot byte-for-byte. Its historical
frontmatter and routing instructions are inert source data. Normal naming tasks
load the compact `references/motion-vocabulary.md`; the source snapshot is only a
fallback for uncommon terms or provenance checks.

## Local ownership

Wibias-specific behaviour includes:

- one visible-UI owner and natural-language router;
- Direction -> Baseline -> Craft -> Gate quality stack;
- command/profile contracts and progressive resource loading;
- Penpot as a progressive design-file/session adapter with read-only-first inspection, bounded reversible writes, read-back verification, project-design-authority precedence, and host-local secret/config handling;
- motion craft vs live runtime performance evidence boundary;
- source-evidence and design-reference-library policy;
- bounded heuristic design-guidance retrieval separated from evidence, with freshness and relevance-regression governance;
- bounded perceptual hierarchy/grouping diagnostics that never become standalone usability evidence;
- evidence-ranked anti-slop signal registry with closed source provenance,
  semantic-family cluster scoring, reasoned contextual intent exceptions that
  never suppress hard safety gates, and positive/boundary-negative source
  calibration coverage for every active source rule entry/ID;
- optional read-only rendered DOM/geometry evidence for structural anti-slop
  questions that source scanning cannot establish, including contextual
  card-composition, elevation/rhythm, chrome-density, shell-pattern, and SaaS
  meta-template review, with positive and boundary-negative calibration coverage
  for every active rendered rule;
- semantic-family fusion of source and rendered evidence that preserves source
  hard gates while preventing the same contextual family from being counted
  twice across channels;
- a unified mechanical evidence receipt that binds source targets to declared
  routes and rendered snapshots, supports multi-candidate manifests, records
  measured/not-measured/partial coverage, and never turns mechanical evidence
  into a visual-quality verdict;
- contextual cross-surface macro-fingerprint comparison for G02 reuse without
  treating a shared product shell as automatic failure;
- product-UI data visualization and native/mobile conditional contracts;
- Skill Ratchet discovery, adversarial, model-parity, and regression coverage.

Future upstream refreshes must preserve these local ownership boundaries and must
not recreate retired discovery surfaces.
## Optional Impeccable engine 0.1.36 candidate (2026-12-05)

See `internal/impeccable/UPSTREAM.md` for the tagged-source, release checksum and isolated Windows evidence. Earlier engine records are historical. Full runtime qualification remains pending; no new account, upload or MCP registration route is enabled.

## November 30 selective source review

See `docs/upstream-reviews/2026-11-30-selective-sources.md` for exact reviewed
commits, local owners, adoption decisions and remaining managed-release work.

## Local design toolchain

Reviewed 2026-12-20 for optional Windows use. Keep the packages outside the
skill catalog. No upstream discovery prompts, global MCP wiring or production
dependencies are introduced. The local adapter uses Node, the installed
Python/Blender for headless work and a separate browser for critiques.

| Local dependency | Purpose |
| --- | --- |
| [@el4cteo/blender-skills 2.1.1](https://www.npmjs.com/package/@el4cteo/blender-skills/v/2.1.1) | Headless runner, node builder, baking, GLB export and import checks |
| [@gltf-transform/cli 4.5.1](https://www.npmjs.com/package/@gltf-transform/cli/v/4.5.1) | GLB inspection, deduplication and texture encoding |
| [@open-pencil/cli 0.18.0](https://www.npmjs.com/package/@open-pencil/cli/v/0.18.0) | Local HTML/CSS import, editable file, document inspection and JSX study |
| [@chenglou/pretext 1.0.0](https://www.npmjs.com/package/@chenglou/pretext/v/1.0.0) | Browser text layout entry |
| [Motion Debugger 0.6.0](https://github.com/ShadowKingYT444/motion-debugger/releases/tag/v0.6.0) | Advisory loopback critique with sandboxed Chromium |

These five packages declare MIT. Preserve their license files and dependency
notices. Blender has its own GPL terms. Verify the licenses for fonts, models
and assets separately. None of these operations needs model weights.

### Reproduce a provisioned host

Installation needs separate authority. The launcher checks
`AGENTHUB_DESIGN_TOOLS` first, then the user's local app data under
`AgentHub/design-tools`. Use a trusted absolute root. Keep the lockfile,
reviewed archives and notices there. Reuse an existing verified install.
For fresh provisioning, verify the release asset `motion-debugger-0.6.0.tgz`
(SHA-256 `1d210a28faf01c9caadf67411cf8178ff8aa2e6b045ada1d12cbf107732c89cc`),
store as `motion-debugger.tgz` next to a private package manifest, then
install in that directory. Review transitive changes when rebuilding the lock.

```powershell
npm install --save-exact --ignore-scripts --no-audit --no-fund @el4cteo/blender-skills@2.1.1 @gltf-transform/cli@4.5.1 @open-pencil/cli@0.18.0 @chenglou/pretext@1.0.0 ./motion-debugger.tgz
```

The reviewed upstream Motion Debugger CLI turns off the Chromium sandbox.
Use a sibling launcher only. Reproduce it once in the tool root with this
Node ES module. Leave the upstream file intact. The skill verifies the new
digest on each invocation. Re-review on every version change.

```js
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const dir = 'node_modules/motion-debugger/build/cli/'
const digest = data => createHash('sha256').update(data).digest('hex')
const src = readFileSync(dir + 'index.js', 'utf8')
assert.equal(digest(src), 'b63ad7186fdea923e23b92a7f63f5d1da88e89fe0d31ea151803f62f0498481d')
const safe = src.replace('args: ["--no-sandbox", "--disable-dev-shm-usage"]',
  'chromiumSandbox: true, args: ["--disable-dev-shm-usage"]')
assert.equal(digest(safe), 'f16bccc131ae6204aac7bf07857afd85ae1f1f0ab0989cd9e34674293a63ef59')
writeFileSync(dir + 'agenthub-sandbox.js', safe, { flag: 'wx' })
```

Validate with the actual [GLB](references/blender-gltf.md) and
[UI](references/local-ui-study.md) paths. Recheck online font resolution,
icon lookup, child process flags and the motion probe's network scope when
updating. The wrapper's local settings are not a system-wide telemetry block.

## Interactive graphics and repeat use

- [Rive agent guidance](https://github.com/rive-app/skills/tree/5f2a8e20c43bb63f470d4cabe259f20eee818f57)
  (MIT, Rive, Inc.) informs project selection. The CLI has separate vendor
  terms. The local adapter uses the Windows x64 release 1.15.0 from
  [Rive](https://rive.app/docs/cli/getting-started). After approval, verify
  the [manifest](https://releases.rive.app/cli/v1.15.0/manifest.json) and
  archive SHA-256 `f977cded1644180dce6c996b07dd03589db968e4e9ad0f7ed3148600090e486c`.
  Extract `rive.exe`, docs and samples into `rive/` below the same local tools
  root. Keep the upstream guide and its MIT notice beside it as
  `agent-guide.md` and `AGENT-LICENSE`, outside skill discovery.
  Set process-local `RIVE_HOME` to that directory's isolated `home/`
  and run the verified binary with `analytics off`. Keep it signed out.
  Recheck the binary digest in the adapter, flags, analytics and local
  captures on upgrade. Check font and artwork rights separately.
- [LottieFiles motion quality checklist](https://github.com/LottieFiles/motion-design-skill/blob/d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb/skills/motion-design/reference/quality-checklist.md)
  ([MIT](https://github.com/LottieFiles/motion-design-skill/blob/d77a9fc8cb371cab1ba5420df5bfd232cd14c9bb/LICENSE)).
  Independent review questions on attention, event intensity and repeated
  exposure inform [motion build](references/motion-build.md). No imported
  scripts, numerical thresholds, hosted Creator MCP or generated assets.

## Static delivery and procedural scenes

Windows private tools live in `$HOME/AppData/Local/AgentHub/design-tools/world-3d`.
Provision only on explicit request. Keep native binaries and npm packages
outside the skill. The following pins describe the Windows test baseline.

- [gltfpack v1.3](https://github.com/zeux/meshoptimizer/releases/tag/v1.3)
  Windows archive SHA-256 `f6e9c09d66af23da3da71b86f0652d2413e81c734e0aecd1cd3d0e6e6e8645c0`.
  Extract to pack. [MIT](https://github.com/zeux/meshoptimizer/blob/v1.3/LICENSE.md).
  Preserve separate [Basis Universal](https://github.com/zeux/basis_universal/blob/master/LICENSE)
  and [libwebp](https://github.com/webmproject/libwebp/blob/main/COPYING) notices.
- [Three.js r187](https://github.com/mrdoob/three.js/tree/r187), MIT, provides the
  browser helpers including CCDIKSolver, MeshSurfaceSampler and ProgressiveLightMap.
  Match loader, transcoders and host version.
- [Procedural Terrains](https://github.com/ZyFou/ProceduralTerrains), MIT, in
  a dedicated directory under the private tools root. From that root use
  `npm install --prefix terrain --ignore-scripts --no-audit --no-fund procedural-terrains@2.1.0 three@0.185.1`
  and preserve the generated lock. Transfer exported data only to the r187 host.
  None of these routes requires model weights. Check assets independently.

## Optional interactive simulation and framing

Windows x64 study with Node 24, Vite 8, React 19 and Three.js r187. Stage the
helpers in a trusted project with its own locked dependencies. The private
Windows tools directory also contains these packages. For an empty study use
`npm install --ignore-scripts --no-audit --no-fund --save-exact @dimforge/rapier3d-deterministic-compat@0.21.0 camera-controls@3.1.2 three@0.187.0`.
[Rapier](https://github.com/dimforge/rapier/tree/master/bindings/typescript)
is Apache-2.0. [Camera controls](https://github.com/yomotsu/camera-controls)
and Three.js are MIT. No model or asset rights are included. Keep scripts,
WASM and input data local. The optional physics-camera test needs these same
dependencies next to the staged skill. A skipped test does not qualify a host.

## Local component studies

Windows x64, Node 24, React 19.3.1, Vite 8.4.4, Tailwind 4.3.5 and Motion
15.0.3. Reuse an approved project or stage packages in a private study.
The tested Windows tools root under local app data has separate
AgentHub/design-tools/bridges/{ui,core,vrm} folders. Keep lockfiles and
notices there. Review changes before installing. No shared server is required.

- [Storybook](https://github.com/storybookjs/storybook/tree/next/code/addons/mcp)
  11.0.7 (MIT), with matching react-vite, addon-docs and addon-mcp packages.
  See [MCP setup](https://storybook.js.org/docs/ai/reference/mcp-server)
  and [telemetry](https://storybook.js.org/docs/configure/telemetry).
- [Style Dictionary](https://github.com/style-dictionary/style-dictionary)
  5.8.1 (Apache-2.0) in core. CSS variables feed a reviewed Tailwind inline theme.
- [Rive React](https://github.com/rive-app/rive-react) (MIT), react-webgl2
  4.45.0 with webgl2 2.61.0. Preserve separate asset and signing terms.
  The Windows runtime exercise used the MIT repository's [nested input fixture](https://github.com/rive-app/rive-wasm/blob/64e7c6742b86bc60d1a500bd41a57bb566c8ff71/js/examples/_frameworks/nested_inputs/assets/runtime_nested_inputs.riv)
  with its notice, served locally.

## Animated delivery

In the private core project, stage optional helpers alongside local packages.
The Windows study used the following pins with the existing Windows gltfpack 1.3.

```powershell
npm install --ignore-scripts --no-audit --no-fund --save-exact three@0.187.0 @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0
```

[glTF Transform](https://github.com/donmccurdy/glTF-Transform),
[meshoptimizer](https://github.com/zeux/meshoptimizer/tree/v1.3/gltf) and
Three.js are MIT. Optional [3D Tiles Renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS)
0.5.5 is Apache-2.0. Use only approved tiles and local decoders.

For humanoid work use a separate VRM project with Three 0.187.0,
@pixiv/three-vrm and @pixiv/three-vrm-animation 3.6.1
([MIT](https://github.com/pixiv/three-vrm)). The tested
[VRM Blender extension 4.10.6](https://github.com/saturday06/VRM-Addon-for-Blender/releases/tag/v4.10.6)
is MIT or GPL-3.0-or-later. Extension ZIP SHA-256
`699a678d912eda2409a1d92739df71ea5388d7e72c44eec7ac6a704e347121ee`.
No model weights are required. The Windows gesture used original segmented rigs.

## Optional regression, character and world tools

These routes use external packages in isolated projects. No learned weights or example assets are bundled.

- [Open Design Tokens](https://github.com/bezel-labs/open-design-tokens/tree/main/packages/open-design-tokens) 0.7.0 (MIT), [Storybook](https://github.com/storybookjs/storybook) 11.0.7 with addon-vitest and addon-a11y (MIT), [axe-core](https://github.com/dequelabs/axe-core) 4.14.1 (MPL-2.0), [Vitest](https://github.com/vitest-dev/vitest) 4.1.12 (MIT), Playwright 1.66.1 (Apache-2.0), pixelmatch 8.0.0 (ISC), pngjs 7.0.0 (MIT). See tests/component-regression/package-lock.json for the synthetic React 19 fixture.
- [Three Procedural Locomotion](https://github.com/PabloMesquida/three-procedural-locomotion/tree/3441e5992828c29202f50d1a1250cf4830b1df32) 0.11.1 (MIT), commit ZIP SHA-256 `20aaf6ce79e78f7c653058fcea75c33f20fecfef3b44790097366b3b28c310ab`. [Hackbuild IK](https://www.npmjs.com/package/@hackbuild/ik/v/0.1.4) 0.1.4 (MIT, bundled WASM), Three.js 0.187.0 (MIT). Use only the IK package for this route.
- [KinemIQ v1.0 GLB pack](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0) from Quaternius, 35 motions and mannequin mesh under CC0 1.0 per archive README. KinemIQ_Free_Animations_CC0_GLB.zip SHA-256 `64ca5ab4a92c9da079c5e88ca509391b0a58a24ccf2a1307b16e2f0fc6b23ffc`. Review other packs separately.
- [Lived-in Houses](https://github.com/bandurchencko/lived-in-houses/tree/4405ff040247d1e7469b783d756f52aceb501fca) (MIT), [navcat](https://www.npmjs.com/package/navcat/v/0.4.1) 0.4.1 (MIT). The probe uses palette materials and generated models. Check licenses for any added textures or authored assets.
- Optional [Obj2Tiles 1.13.0](https://github.com/OpenDroneMap/Obj2Tiles/releases/tag/v1.13.0) (AGPL-3.0) runs as a separate CLI. The terrain fixture generates its own texture and mesh. Optional [Unreal Engine](https://www.unrealengine.com/en-US/eula/unreal) 5.9.0 uses Epic's license and a pre-authorized local toolchain. The gameplay fixture uses original test code and engine primitives.

## Optional source tracing, bind transfer and scan collision

- [unplugin-jsx-source](https://github.com/astahmer/unplugin-jsx-source) 0.2.2 (MIT) for private local development only. Use the project's locked tooling. Run `tests/verify-source-diff.mjs` with local Playwright and its matching Chromium, preserving the relative test and script paths.
- [Robust Weight Transfer](https://github.com/sentfromspacevr/robust-weight-transfer/releases/tag/v1.2.0) 1.2.0, GPL. The ZIP includes GPLv3 and the Python entry header says GPL-2.0-or-later. Resolve terms before redistribution. Review native dependencies in THIRD_PARTY_NOTICES.txt. The [binding procedure](references/original-mesh-rigging.md) pins the external ZIP.
- [SplatTransform](https://github.com/playcanvas/splat-transform) 3.13.1 (MIT) for optional collision extraction. [Interactive scans](references/interactive-scan-worlds.md) reuses the Spark, Three.js and navcat stack. Keep captures and derived geometry private. No add-on, models, textures or captures bundled.
