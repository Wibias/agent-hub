# Structural proof and release governance

Read only the sections selected by the [verification contract](verification-contract.md#read-by-applicable-section).

- [Structural state evidence and current proof (v2 receipt)](#structural-state-evidence-and-current-proof-v2-receipt)
- [Conditional approved-design identity gate](#conditional-approved-design-identity-gate)
- [Release governance](#release-governance)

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
