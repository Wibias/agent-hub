# Verification contract

Use before claiming a modifying `design-with-ai` workflow complete.

## Read by applicable section

Read the required sections in full at their phase, not this entire file.

1. Before editing existing UI, use [Before/after iteration evidence](#beforeafter-iteration-evidence).
   For standard/deep work, also prepare any applicable frozen baseline using
   [Machine-checkable iteration closure](#machine-checkable-iteration-closure-standarddeep-modifying-work).
2. On the candidate, run [Mechanical checks](#mechanical-checks) and
   [Rendered verification](#rendered-verification). Select the detector and
   receipt sections they link only when their stated conditions apply.
3. Before handoff, apply [Before/after iteration evidence](#beforeafter-iteration-evidence)
   if not read earlier. Standard/deep modifying work must apply
   [Machine-checkable iteration closure](#machine-checkable-iteration-closure-standarddeep-modifying-work)
   and [Executed gate evidence](#executed-gate-evidence-standarddeep-modifying-work)
   to the final candidate. All modifying work must apply [Completion](#completion).
   Quick or narrowly cosmetic work still needs truthful evidence; for a
   consequential stateful action, follow the applicable workflow and formal
   closure evidence instead of narrative-only closure.

Use the example receipt only when you need a sample, not as the acceptance contract.

Read additional sections for their actual triggers:

- Execution provenance: repeated ineffective or missing fixes.
- Semantic reuse and spatial evidence: applicable meaningful representation,
  asset/scene or structural reuse decisions.
- Profile-aware provider execution: resolved local web UI.
- Quality-stack evidence: look-better or final redesign/new-surface polish.
- Dense desktop monitor quality evidence: native/desktop monitoring surfaces.
- Structural state evidence and current proof, and Conditional approved-design
  identity gate: MEDIUM/HIGH structural choices or applicable approved/v2 work;
  load before the affected pre-edit decision or final evidence.
- Autonomous repair-before-handoff: modifying improve-existing work.
- Task-first, Navigation and detail-role, Workflow semantics, and Style
  allocation receipts: applicable operator, navigation/detail, stateful
  workflow or material visual-direction/style questions, respectively.
- Motion verification: actual motion changes or performance claims.
- Release governance: maintenance/release of the canonical skill repository.

If applicability is uncertain, read the potentially applicable section.
Reassess when scope or risk changes. Do not omit any required section or
replace it with a summary. Reuse complete unchanged reads under hard invariants.

## Execution provenance when a repeated fix has not landed

When prior design issues recur despite a claimed successful iteration,
use `references/activation-debug.md` to check the installed skill copy and
host trace before diagnosing the UI result. Distinguish:

- `DISCOVERABLE_MATCH`: equivalent installed files, **not** proven activation;
- observed host skill/reference reads and gate commands with exit status;
- product/browser assertion results and current matched renders.

Hub CI alone cannot certify which skill another agent loaded, or whether
a target app's publish/route behavior was tested. Record missing runtime
evidence as `NOT_VERIFIED`. Do not turn another cosmetic refinement into
a false resolution of a known functional finding.

## Semantic reuse and spatial evidence (conditional)

For applicable changes, retain the pre-edit inventory, role-match dispositions
and shot plans defined in `scene-evidence.md`. A successful inventory check
is only a structural disposition check. Reconcile against current source and
actual before/final render evidence. Apply the paired review in
`critique-protocol.md` across the work state and consequential branch.
For applicable fitted or moving assemblies, check that the source-geometry
result from [Scene Construction](scene-construction.md#fit-and-motion)
covers the final source, required members and authored motion interval. A
picture or a successful export without those checks does not establish fit
or travel. Use transition samples for framing, occlusion, reduced motion and fallback
where applicable; verify relevant performance budgets in the runtime.
Do not treat declared anchors, a single endpoint screenshot, or EVALUATED as
proof of a working or visually accepted spatial experience. Missing inventory,
render coverage or accessible-equivalent evidence remains unverified.

## Mechanical checks

Run required repository-native format/lint/type/build/test gates. Choose
affected tests from changed behavior, shared consumers and project rules;
use the project's affected-test runner when suitable. During repairs, run the
smallest reproducer and batch coherent edits before rerendering. Run required
broader regressions on the stable candidate, not on every intermediate edit.
Repeat only checks invalidated by a new change, missing coverage or actual
failure; if impact is uncertain, broaden. Combine viewport/state assertions
in one valid setup when practical, retaining individual failures and coverage.

For pre-existing unrelated failures, reuse a recorded baseline comparison
only when the failed test identities, failure signatures, relevant inputs,
dependencies, runtime and command remain comparable. Recheck if they change
or the affected scope is uncertain. Report existing red checks as red;
do not treat them as new defects or as passed. Required relevant failures
still block completion; project-wide red is never project-wide PASS.
Never weaken assertions, change fixtures to hide failures, or reuse tests
as proof of changed behavior.

For native source coverage not already measured by a provider or receipt,
use [Native source evidence](#native-source-evidence). A non-zero required
gate blocks completion; contextual detector leads require adjudication.

## Profile-aware provider execution

For a resolved local web UI, run the existing profile-aware provider check
on the stable candidate; see `provider-quality-rollout.md`. It runs the
native taste gate itself (quick: native only; standard/deep: optional
Impeccable as configured; browser Taste Skill: explicit opt-in only).
Use its native result for the same unchanged source scope and intent;
do not run the standalone PowerShell wrapper again for identical coverage.
Use `--intent` for the same applicable exception contract. Run any uncovered
required source checks separately. Preserve all provider statuses and artifacts,
including unavailable/failed evidence. Native HOLD remains blocking; scoped
clear is not COMPLETE.

## Quality-stack evidence

For look-better and final redesign/new-surface polish, record evidence for the
applicable internal phases:

1. Direction (`taste-workflow.md`)
2. Baseline (`baseline-ui.md`)
3. Craft (`micro-craft.md`)
4. Gate (taste gate + rendered verification)

A read-only audit does not need to pretend implementation gates ran.

## Rendered verification

Before relying on a visual path, apply the actual-image capability check in
[critique-protocol.md](critique-protocol.md#image-capability-and-early-critique).
A missing visual path is not a render PASS.

When suitable tooling exists, inspect representative desktop and mobile states.
Check hierarchy, overflow/clipping, interactive states, focus, contrast,
responsive transposition, and any affected loading/error/empty state. Screenshots
must correspond to the current candidate, not a stale earlier build.
Where behavior determines acceptance, check real interaction and status
changes as well as appearance.

For web targets with browser evaluation, use
[Rendered web detector evidence](#rendered-web-detector-evidence).
Otherwise continue with screenshots/live renders and mark DOM-derived
evidence not measured; never fabricate it or mark a missing render PASS.

## Dense desktop monitor quality evidence (conditional)

Native Windows render evidence should be captured **externally** by the
DWA agent using authorized Computer Use/PowerShell, UI Automation and Win32,
without modifying the application's startup code or adding a product-side
export switch. If an elevated native app blocks cross-integrity access,
try an authorized same-integrity external tester first; do not bypass UAC.
Unavailable custom-painted text geometry stays `NOT_VERIFIED`, not a made-up
exact rectangle. A missing measurement is **not** permission to modify
PCGuardian just to implement a test exporter. Product source repairs remain
appropriate only for independently confirmed defects within the user's
authorized improvement scope.

The full-window desktop monitor now has a concrete conditional
`DENSE_DESKTOP_MONITOR` render-evidence contract. For `COMPLETE`, bind the actual source root. With a canonical
project-local receipt and ledger in `.design-with-ai` plus a root-level
`.csproj`, the gate automatically selects the native source even without
`--source-root`. Explicit `--source-root` remains available for
nonstandard layouts; a broken ancestor `.git` is never altered.
Proof verification reports `sourceBound` separately from validity, so a
structurally valid `PARTIAL` with `projectSource: null` is visibly **not**
a source-freshness certification. When that surface is
being modified, the iteration receipt MUST name `surfaceKind:
"DENSE_DESKTOP_MONITOR"`; `COMPLETE` requires the additional
`--render-evidence` artifact. Its measured geometry (including KPI supporting-text bottom clearance against the rendered separator), screenshot bytes
and actual source SHA-256 are checked by
`scripts/desktop-render-evidence.mjs`, `desktop-viewport-matrix.mjs` and
`run-iteration-gate.mjs`. A PARTIAL desktop receipt may include a measured subset of real renders,
but may not claim visually closed findings without supported reinspection.
Repeated medium/high visual defects cannot cycle indefinitely through
observation-only PARTIAL receipts. Durable history triggers
`persistentRepairActions[]` when a defect has twice been assessed
open and is observed PERSISTS, REGRESSED or genuinely observed
IMPROVED_BUT_OPEN again. For an ongoing IMPROVED_BUT_OPEN assessment,
current `reassessment.observed` and method RENDER, MEASUREMENT or RUNTIME
plus an evidenceRef are required. Otherwise classify as UNVERIFIED. Report SOURCE_REPAIR
with source-file and before/after evidence, or a truthful BLOCKED reason
and nextStep. This checks consistency of declared evidence, not source diff
authenticity. A different defect cannot reuse a historical finding ID:
route, kind, symptom and acceptance are immutable. During IMPROVE,
older unresolved HIGH/MEDIUM issues take precedence over new cosmetic
work or solely low-priority changes. A justified exception needs
`priorityDeferrals[]` with actual explicit user scope, dependency or
blocker and an evidence reference. BLOCKED must also name the next step.
An explicitly requested RESTYLE is not silently converted into an
unrelated repair task.

**Every old open visual finding must be reconsidered before new UI work.**
For `DENSE_DESKTOP_MONITOR` with frozen `IMPROVE` baseline and
`changeSummary.kind !== "NO_CHANGE"`, supply `visualCarryoverReviews[]`
with one current review per unresolved historical VISUAL/DETAIL finding.
`OBSERVED` entries require source, evidence, viewport and issue code,
and feed the screenshot-to-repair check. `NOT_VERIFIED` needs an evidence
reference and next verification step; do not invent pixel measurements.
A task repair addressing one previous HIGH/MEDIUM issue does not excuse
all other unresolved HIGH/MEDIUM issues: each unaddressed finding needs
a specific `priorityDeferrals[]` entry with an actual justified basis.
Valid PARTIAL alone is not equivalent to visual completion. These guards
check submitted evidence accounting, not image authenticity, and they
cannot infer screenshots omitted entirely from the agent's inputs.

**Current screenshot defects must drive action, not another PARTIAL loop.**
When the latest user-provided or agent-captured screenshot visibly confirms
a defect (including crowded KPI footer text or vertically misaligned search
placeholder), inspect it and bind the original finding ID to
`currentVisualObservations[]` with `observed: true`, `reportedBy`,
`SCREENSHOT_REVIEW` or another real inspection method,
`evidenceRef`, `viewportId` and `issueCode`. Uninspected reports
must not be promoted to observed evidence. An observed defect cannot
be downgraded to UNVERIFIED/DEFERRED for lack of *other* viewports.
For an authorized IMPROVE task, the receipt validator requires targeted
SOURCE_REPAIR or an actual BLOCKED action for observed HIGH/MEDIUM or
explicitly user-observed defects. The render validator derives equivalent
observations from true `renderInspection` flags, even if the agent omits
`currentVisualObservations[]`. This is evidence-accounting, not machine
authentication of screenshot pixels. A new defect repaired in the same
iteration can appear in `changeSummary.addressedFindingIds` so long
as its ID is present in the final receipt and persisted ledger.
Custom-drawn text with no reliable glyph bounds can still be reviewed
visually and repaired; do not pretend the six-DIP gap was measured.

A `PARTIAL` desktop receipt claiming `gates.render: "PASS"` must
now include a current v2 `COMPACT:IDLE` screenshot with KPI footer/
divider geometry; a near-touching KPI line contradicts PASS. When
native capture is unavailable, `gates.render: "NOT_VERIFIED"`
retains an honest PARTIAL, not a visual pass. In a scoped PARTIAL
manifest, do not invent untested runtime checks or claim a full
viewport review.
Known two-row inspector regressions require an open linked finding,
not an all-closed summary. The version-2 desktop manifest requires COMPACT,
MEDIUM, MAXIMIZED and a different-DPI SCALED profile, with the required
idle, selected, focus and collecting states at ordinary widths. A legacy
single-window manifest cannot certify COMPLETE. Positive, newly observed
visual anomalies require `renderInspection.findingRefs` to stable open
findings in the same durable ledger and final receipt, even if the turn
only verifies earlier work. Source `.cs`, `.csproj`, `.resx` and
`.xaml` edits invalidate earlier proofs. This cannot attest the image
origin, so real rendered inspection is still required.


When `desktop-monitoring-surfaces.md` applies, completion evidence must
include a matched actual window-size/DPI render, header/KPI fit, table
readability and width allocation, list-versus-empty-inspector height use,
scoped metric controls, and chart data freshness. Record actual interaction
tests for no process selected and any destructive target action; a static
screenshot alone leaves those behaviors `NOT_VERIFIED`. Keep genuine telemetry
and functional controls even when a generic anti-slop heuristic dislikes
repeated numeric groups. If essential controls are clipped or the list is
unnecessarily squeezed by an inert pane, mark `REVISE` rather than `COMPLETE`.

## Structural state evidence and current proof (v2 receipt)

For new MEDIUM/HIGH modifying structural work, freeze the required state
matrix in the v2 direction packet before the first production edit. Derive
states and affected shared consumers from actual source and task behavior,
not just the convenient screenshots. Include applicable ready/hover/focus/
active/disabled/loading/empty/error/success/selected/result/transition
states, compact and full layouts, input/permission, locale/theme, reduced
motion and fallback variants. Record justified equivalence classes and
exclusions in the pre-edit inspection and evidence. Do not silently discard
a state or change the matrix after selection; new scope requires a renewed
decision. Existing dense desktop checks and ledger rules remain mandatory.

Each frozen matrix row adds `captureContext` and `transition`, for example:

```json
{
  "id": "result-compact",
  "surfaceId": "/draw",
  "state": "result",
  "viewport": "compact",
  "outcome": "Result is the focal object",
  "captureContext": {
    "width": 390, "height": 844, "pixelRatio": 1,
    "platform": "web", "theme": "dark", "locale": "de-DE",
    "role": "player", "input": "touch", "motion": "reduced",
    "dataKey": "draw-fixture-v1"
  },
  "transition": false
}
```

Dimensions are the physical full-frame PNG dimensions. Record the real
device/runtime and input settings. A static cut or reduced-motion variant
may have no transition frames; moving states require ordered samples.
For actual new surfaces record NOT_EXISTING and inspect adjacent incumbent
context; do not fabricate before renders of a nonexistent surface.

Use a private evidence directory outside product source or an established
excluded evidence directory. Keep the existing iteration receipt/ledger
and existing `run-iteration-gate.mjs` CLI, not a second completion command.
For new structural work use iteration receipt schemaVersion 2 with
`stateEvidence: { "path": "bundle.json", "sha256": "<file SHA-256>" }`
and the separate `gates.experience` field.


Before expensive final capture or independent review of an implemented
structural iteration, run the same assembler in read-only preflight mode:

```powershell
node SKILL/scripts/assemble-state-evidence.mjs --preflight --receipt <draft.json> --record <decision-record.json> --baseline <frozen-findings.json>
```

The preflight checks receipt scope, frozen baseline scope/hash, structural
decision/checkpoint identity and actual concept evidence bytes without
requiring new screenshots or matching the current edited source to the
historical baseline. A READY_FOR_CAPTURE result is only mechanical readiness,
not authenticated acceptance. Only if protected acceptance is explicitly requested or independently required by the repository,
inspect the actual base/head via protected-consumer-gate.mjs first.
Its structuralAuthorityConfigured field reports base enrollment even before
edits; NOT_APPLICABLE on an unchanged diff is not authorization for planned
UI changes. Missing policy/enrollment blocks only protected acceptance, not local completion.

For a product-owned interactive Playwright harness, load
references/web-runtime-evidence.md and reuse scripts/web-evidence.mjs for
settled capture, boundary, resource, timing and accessibility observations.
Keep product-specific setup, interaction and semantic assertions in the
small adapter or existing product tests. Never copy a previous task's
hard-coded selectors, ports, credentials or observed context as defaults.

Use `scripts/assemble-state-evidence.mjs` instead of writing a new
project-specific assembly script solely to transcribe state records and hash
files. Put the exact packet, decision and checkpoint (plus applicable
slice/refinement files) beside a draft receipt in the evidence directory,
or supply a combined decision record with `--record`. The capture harness
must write actual observed runtime JSON for each frame: stateId, phase,
surfaceId, state, viewport, context, sourceDigest, command, environment,
assertion and result (and applicable baselineKind). Do not copy the desired
matrix context into a runtime record as if it were observed, infer PASS from
a screenshot, or assign a current source hash to historical captures.
Use this manifest shape (paths relative to the evidence directory):

```json
{"schemaVersion":1,"captures":[{"image":"ready-before.png","runtime":"ready-before.json","transitionFrames":[]},{"image":"ready-final.png","runtime":"ready-final.json","transitionFrames":[]}]}
```

Include every frozen state and both phases. Each transition frame names
path and measured offsetMs. Optional manifest fields experienceReview and
productTestEvidence reference actual existing JSON reports. Invoke from the
actual product workspace with the complete project root:

```powershell
node SKILL/scripts/assemble-state-evidence.mjs --receipt <draft.json> --captures <manifest.json> --bundle <fresh-filename.json> --project-root <root> --baseline <frozen-findings.json>
```

The assembler validates actual artifact bytes, scope, source and recorded
contexts, returns the stateEvidence reference and exact experience-review
request, and never modifies the receipt, existing captures, verdict or
prior proof. Use the returned ref only after validation. A MATCHED bundle
is not authenticated observation or a substitute for an actual independent review. Run the ordinary gate
and ledger checks; do not strip a rejected bundle just to make the gate
green. Keep unresolved obligations explicit.

Apply Mechanical checks' affected-test and evidence-reuse policy to
structural browser repairs. Stop a sweep if its prerequisites are invalid.
Preflight scope and artifact shape before costly capture or independent review.

A bundle has schemaVersion 1,
the exact `decisionRecord` (packet, decision, separate preEditCheckpoint,
applicable slice/refinement/binding) and `captures[]`. The decision packet's
baseline evidenceRef/evidenceHash must identify an actual inspection file;
candidate comparison evidence refs/hashes identify actual artifact bytes.
All artifact refs use portable paths relative to the receipt directory
and lowercase SHA-256 digests, not absolute paths, URLs or latest aliases.

For every matrix ID, capture one BEFORE and one FINAL full frame at the
same declared context. Each capture records stateId, phase, surfaceId,
state, viewport, context (exact frozen captureContext), sourceDigest,
command, environment, assertion, result, image, runtime, transitionFrames.
BEFORE binds the frozen baseline digest; FINAL binds the current source
snapshot. Image/runtime refs are objects with path and sha256. Runtime JSON
must contain the same capture metadata (including PASS result); preserve
actual state assertions, interaction logs and provider output in that
record, not a fabricated success string. For a new surface, BEFORE also
records baselineKind ADJACENT in the capture and runtime report; document
what actually existed. Transition rows require at least two distinct
ordered samples per phase with path, sha256 and increasing offsetMs;
capture settling/final interaction separately. Preserve actual traces and
recordings as applicable; frame coverage is not measured motion quality.

The existing gate invokes `scripts/state-render-evidence.mjs` for v2 state
evidence. It checks matching packet/checkpoint identity, receipt scope,
exact matrix contexts and phases, current source digest, actual file hashes,
bounded regular files under the evidence root, PNG chunks/CRC/decoded pixel
data and physical dimensions, duplicate decoded images across distinct
states or frames, runtime metadata and required transition samples.
A deliberately unchanged BEFORE/FINAL of the same state is allowed with
separate captured files. Distinct matrix rows with identical pixel evidence
remain unsupported in this initial contract; narrow genuinely equivalent
coverage before freezing the matrix, never fabricate different pixels.
Current image support is non-interlaced 8-bit RGB/RGBA PNG; use a supported
actual renderer output or report unverified. Missing artifacts, unsupported
formats, unreadable/oversized files or source snapshots fail closed.
Known binary asset formats (including GLB/GLTF, textures, fonts and media)
are now included in the existing bounded project source fingerprint;
uncovered/excluded/external assets or symlink targets still require an
independent project adapter. Do not claim freshness for unbound inputs.

Proof schemaVersion 3 binds the v2 receipt, the existing ledger/baseline,
source snapshot, state bundle, decision/checkpoint and every validated
capture/inspection artifact, plus the relevant validator hashes.
`--check-proof` and the existing Stop consumer recheck actual state bytes
and source identity. A changed screenshot, runtime record, decision,
receipt or source invalidates the proof. Legacy v1/v2 proofs cannot satisfy
a v2 receipt. Historical v1 receipts retain their original compatibility.
Use `--require-structural` at both runner and check-proof boundaries when
required by task policy. The protected consumer always derives that requirement
from the approved base policy and actual Git diff; the optional Stop hook
also recognizes explicit structural workflow routes. An author-selected
version flag alone is not enforcement. Successful proof rechecks rerun the
actual receipt/ledger validator and recheck all bound inputs afterward.

**Default local acceptance:** a structural v2 receipt may reach COMPLETE with
experience PASS through the ordinary run-iteration-gate CLI. Require the exact
frozen ledger baseline bound in the decision packet, current whole-project
source, complete matched state evidence, actual product tests (functional,
accessibility and performance, including required obligations), an actual
separate read-only INDEPENDENT_REVIEW or HUMAN_REVIEW, and closed findings.
Corroborate the actual reviewer channel and retained review transcript; the
implementer must not author the review or promote a SHADOW response. The gate
checks these evidence records, not actor authenticity or historical chronology.
Its local proof reports acceptanceMode LOCAL, protectedAcceptance NOT_VERIFIED,
and preEditAuthority UNVERIFIED. Local COMPLETE is a task-level design verdict,
not a protected release or independently authenticated authority claim.

Only explicitly required protected acceptance uses the enrolled signed pre-edit,
final runtime and independent human review path in `codex-stop-enforcement.md`.
It retains the existing signer, base-policy and isolated-runner requirements.
A local COMPLETE must never satisfy that protected gate. Missing local evidence
or review leaves PARTIAL/NOT_VERIFIED, not an instruction to enroll signers. The raw receipt validator checks shape and claims; only the full
iteration gate reads the bundle and current source. It also derives the current review request
and verifies any bundle experienceReview artifact under `critique-protocol.md`.
The review must match current source, exact decision and before/final artifacts;
a changed subject or review file invalidates the proof. REVISE requires
all actionable findings preserved as open receipt/ledger entries with their
original identity and no priority downgrade. A shadow lead must be actually
inspected before being treated as an observed defect. A declared review
PASS is never an authenticated experience PASS; actual independent review and
matched evidence are required for local completion. MATCHED state identity and a zero exit for
PARTIAL do not prove source/render authenticity, semantic completeness,
accessibility, performance, or design quality. Keep technical checks,
actual experience review, and all required ledger findings distinct.
Run the existing gate and proof recheck after final edits; report the
semantic verdict, not just process exit. Do not downgrade to a legacy
receipt to evade the new contract.

## Conditional approved-design identity gate

For new MEDIUM/HIGH structural work, follow the v2 contract in
`design-decision-lineage.md`. Run the same validator with the actual packet,
decision and separate pre-edit checkpoint using `--require-structural`.
Include the slice when applicable. Check the current selected artifact and
binding; mechanically MATCHED identity is not authenticated pre-edit authority.
Missing actual pre-edit capture or owner approval remains a local evidence
blocker. Cryptographic pre-edit authority is required only for protected
acceptance; do not manufacture historical records. Legacy v1 may be read for historical continuity but cannot satisfy
the new structural requirement. For deep work verify the exact accepted
representative slice or approved refinement. Optional `--revised-slice`,
`--refinement`, `--contract`, and `--implementation-binding` inputs
check causal metadata, source hashes, rule provenance, and
`implementedAgainstArtifactHash == approvedArtifactHash`.

If the approved artifact changes, old identity/proof bindings become stale.
The validator's checks are **not** cryptographic proof of genuine human
input, an attested browser run, or actual UI quality. A linked refinement
still requires matched rendered/runtime review before declaring a finding
resolved. Preserve the existing render, accessibility, slop, receipt,
durable findings, and iteration-proof gates. A LOW-risk isolated mechanical
repair does not acquire this additional structural gate; quick is not a risk waiver.

## Autonomous repair-before-handoff for improve-existing

For authorized modifying `improve-existing` work, follow
`autonomous-repair-loop.md` as the owner of iteration control, evidence
freshness, controller actions, and bounded stopping conditions. In particular,
a valid PARTIAL is not terminal while actionable authorized work remains.
A native final receipt must follow the last source edit (NATIVE_RECEIPT_STALE
otherwise); render/export/test failures remain actionable, not completion.
Reconcile the current candidate before each new proof.

## Before/after iteration evidence

**Final-edit freshness:** A gate proof must be generated only after all UI
source changes and receipt/baseline/ledger reconciliation are complete.
In a Git project, the gate hashes eligible tracked and untracked source
files at execution. A later edit to `ui/index.html`, TS/TSX, CSS or other
source invalidates the proof even if the receipt text is unchanged. Re-run
with a new proof path after any late hook-driven fix; always use --check-proof
on the final state. PARTIAL is allowed only as a valid, explicitly disclosed
incomplete result, not as COMPLETE. Diagnostics distinguish changed receipt,
baseline, ledger, source worktree or too-old proof rather than treating every
staleness as one generic error. This is not a runtime screenshot attestation.

For modifying existing UI, use the persistent, project-owned history in
`durable-findings-ledger.md` before assembling the per-run receipt. The
independent pre-edit manifest comes from its frozen snapshot, not a newly
reconstructed selection. After editing run findings-ledger.mjs sync, then
run-iteration-gate with --ledger. When the project ledger exists the runner
rejects proof generation/checking that omits it. This closes silent
omission of old in-scope findings once they were imported; it cannot
recover an older issue that was never recorded.

For modifying non-motion product UI, include an issue-to-outcome ledger
as defined in `critique-protocol.md`. A release receipt must account for
each in-scope route or material component and each carried-forward issue.

```text
scope: <routes/components and priority user tasks>
baseline: <artifact/route/viewport/state or MISSING>
candidate: <artifact/route/viewport/state>
finding: <stable ID, severity, observed defect, acceptance condition>
decision: <change | KEEP | DEFER and rationale>
result: <actual visual/runtime delta with matched evidence>
disposition: RESOLVED | IMPROVED_BUT_OPEN | PERSISTS | REGRESSED | KEEP_JUSTIFIED | DEFERRED | UNVERIFIED
coverage: <inspected unchanged screens; deferred and not-inspected routes>
open carryover: <IDs, impact, next evidence/action>
iteration verdict: COMPLETE | PARTIAL | NOT_VERIFIED
```

`COMPLETE` is allowed only when required functional/visual gates pass,
material in-scope findings have evidenced resolution or a justified
no-change result, and there are no unapproved critical open issues.
An iteration proof does not certify an unmet user deliverable; apply
Completion in `existing-ui-workflows.md` to the final task verdict.
`PARTIAL` acknowledges implemented progress but cannot be marketed as
a fully resolved multi-screen redesign. `NOT_VERIFIED` means required
evidence is missing; it is never a visual pass. No matched before/after
artifact means no comparative improvement claim. Baseline screenshots
cannot prove runtime behavior; verify interaction and status contracts
separately when they determine acceptance.

Keep the same route, viewport band, meaningful state, and data where
possible; when conditions differ, document the limitation. Preserve
unresolved IDs for the next iteration. A screen that did not need editing
may pass `KEEP_JUSTIFIED` after inspection; a skipped screen is not
automatically correct. This is a contextual human review, not a new
mechanical anti-slop score.

## Executed gate evidence (standard/deep modifying work)

Codex users may optionally install a Stop hook to prompt **one** additional
self-verification attempt if this evidence is missing. See
`codex-stop-enforcement.md` only for installation/troubleshooting; the hook
is not enabled by loading this reference and is not a substitute for the
final actual product/behavior review.

The final agent-written receipt is a **claim**, not evidence that its validator
ran. After the receipt and, when applicable, frozen prior-findings baseline
are prepared, run the validator through the Node runner and write a fresh
per-run proof in authorized task/temp storage outside the skill repository:

```shell
node <skill-base-dir>/scripts/run-iteration-gate.mjs --receipt "<iteration-receipt.json>" --baseline "<prior-findings.json>" --ledger "<project/.design-with-ai/findings-ledger.json>" --proof "<new-gate-proof.json>"
node <skill-base-dir>/scripts/run-iteration-gate.mjs --receipt "<iteration-receipt.json>" --baseline "<prior-findings.json>" --ledger "<project/.design-with-ai/findings-ledger.json>" --check-proof "<new-gate-proof.json>"
```

Omit both `--baseline` flags only when an independent pre-edit manifest is
not applicable. An iterative receipt with `requiresPriorBaseline: true`
still fails without its baseline. The runner invokes
`verify-iteration-receipt.mjs` as a real child process (no shell),
and captures its observed exit code, validator verdict, argument vector,
and SHA-256 of the receipt, baseline when present, and validator script.
An existing proof file cannot be overwritten. The checker compares the
recorded hashes to current inputs. It exits nonzero unless the proof is
current and the validator produced a valid `COMPLETE` verdict.

**Required complete handoff:** exact runner command, observed exit code,
proof path, receipt path, baseline path or `not applicable`, and
`--check-proof` result. A screenshot, narrative assertion, green Hub CI,
or hand-authored `Gate: PASS` cannot replace this evidence. If execution
or checking is missing or fails, report `PARTIAL` or `NOT_VERIFIED` and
carry unresolved finding IDs forward. A valid `PARTIAL` receipt remains
partial even when the validator exits zero.

The proof is **not a signed attestation**. A malicious actor can forge
JSON; the shared skill also cannot force a separate host to invoke it.
Project CI checking this evidence or an independently recorded host tool
trace provides stronger enforcement. Runtime browser/product checks
remain separate and mandatory where applicable.

## Machine-checkable iteration closure (standard/deep modifying work)

**Iterative known-issue review:** Before any edit, freeze a separate
`prior-findings.json` from the user's request, previous review/handoff, and
observed incumbent screens. The list defines the authorized in-scope routes,
the user intent (`IMPROVE`, `RESTYLE`, or `SCOPED_COSMETIC`), and all known
findings with stable `id`, `route`, `kind` (`NAVIGATION`, `WORKFLOW`,
`DETAIL`, `VISUAL`, or `OTHER`), `priority` (`HIGH`, `MEDIUM`, `LOW`),
`symptom`, `acceptance`, and pre-edit `evidenceRef`. The after-change
agent must not regenerate this baseline from its own final report. An empty
findings list is valid only when an actual pre-edit inspection found no
known defects; it is not a way to discard earlier findings.

For iterative `improve-existing` and other multi-screen modification requests
with known issues, write `requiresPriorBaseline: true` and a `changeSummary`.
Use the baseline and ledger with [the executed gate](#executed-gate-evidence-standarddeep-modifying-work); it already invokes
`verify-iteration-receipt.mjs`. Run the standalone validator only to diagnose
a concrete error, not as a second routine validation.

The baseline is independently matched by ID, route, and acceptance condition.
Missing known findings or routes, unsupported `KEEP_JUSTIFIED` downgrades, and
cosmetic-only work presented as a remedy for unresolved HIGH-priority
`IMPROVE` findings fail the gate. Verified resolution of prior navigation or
workflow defects needs `verification.method: TEST | RUNTIME`; screenshots
alone cannot prove action or route behavior. A strictly requested `RESTYLE`
may proceed while documenting unrelated open issues in a truthful `PARTIAL`
receipt. `TASK_REPAIR` lists addressed known IDs plus implementation/test
evidence; `COSMETIC_ONLY` and `NO_CHANGE` do not claim repaired IDs.
`KEEP_JUSTIFIED` for a prior defect requires a `reassessment` with reason
and new evidence of why the original finding was incorrect or no longer
applies. New findings can be appended to the receipt without rewriting the
frozen baseline.

This check cannot read the user's mind or authenticate its evidence paths.
If the pre-edit review is unavailable, do not invent a baseline or assert
product-wide completion: report that verification is missing and preserve
known concerns in the handoff.

The narrative ledger alone is not a closure gate. After the final render
and relevant functional checks, write the temporary JSON iteration receipt
and use [Executed gate evidence](#executed-gate-evidence-standarddeep-modifying-work).

See [an example partial receipt](#example-partial-iteration-receipt) and
[the receipt tests](../tests/verify-iteration-receipt.test.mjs) for a passing `COMPLETE`
example, matched before/after evidence, `KEEP_JUSTIFIED`, and a full
workflow-semantics check. Each scoped route declares whether workflow
semantics apply; an inapplicable route requires a concrete rationale.
`COMPLETE` requires inspected route coverage, a resolved or justified
finding for every route, matched before/after evidence for resolved changes,
passing functional/render checks, and `PASS` for applicable workflow
semantics. `PASS` workflow semantics requires a product contract, evidence
for phase/filter/count/readiness/action checks, and representative states.
Screen captures alone do not prove filter or action behavior.

An invalid or missing receipt, missing required executed-gate proof, or
failing required command **blocks a complete claim**. A valid `PARTIAL`
receipt is not a pass for unresolved defects. Quick, read-only or narrowly
cosmetic work may use the narrative ledger and truthful evidence labels
unless the request includes a consequential stateful action.

The validator checks structural consistency and contradictory completion
claims. It cannot authenticate screenshot links or test results, replay UI
interactions, or establish actual usability; use real browser/runtime and
product-state evidence for that. Keep the receipt in an authorized scratch
or task artifact rather than committing user-specific screenshots, paths,
or secrets to the skill repository. No new shared storage is required.

## Task-first visual receipt

For applicable operator surfaces, the handoff must include a concise
render-grounded verdict in addition to source/render taste-signal reports:

```text
first-screen job: <task or scanning question>
priority: <dominant action, record, or blocker; observed verdict>
legibility/density: <normal-zoom viewport evidence or not verified>
content/containment: <subject representation and repeated-panel rationale>
status semantics: <verified against product contracts | inconsistent | unknown>
workflow semantics: <not applicable | see workflow semantics receipt>
task-first verdict: PASS | REVISE | NOT_VERIFIED
```

`REVISE` blocks a polished/production-grade quality claim until corrected.
`NOT_VERIFIED` is not a pass and must name the missing evidence. A passing
mechanical taste scan cannot override a failed task-first verdict.
Do not claim status correctness from screenshots alone; confirm state sources
or explicitly mark this part unknown. Keep read-only audit findings separate
from claims of implemented fixes.

## Navigation and detail-role receipt (when applicable)

For screens that expose repeated destinations or a gallery-to-detail
journey, include a small evidence-grounded assessment:

```text
navigation duplicates: <effective target, two placements, viewport/context>
retained repetition: <specific legal, access, or contextual task justification>
removed repetition: <which unearned control was consolidated and preserved route>
navigation verdict: PASS | REVISE | NOT_VERIFIED
overview task: <recognize, filter, choose, etc.>
detail task: <inspect, decide, supported action, or intentionally read-only>
detail capabilities: <verified data and operations; unavailable/immutable noted>
detail verdict: PASS | REVISE | NOT_VERIFIED
```

Check actual route destinations and interaction behavior for the **same
viewport and task context**. Source/render evidence must confirm whether
two links are genuinely redundant; legal header/footer duplication or a
direct blocked-state resolution route can be intentionally retained.
For detail surfaces, do not rate a speculative editor or undocumented
publishing button as an improvement. Keep existing data and permission
contracts authoritative. `NOT_VERIFIED` is not a usability pass; link
this receipt to any open finding in the iteration evidence ledger.

## Workflow semantics receipt (when applicable)

For workflow rails, status filters, staged queues, or permission-dependent
actions, record a product-state review alongside rendered evidence:

```text
semantics source: <state contracts, selectors, or test fixtures inspected>
phase vs outcome: <which values are current, historical, exclusive or overlapping>
filter selection: <what a click changes, selected-state semantics, and route>
counts: <predicate, scope, overlapping/disjoint rule, count-to-list check>
readiness and actions: <prerequisites, disabled/setup/retry behavior>
coverage: <QA passed but unauthorized; published; failed; in progress; empty filter, as applicable>
semantics verdict: PASS | REVISE | NOT_VERIFIED
```

`PASS` requires relevant product-state evidence and representative UI
interaction checks, not just visible labels. `REVISE` blocks a
production-grade claim when a filter mutates status unintentionally,
counts contradict listed items, or an action falsely appears eligible.
`NOT_VERIFIED` means the relevant state or interaction contract could
not be established; preserve that uncertainty in the final handoff.
For read-only audits, describe the mismatch but do not claim a repair.
Do not invent a canonical state machine or force a pipeline UI on products
that use independent, concurrent, or optional workflow states.

When a state-changing core workflow returns to an overview, make its state
handoff a required test in the project's existing test lane for that workflow.
Set expected values from the product contract, then assert them against both
the product state and the user-visible state before the action and after
returning. Check the affected item, representative independent state that
must survive, and unknown versus confirmed empty/zero when applicable. An
observed click or success message alone is insufficient. If the owner has
not installed a runner for that surface or the replay did not execute, keep
the workflow unverified; this repository does not enable consumer merge
protection by installing a skill.

For JavaScript test runners, [the handoff assertion](../scripts/assert-workflow-handoff.mjs)
accepts native product/view readers and action/return callbacks. The
[Chrome example](../tests/workflow-handoff-browser.test.mjs) exercises a
local fixture and rejects false zero, the wrong item and a toast with no
mutation. Its pass covers the fixture, not a consumer application.

## Style allocation and independent quality receipt

For a surface where the selected visual language or a repeated motif is
material to the work, record a small render-grounded human review after
the independent functional checks. Do not add its results to the mechanical
slop score:

```text
role-to-treatment: <key role -> dominant treatment and task rationale>
motif-displacement: <before -> after; repeated motif; justified or revised>
functional-quality: PASS | REVISE | NOT_VERIFIED
visual-direction-fit: PASS | REVISE | NOT_VERIFIED
style-allocation: PASS | REVISE | NOT_VERIFIED
evidence: <current viewport/state screenshot and relevant product constraints>
```

Functional quality addresses task discoverability, legibility, state meaning,
action/recovery clarity, and responsiveness. Direction fit addresses
product/brand specificity. Style allocation addresses the distribution of
repeated treatments across materially different component jobs. Do not
collapse the three into one aesthetic score or assume their verdicts agree.

A `REVISE` in applicable functional quality or style allocation blocks a
polished/production-grade claim. `NOT_VERIFIED` must identify missing
rendered/product evidence and cannot be reported as a pass. Preserve
legitimately repeated rules, cards, and form controls with a concise task
rationale; do not create arbitrary variation to make a receipt look better.

## Motion verification

Craft changes must satisfy the active motion standards. Runtime-performance
claims require live profiling through `motion-optimize`, with the same route/state
sampled before and after. Screenshots are not runtime performance evidence.

## Release governance

For this canonical skill repository, release verification is read-only on pull
requests and on `main`. The workflow must run the deterministic source and
render calibration matrices, the receipt/fusion/cross-surface tests, Skill
Ratchet structural validation, the local PowerShell structural validator, and
generated-index freshness checks without pushing commits.

Regenerate the index locally with `node knowledge/build-index.mjs` and commit
the generated changes with the source change. No index workflow pushes to a
branch. Repository code can provide the check but cannot make it a live
branch-protection requirement by itself; before calling the repository fully
protected, verify that the `AgentHub release governance` status check is
required by the live GitHub ruleset or branch protection.

## Completion

Ordinary acceptance is local: applicable owner decision, actual risk-required
independent read-only review, current product tests, matched renders and
closed findings. It does not require enrollment, protected signatures or
Windows permission changes unless explicitly requested or independently
required. Do not downgrade an existing protected policy; report local
COMPLETE and protected acceptance separately. A PARTIAL or nonzero exit
requires diagnosing the actual cause and finishing any in-scope repair or
evidence work without requiring another prompt for an unchanged task. If
evidence is unavailable, state the verified outcome and exact outstanding
limitation. On Penpot writes, read back affected objects before claiming
completion; code-side changes still require normal rendered verification.

Report changed files and material checks. State blocked or unavailable evidence
plainly. Mechanical green does not convert missing rendered/runtime evidence into
a pass when that evidence is required by the active workflow.

## Native source evidence

Run PowerShell scripts with `pwsh`, never through Node. For native source
coverage not already measured by the profile-aware provider or receipt below, use:

```powershell
pwsh -File "$env:USERPROFILE\.agents\skills\design-with-ai\scripts\taste-gate.ps1" -Path "<files or dir>"
```

If a documented contextual-intent contract applies, pass
`-IntentPath "<intent.json>"`. Use `-Json` when the handoff needs the
family-level cluster score, suppressed contextual hits, or machine-readable
evidence.

A non-zero required gate blocks completion. Report the command and failure; do
not suppress or relabel it. `REVIEW` and `REVIEW_CLUSTER` intentionally keep
exit code zero because they require contextual and rendered adjudication.
Neither is a mechanical pass: inspect the named families against
`anti-slop-gates.md` and the rendered result before making a quality claim.

## Rendered web detector evidence

For rendered web targets with read-only browser evaluation, load
`rendered-slop-review.md` and capture `scripts/render-snapshot.js` for
representative viewports. Prefer the existing `scripts/taste-evidence-receipt.mjs`
for the final mechanical handoff when a source target is available: it runs
the native source gate, `render-taste-gate.mjs` and
`taste-evidence-fusion.mjs` itself. Do not run these again as separate steps
for the same final inputs. The provider report is normalized, not a raw
fusion input; the receipt's own native scan remains necessary when using it.
If taking the manual diagnostic path instead, save the actual source and
render JSON for the same candidate and run the fusion. The fusion layer
deduplicates by semantic family and keeps the maximum family score across
channels; the same G31/G64/etc. family must never count twice.
A source `HOLD` remains blocking. `REVIEW_RENDER`, `REVIEW_RENDER_CLUSTER`,
`REVIEW_FUSED` and `REVIEW_FUSED_CLUSTER` are contextual leads; adjudicate
against the actual render, surface role and project intent.

A single rendered candidate must declare the expected route explicitly, and the
receipt verifies that route against `snapshot.url` before fusion:

```shell
node <skill-base-dir>/scripts/taste-evidence-receipt.mjs --path "<target>" --snapshot "<snapshot.json>" --route "/settings" --json
```

For work that genuinely spans two or more distinct rendered routes, use
[Multi-route web evidence](#multi-route-web-evidence) instead of the single-route
command. Skip that section for single-route work.

Omit rendered snapshots only when rendered DOM measurement is genuinely
unavailable. The receipt must then say `SOURCE_CLEAR_RENDER_NOT_MEASURED` or
mark render coverage `not_measured` / `partial`; this is not a visual quality
pass.

If browser JavaScript evaluation is unavailable, do not invent DOM measurements.
Continue with screenshot/live-render inspection and label DOM-derived evidence
`not measured`. The absence of this optional mechanical assist is not itself a
visual failure when equivalent rendered evidence is available.

## Multi-route web evidence

A multi-route handoff uses a receipt manifest so every source target, route, and
snapshot is bound as one candidate:

```json
{
  "schemaVersion": 1,
  "candidates": [
    { "id": "home", "path": "src/routes/home.tsx", "route": "/home", "snapshot": "home.json" },
    { "id": "pricing", "path": "src/routes/pricing.tsx", "route": "/pricing", "snapshot": "pricing.json" }
  ]
}
```

```shell
node <skill-base-dir>/scripts/taste-evidence-receipt.mjs --manifest "<receipt-manifest.json>" --cross-surface-report "<cross-surface.json>" --json
```

When a cross-surface report is attached, its snapshot paths and routes must match
the route-bound rendered candidate set exactly. G02 remains a separate contextual
lane and never contributes to the fused source/render family score.

When the active task genuinely spans two or more distinct rendered routes in the
same product, load `cross-surface-slop-review.md` after the per-route snapshots.
Run `scripts/compare-render-snapshots.mjs` only across in-scope routes at the
same viewport band. `REVIEW_CROSS_SURFACE` is a contextual G02 lead, not a
mechanical failure: shared shells and related workflow families can justify
macro similarity. Do not load or run this comparison for a single-route task.

## Example partial iteration receipt

The minimal structure is:

```json
{
  "schemaVersion": 1,
  "requiresPriorBaseline": true,
  "changeSummary": {
    "kind": "NO_CHANGE",
    "addressedFindingIds": [],
    "rationale": "Awaiting behavioral verification; no cosmetic substitution"
  },
  "scope": [{
    "route": "/jobs",
    "task": "Inspect and publish a completed video",
    "coverage": "INSPECTED",
    "semantics": {
      "applicable": true,
      "verdict": "NOT_VERIFIED",
      "reason": "Publish handler and authorization state not yet exercised"
    }
  }],
  "findings": [{
    "id": "UX-01",
    "route": "/jobs",
    "symptom": "QA passed looks equivalent to publish-ready",
    "acceptance": "Blocked publication visibly explains missing authorization",
    "decision": "Verify and repair the publish affordance",
    "disposition": "UNVERIFIED",
    "reason": "No runtime evidence for the handler"
  }],
  "openCarryover": ["UX-01"],
  "iterationVerdict": "PARTIAL",
  "verdictReason": "Authorization-dependent interaction is not verified"
}
```
